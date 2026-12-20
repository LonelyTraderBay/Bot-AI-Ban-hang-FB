import { webcrypto } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import type { Session, Shop } from '@botsales/contracts';
import { db, first, now, rows } from '../src/mocks/database';
import { handlers } from '../src/mocks/handlers';
import { CSRF, currentSession, handle, resetService, setOperationFailure, setRole } from '../src/mocks/service';
import { MovementsPage, WarehousesPage } from '../src/modules/inventory';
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

function page(content = <MovementsPage />, limited = false) {
    const session = currentSession();
    const shop = first('shops', shopId);
    assertSchema<Session>('Session', session);
    assertSchema<Shop>('Shop', shop);
    const membership = session.memberships.find(item => item.shopId === shopId)!;
    const scope: Scope = { session, shop, online: true, refreshSession: async () => undefined,
        membership: limited ? { ...membership, permissions: ['inventory.read'] } : membership };
    return <QueryClientProvider client={cache}><ScopeContext.Provider value={scope}>
        <ThemeProvider theme={theme}><MemoryRouter>{content}</MemoryRouter></ThemeProvider>
    </ScopeContext.Provider></QueryClientProvider>;
}

function stub(data: unknown[]) {
    server.use(http.get('/api/v2/shops/:shopId/inventory/movements', () => HttpResponse.json({
        data, meta: { requestId: 'movements-test', asOf: now() },
        page: { limit: 20, total: data.length, hasMore: false, nextCursor: null },
    })));
}

