import { webcrypto } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import type { Session, Shop } from '@botsales/contracts';
import { all, db, find, first, now, rows } from '../src/mocks/database';
import { addressSnapshot } from '../src/mocks/masters';
import { handlers } from '../src/mocks/handlers';
import { CSRF, currentSession, handle, resetService, setOperationFailure, setRole } from '../src/mocks/service';
import { CustomerPage } from '../src/modules/customers';
import { OrdersPage } from '../src/modules/orders';
import { setCsrfToken } from '../src/shared/api/client';
import { assertSchema } from '../src/shared/api/validation';
import { ScopeContext, type Scope } from '../src/shared/model/scope';
import { theme } from '../src/shared/ui/theme';

const shopId = 'shop-demo';
const server = setupServer(...handlers);
const cache = new QueryClient();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
    vi.stubGlobal('crypto', webcrypto);
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    resetService();
    setCsrfToken(CSRF);
});
afterEach(() => {
    cleanup();
    setCsrfToken('');
    cache.clear();
    server.resetHandlers();
    vi.unstubAllGlobals();
});
afterAll(() => server.close());

function ordersPage(canRead = true) {
    const session = currentSession();
    const shop = first('shops', shopId);
    assertSchema<Session>('Session', session);
    assertSchema<Shop>('Shop', shop);
    const membership = session.memberships.find(item => item.shopId === shopId);
    if (!membership) throw new Error('Missing shop membership');
    const scope: Scope = { session, shop, online: true, refreshSession: async () => undefined,
        membership: canRead ? membership : { ...membership, permissions: ['orders.read'] } };
    return <QueryClientProvider client={cache}><ScopeContext.Provider value={scope}>
        <ThemeProvider theme={theme}><MemoryRouter initialEntries={['/s/shop-demo/orders']}>
            <Routes>
                <Route path="/s/:shopId/orders" element={<OrdersPage />} />
                <Route path="/s/:shopId/customers/:customerId" element={<CustomerPage />} />
            </Routes>
        </MemoryRouter></ThemeProvider>
    </ScopeContext.Provider></QueryClientProvider>;
}

it('R17 resolves distinct customers in one list request and never fetches a redacted name', async () => {
    const order = first('orders', shopId);
    db.orders = Array.from({ length: 20 }, (_, index) => ({ ...order, id: `order-${index}`, customerId: `buyer-${index}` }));
    const customer = first('customers', shopId);
    db.customers = db.orders.map(({ customerId }, index) => ({ ...customer, id: customerId,
        displayName: `Người mua ${index}`, redactedFields: index === 19 ? ['displayName'] : [] }));
    const requests = vi.spyOn(globalThis, 'fetch');
    const view = render(ordersPage());
    await screen.findByText('order-19', {}, { timeout: 3000 });
    expect(requests).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Người mua 0').closest('a')).toHaveAttribute('href', '/s/shop-demo/customers/buyer-0');
    expect(screen.getByText('Người mua 18')).toBeInTheDocument();
    expect(screen.getByText('Mã khách hàng: buyer-19')).toBeInTheDocument();
    expect(screen.queryByText('Người mua 19')).not.toBeInTheDocument();

    view.rerender(ordersPage(false));
    expect(screen.queryByText('Người mua 0')).not.toBeInTheDocument();
    expect(screen.getByText('Mã khách hàng: buyer-0').closest('a')).toBeNull();
});

function stubList(data: unknown[]) {
    server.use(http.get('/api/v2/shops/:shopId/orders', () => HttpResponse.json({
        data, meta: { requestId: 'orders-test', asOf: now() },
        page: { limit: 20, total: data.length, hasMore: false, nextCursor: null },
    })));
}

it('R17 treats explicit null and redaction flags as final even when only one is present', async () => {
    const order = first('orders', shopId);
    stubList([{ ...order, customerName: null },
        { ...order, id: 'masked', customerName: 'Tên bị che', redactedFields: ['customerName'] }]);
    const requests = vi.spyOn(globalThis, 'fetch');
    render(ordersPage());
    expect(await screen.findAllByText('Mã khách hàng: c1')).toHaveLength(2);
    expect(requests).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Tên bị che')).not.toBeInTheDocument();
});

it('R17 retains customer lookup for older responses missing the customerName field', async () => {
    stubList(all('orders', shopId));
    const requests = vi.spyOn(globalThis, 'fetch');
    render(ordersPage());
    expect(await screen.findAllByText('Linh (khách mẫu)')).toHaveLength(3);
    expect(requests).toHaveBeenCalledTimes(2);
});

it('listOrders projects the current visible name only on the list and masks it when access changes', async () => {
    const list = async () => rows((await handle({ op: 'listOrders', path: { shopId } })).data)[0];
    const customer = find('customers', 'c1', shopId);
    db.customers.push({ ...customer, shopId: 'shop-second', displayName: 'Khách cửa hàng khác' });
    customer.displayName = 'Tên mới';
    expect(await list()).toMatchObject({ customerName: 'Tên mới' });
    const detail = await handle({ op: 'getOrder', path: { shopId, orderId: 'DH-1001' } });
    expect(detail.data).not.toHaveProperty('customerName');
    const masked = { customerName: null, redactedFields: expect.arrayContaining(['customerName']) };
    const order = first('orders', shopId);
    order.shippingAddressSnapshot = addressSnapshot(shopId, 'c1', 'address-synthetic');
    order.redactedFields = ['customerName'];
    expect(await list()).toMatchObject({ customerName: null, redactedFields: ['customerName'] });
    order.redactedFields = ['notes'];
    customer.redactedFields = ['displayName', 'phone'];
    expect(await list()).toMatchObject({
        customerName: null, redactedFields: expect.arrayContaining(['notes', 'customerName']),
        shippingAddressSnapshot: { phone: null, redactedFields: ['phone'] },
    });
    customer.redactedFields = [];
    const hidden = { ...masked, shippingAddressSnapshot: { recipient: null, phone: null, line1: null } };
    customer.privacyErasedAt = now();
    expect(await list()).toMatchObject(hidden);
    customer.privacyErasedAt = null;
    setRole('warehouse');
    expect(await list()).toMatchObject(hidden);
    expect(order.shippingAddressSnapshot).toMatchObject({ recipient: expect.any(String), phone: expect.any(String) });
});

it('refreshes the cached order list on return after editing a customer without an event stream', async () => {
    const view = render(ordersPage());
    const [link] = await screen.findAllByText('Linh (khách mẫu)');
    fireEvent.click(link);
    fireEvent.click(await screen.findByRole('button', { name: 'Chỉnh sửa hồ sơ' }));
    const editDialog = await screen.findByRole('dialog', { name: 'Chỉnh sửa hồ sơ' });
    const dialog = within(editDialog);
    fireEvent.change(dialog.getByLabelText('Tên khách hàng'), { target: { value: 'Tên sau khi lưu' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(editDialog).not.toBeInTheDocument(), { timeout: 3000 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Tên sau khi lưu', level: 1 })).toBeInTheDocument();
    view.unmount();
    render(ordersPage());
    expect(await screen.findAllByText('Tên sau khi lưu')).toHaveLength(3);
});

it('R08 mock scopes a shipment cursor to shop, customer and current permission version', async () => {
    const row = first('shipments', shopId);
    db.shipments.push({ ...row, id: 'second' });
    db.orders.push({ ...first('orders', shopId), id: row.orderId, customerId: 'c2', shopId: 'other' });
    const endpoint = '/api/v2/shops/shop-demo/shipments?limit=1';
    const filtered = endpoint + '&customerId=c1';
    const firstPage = await (await fetch(filtered)).json();
    expect(firstPage.data.map((item: { id: string }) => item.id)).toEqual([row.id]);
    const next = '&cursor=' + firstPage.page.nextCursor;
    expect((await (await fetch(filtered + next)).json()).data[0].id).toBe('second');
    expect((await fetch(endpoint + next)).status).toBe(400);
    expect((await (await fetch(endpoint + '&customerId=c2')).json()).data).toEqual([]);
    expect((await fetch('/api/v2/shops/shop-demo/service-cases?customerId=c1' + next)).status).toBe(400);
    setRole('manager');
    expect((await fetch(filtered + next)).status).toBe(400);
    setRole('warehouse');
    expect((await fetch(filtered)).status).toBe(403);
    expect((await fetch(endpoint)).status).toBe(200);
});

it('R08 hides only the denied preview when permission changes without a new session key', async () => {
    first('serviceCases', shopId).customerId = 'c1';
    const summary = 'Khách cần tư vấn điều kiện đổi size.';
    render(ordersPage());
    fireEvent.click((await screen.findAllByText('Linh (khách mẫu)'))[0]);
    expect(await screen.findByText('seed-shipment-10021')).toBeInTheDocument();
    expect(await screen.findByText(summary)).toBeInTheDocument();
    const fail = async (op: string, status: number) => {
        setOperationFailure(op, { status, code: 'REFRESH_FAILED', message: op + status });
        await act(() => cache.refetchQueries({ predicate: query => query.queryKey[4] === op }));
        expect(await screen.findByText(op + status)).toBeInTheDocument();
    };
    await fail('listShipments', 403);
    expect(screen.queryByText('seed-shipment-10021')).not.toBeInTheDocument();
    expect(screen.getByText(summary)).toBeInTheDocument();
    await fail('listShipments', 503);
    expect(screen.queryByText('seed-shipment-10021')).not.toBeInTheDocument();
    setOperationFailure('listShipments', null);
    await act(() => cache.refetchQueries({ predicate: query => query.queryKey[4] === 'listShipments' }));
    expect(await screen.findByText('seed-shipment-10021')).toBeInTheDocument();
    await fail('listServiceCases', 404);
    expect(screen.queryByText(summary)).not.toBeInTheDocument();
    expect(screen.getByText('DH-1001')).toBeInTheDocument();
    await fail('listOrders', 403);
    expect(screen.getByText('DH-DEMO-PAID-01')).toBeInTheDocument();
    expect(screen.queryByText('DH-1001')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Linh (khách mẫu)' })).toBeInTheDocument();
    await fail('getCustomer', 404);
    expect(screen.queryByText('Linh (khách mẫu)')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hồ sơ khách hàng' })).toBeInTheDocument();
});