it('R16 only falls back for absent labels and drops cached names when access changes', async () => {
    const legacy = { ...first('movements', shopId), actorId: 'other' };
    stub([legacy, { ...legacy, id: 'new', actorName: 'Mai Nguyễn', variantName: 'Sản phẩm', variantSku: 'SKU-2', warehouseLabel: 'Kho phụ' },
        { ...legacy, id: 'hidden', actorName: 'Ẩn tên', variantName: 'Ẩn SKU', variantSku: 'SKU-3', warehouseLabel: null,
            redactedFields: ['actorName', 'variantSku'] }]);
    const view = render(page());
    expect(await screen.findByText('Áo mẫu A · M · Xanh · DEMO-001')).toBeInTheDocument();
    expect(await screen.findByText('MAIN · Kho chính · dữ liệu tổng hợp')).toBeInTheDocument();
    expect(screen.getByText('Mai Nguyễn')).toBeInTheDocument();
    expect(screen.getByText('Sản phẩm · SKU-2')).toBeInTheDocument();
    expect(screen.getByText('Mã kho: warehouse-01')).toBeInTheDocument();
    expect(screen.getByText('Mã biến thể: v-p1')).toBeInTheDocument();
    expect(screen.queryByText(/Ẩn tên|Ẩn SKU|SKU-3/)).not.toBeInTheDocument();
    view.rerender(page(undefined, true));
    expect(screen.queryByText(/Mai Nguyễn|SKU-2|DEMO-001/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Mã biến thể: v-p1')).toHaveLength(3);
});

it('R16 never requests redacted labels, even when a field was omitted', async () => {
    stub([{ ...first('movements', shopId), actorId: 'other', variantName: null, warehouseLabel: null, redactedFields: ['actorName'] }]);
    const requests = vi.spyOn(globalThis, 'fetch');
    render(page());
    expect(await screen.findByText('Mã nhân sự: other')).toBeInTheDocument();
    expect(screen.getByText('Mã biến thể: v-p1')).toBeInTheDocument();
    expect(requests).toHaveBeenCalledTimes(2); // Movements and the paged warehouse filter.
});

it('R16 honors explicit redaction for the signed-in actor without conversations.read', async () => {
    setRole('warehouse');
    db.movements = [first('movements', shopId)];
    const requests = vi.spyOn(globalThis, 'fetch');
    render(page());
    expect(await screen.findByText('Mã nhân sự: user-demo')).toBeInTheDocument();
    expect(screen.queryByText('Jokertrader · tài khoản mẫu')).not.toBeInTheDocument();
    expect(requests).toHaveBeenCalledTimes(2);
});

it('R16 refreshes cached labels after renaming a warehouse without a realtime connection', async () => {
    const view = render(page());
    await screen.findAllByText('MAIN · Kho chính · dữ liệu tổng hợp');
    view.rerender(page(<WarehousesPage />));
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa kho MAIN' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Sửa kho Kho chính · dữ liệu tổng hợp' }));
    const name = await dialog.findByDisplayValue('Kho chính · dữ liệu tổng hợp');
    fireEvent.change(name, { target: { value: 'Kho đã đổi tên' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu kho' }));
    await screen.findByText('Đã lưu kho Kho đã đổi tên.');
    view.rerender(page());
    expect((await screen.findAllByText('MAIN · Kho đã đổi tên')).length).toBeGreaterThan(0);
});

it('MSW restricts labels to the current shop, non-retired variants and active assignees', async () => {
    const list = async () => rows((await handle({ op: 'listStockMovements', path: { shopId } })).data)[0];
    const movement = first('movements', shopId);
    const product = first('products', shopId);
    db.warehouses.push({ ...first('warehouses', shopId), shopId: 'other', name: 'Kho khác' });
    expect(await list()).toMatchObject({ variantSku: 'DEMO-001', warehouseLabel: 'MAIN · Kho chính · dữ liệu tổng hợp',
        actorName: 'Jokertrader · tài khoản mẫu', redactedFields: [] });
    rows(product.variants)[0].archivedAt = now();
    movement.actorId = 'user-warehouse';
    expect(await list()).toMatchObject({ variantName: null, variantSku: null, actorName: null,
        redactedFields: ['variantName', 'variantSku', 'actorName'] });
    movement.actorId = 'user-sales';
    db.members.find(member => member.userId === 'user-sales')!.status = 'revoked';
    expect(await list()).toMatchObject({ actorName: null });
    movement.actorId = 'user-demo';
    setRole('warehouse');
    expect(await list()).toMatchObject({ actorName: null });
});

it.each([403, 404])('R16 drops cached movement labels and stops legacy lookups on %i', async status => {
    const original = first('movements', shopId);
    stub([original, { ...original, id: 'new', actorName: 'Mai Nguyễn', variantName: 'Sản phẩm', variantSku: 'SKU-2', warehouseLabel: 'Kho phụ' }]);
    const view = render(page());
    expect(await screen.findByText('Áo mẫu A · M · Xanh · DEMO-001')).toBeInTheDocument();
    expect(screen.getByText('Mai Nguyễn')).toBeInTheDocument();
    server.resetHandlers();
    setOperationFailure('listStockMovements', { status, code: 'REFRESH_FAILED', message: 'Denied ' + status });
    await act(() => cache.refetchQueries({ predicate: query => query.queryKey[4] === 'listStockMovements' }));
    expect(await screen.findByText('Denied ' + status)).toBeInTheDocument();
    expect(screen.queryAllByText(/Mai Nguyễn|SKU-2|DEMO-001|Kho phụ/)).toHaveLength(0);
    view.unmount();
    setOperationFailure('listStockMovements', { status: 503, code: 'TEMPORARY', message: 'Temporary after denial' });
    render(page());
    await act(() => cache.refetchQueries({ predicate: query => query.queryKey[4] === 'listStockMovements' }));
    expect(await screen.findByText('Temporary after denial')).toBeInTheDocument();
    expect(screen.queryAllByText(/Mai Nguyễn|SKU-2|DEMO-001|Kho phụ/)).toHaveLength(0);
    const requests = vi.spyOn(globalThis, 'fetch');
    await act(() => cache.invalidateQueries({ predicate: query => query.queryKey[4] === 'listProducts' }));
    expect(requests).not.toHaveBeenCalled();
    setOperationFailure('listStockMovements', null);
    await act(() => cache.refetchQueries({ predicate: query => query.queryKey[4] === 'listStockMovements' }));
    expect(await screen.findByText('Áo mẫu A · M · Xanh · DEMO-001')).toBeInTheDocument();
});

it('R16 keeps the last verified page on a transient 503', async () => {
    render(page());
    expect(await screen.findByText('Áo mẫu A · M · Xanh · DEMO-001')).toBeInTheDocument();
    setOperationFailure('listStockMovements', { status: 503, code: 'TEMPORARY', message: 'Tạm thời gián đoạn' });
    await act(() => cache.refetchQueries({ predicate: query => query.queryKey[4] === 'listStockMovements' }));
    expect(await screen.findByText('Tạm thời gián đoạn')).toBeInTheDocument();
    expect(screen.getByText('Áo mẫu A · M · Xanh · DEMO-001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
});
