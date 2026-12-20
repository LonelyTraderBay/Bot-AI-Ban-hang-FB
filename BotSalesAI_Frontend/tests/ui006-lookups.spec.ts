import { createGotoDemo, setDemoControl } from './session/demo-controls';
import { test, expect } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer({ runtime: 'dev' });
    demoUrl = server.url;
    closeDemo = server.close;
});

test.afterAll(async () => closeDemo?.());

const gotoDemo = createGotoDemo(() => demoUrl);

async function clickNavigation(page: import('@playwright/test').Page, label: string) {
    await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: label, exact: true }).click();
}

async function loadAllLookup(page: import('@playwright/test').Page, dialog: import('@playwright/test').Locator, label: string, collection: string) {
    for (let pageNumber = 0; pageNumber < 20; pageNumber++) {
        const button = dialog.getByRole('button', { name: `Tải thêm ${label}`, exact: true });
        // The final page can remove the button between two awaited locator reads.
        await expect.poll(() => button.evaluateAll(buttons => {
            if (buttons.length > 1) throw new Error('Ambiguous lookup load-more button');
            return buttons.length === 0 || (!buttons[0].matches(':disabled')
                && buttons[0].getAttribute('aria-disabled') !== 'true');
        }), { timeout: 30_000 }).toBe(true);
        if (!(await button.count())) return;
        const response = page.waitForResponse(result => result.request().method() === 'GET'
            && new URL(result.url()).pathname.endsWith(`/${collection}`)
            && Boolean(new URL(result.url()).searchParams.get('cursor')));
        await button.click();
        const pageResponse = await response;
        expect(pageResponse.ok(), `GET ${collection} cursor page`).toBeTruthy();
        expect(await pageResponse.finished(), `GET ${collection} response body`).toBeNull();
    }
    throw new Error(`Lookup ${label} exceeded the pagination safety bound`);
}

async function clickTableNext(page: import('@playwright/test').Page, tableIndex: number, collection: string) {
    const table = page.getByRole('table').nth(tableIndex);
    const firstRow = table.getByRole('row').nth(1);
    const previous = await firstRow.textContent();
    const response = page.waitForResponse(result => result.request().method() === 'GET'
        && new URL(result.url()).pathname.endsWith(`/${collection}`)
        && Boolean(new URL(result.url()).searchParams.get('cursor')));
    await page.getByRole('button', { name: 'Trang tiếp', exact: true }).nth(tableIndex).click();
    await response;
    await expect(firstRow).not.toHaveText(previous || '');
}

async function collectPagedCount(page: import('@playwright/test').Page, collection: string) {
    return page.evaluate(async collectionName => {
        let cursor = '';
        let count = 0;
        for (let pageNumber = 0; pageNumber < 20; pageNumber++) {
            const url = new URL(`/api/v2/shops/shop-demo/${collectionName}`, location.origin);
            url.searchParams.set('limit', '100');
            if (cursor) url.searchParams.set('cursor', cursor);
            const response = await fetch(url);
            if (!response.ok) throw new Error(`GET ${url.pathname} returned ${response.status}`);
            const envelope = await response.json();
            count += envelope.data.length;
            if (!envelope.page?.hasMore) return count;
            cursor = envelope.page.nextCursor;
            if (!cursor) throw new Error(`GET ${url.pathname} omitted its next cursor`);
        }
        throw new Error(`GET ${collectionName} exceeded the pagination safety bound`);
    }, collection);
}

test('UI006.C05 lookup and table cursors reach records after 150 synthetic suppliers, offers, and orders', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/settings/warehouses');
    await expect(page.getByRole('heading', { name: 'Quản trị kho', exact: true })).toBeVisible();

    const seeded = await page.evaluate(async () => {
        const { insert } = await import('/src/mocks/database.ts');
        const targetSupplierId = 'ui006-supplier-001';
        const targetOfferId = 'ui006-offer-001';
        const targetOrderId = 'ui006-order-001';

        // This case measures cursor reads, so seed valid mock rows without unrelated serial POSTs.
        for (let index = 1; index <= 150; index++) {
            const suffix = String(index).padStart(3, '0');
            const supplierId = `ui006-supplier-${suffix}`;
            insert('suppliers', 'Supplier', 'shop-demo', {
                id: supplierId,
                name: `UI006 nhà cung cấp ${suffix}`,
                contactLabel: `UI006 liên hệ ${suffix}`,
                currency: 'VND',
                leadTimeDays: 1,
                paymentTerms: 'Thanh toán theo xác nhận mẫu',
                sendMethod: 'manual',
                approvedAdapterId: null,
                status: index === 1 ? 'approved' : 'draft',
            });
            insert('offers', 'SupplierOffer', 'shop-demo', {
                id: `ui006-offer-${suffix}`,
                supplierId,
                variantId: 'v-p1',
                unitCost: { amount: '123456', currency: 'VND' },
                minimumQuantity: 1,
                packSize: 1,
                leadTimeDays: 1,
                validUntil: null,
            });
            insert('orders', 'Order', 'shop-demo', {
                id: `ui006-order-${suffix}`,
                customerId: 'c1',
                conversationId: null,
                warehouseId: 'warehouse-01',
                orderState: 'draft',
                fulfillmentState: 'unfulfilled',
                paymentState: 'unpaid',
                lines: [],
                total: { amount: '123456', currency: 'VND' },
                allowedActions: [],
                redactedFields: [],
                prepTaskId: null,
                shipmentIds: [],
                paymentMethod: 'cod',
                customerConfirmationId: null,
                shippingAddressId: null,
                recognitionPolicyVersion: 'synthetic-policy-1',
            });
        }

        return { targetSupplierId, targetOfferId, targetOrderId };
    });
    await clickNavigation(page, 'Đơn mua hàng');
    await expect(page.getByRole('heading', { name: 'Đơn mua hàng', exact: true })).toBeVisible();
    const [supplierCount, offerCount, orderCount] = await Promise.all([
        collectPagedCount(page, 'suppliers'),
        collectPagedCount(page, 'supplier-offers'),
        collectPagedCount(page, 'orders'),
    ]);
    expect(supplierCount).toBeGreaterThanOrEqual(150);
    expect(offerCount).toBeGreaterThanOrEqual(150);
    expect(orderCount).toBeGreaterThanOrEqual(150);

    await clickNavigation(page, 'Nhà cung cấp');
    await expect(page.getByRole('table')).toHaveCount(2);
    const supplierTable = page.getByRole('table').nth(0);
    const targetSupplierRow = supplierTable.getByRole('row').filter({ hasText: 'UI006 nhà cung cấp 001' });
    for (let pageNumber = 0; pageNumber < 12 && !(await targetSupplierRow.count()); pageNumber++) {
        await clickTableNext(page, 0, 'suppliers');
    }
    await expect(targetSupplierRow).toBeVisible();
    await expect(page).toHaveURL(/supplierCursor=/);

    const offerTable = page.getByRole('table').nth(1);
    const targetOfferRow = offerTable.getByRole('row').filter({ hasText: 'UI006 nhà cung cấp 001' });
    for (let pageNumber = 0; pageNumber < 12 && !(await targetOfferRow.count()); pageNumber++) {
        await clickTableNext(page, 1, 'supplier-offers');
    }
    await expect(targetOfferRow).toBeVisible();
    await expect(page).toHaveURL(/supplierCursor=.*offerCursor=/);

    await clickNavigation(page, 'Đơn mua hàng');
    await page.getByRole('button', { name: 'Tạo đơn mua', exact: true }).click();
    const purchaseDialog = page.getByRole('dialog', { name: 'Đơn mua mới' });
    const supplierSelect = purchaseDialog.getByRole('combobox', { name: 'Nhà cung cấp đã duyệt' });
    await loadAllLookup(page, purchaseDialog, 'nhà cung cấp', 'suppliers');
    await supplierSelect.click();
    await page.getByRole('option', { name: 'UI006 nhà cung cấp 001', exact: true }).click();

    const targetOfferLabel = 'v-p1 · 123456 VND · MOQ 1 / quy cách 1';
    const offerSelect = purchaseDialog.getByRole('combobox', { name: 'Báo giá dòng 1' });
    await expect(purchaseDialog.getByRole('status').filter({ hasText: 'Báo giá dòng 1' })).toContainText('Chưa có báo giá phù hợp');
    await expect(offerSelect).toHaveCount(0);
    await loadAllLookup(page, purchaseDialog, 'báo giá', 'supplier-offers');
    await offerSelect.click();
    await page.getByRole('option', { name: targetOfferLabel, exact: true }).click();

    const purchaseRequest = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/purchase-orders'));
    const purchaseResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/purchase-orders'));
    await purchaseDialog.getByRole('button', { name: 'Lưu đơn nháp', exact: true }).click();
    expect((await purchaseRequest).postDataJSON()).toMatchObject({ supplierId: seeded.targetSupplierId, lines: [{ supplierOfferId: seeded.targetOfferId, variantId: 'v-p1', quantity: 1 }] });
    const created = await purchaseResponse;
    expect(created.status()).toBe(201);
    const { data: { id: purchaseId } } = await created.json() as { data: { id: string } };
    expect(purchaseId).toBeTruthy();
    const purchaseDetail = page.getByRole('dialog', { name: `Đơn mua ${purchaseId}`, exact: true });
    await expect(purchaseDetail).toBeVisible();
    await purchaseDetail.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    await expect(purchaseDetail).toBeHidden();

    await clickNavigation(page, 'Đơn hàng');
    const ordersTable = page.getByRole('table').first();
    const targetOrderRow = ordersTable.getByRole('row').filter({ hasText: seeded.targetOrderId });
    for (let pageNumber = 0; pageNumber < 20 && !(await targetOrderRow.count()); pageNumber++) {
        await clickTableNext(page, 0, 'orders');
    }
    await expect(targetOrderRow).toBeVisible();
    expect(seeded.targetOrderId).toBeTruthy();
});

test('R08 filters both previews before paging and includes shipments outside the ten recent orders', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/customers');
    await expect(page.getByRole('heading', { name: 'Khách hàng', exact: true })).toBeVisible();
    await page.evaluate(async () => {
        const { db } = await import('/src/mocks/database.ts');
        const target = db.shipments[0];
        const other = { ...db.orders[0], customerId: 'c2', id: 'other-order' };
        db.orders.unshift(other, ...Array.from({ length: 11 }, (_, i) => ({ ...db.orders[0], id: 'recent-' + i, customerId: 'c1' })));
        db.shipments = [...Array.from({ length: 101 }, (_, i) => ({ ...target, id: 'other-' + i, orderId: other.id })),
            { ...target, trackingCode: 'R08-target' }];
        db.serviceCases = [...Array.from({ length: 11 }, (_, i) => ({ ...db.serviceCases[0], id: 'case-other-' + i, customerId: 'c2' })),
            { ...db.serviceCases[0], customerId: 'c1', summary: 'R08-old-case' }];
    });
    const seen: URL[] = [];
    page.on('request', request => {
        const url = new URL(request.url());
        if (request.method() === 'GET' && /\/(shipments|service-cases)$/.test(url.pathname)) seen.push(url);
    });
    await page.getByRole('row').filter({ hasText: 'Linh (khách mẫu)' }).getByRole('link', { name: 'Hồ sơ', exact: true }).click();
    await expect(page.getByText('R08-target', { exact: true })).toBeVisible();
    await expect(page.getByText('R08-old-case', { exact: true })).toBeVisible();
    await expect(page.getByText('other-order', { exact: true })).toHaveCount(0);
    expect([...new Set(seen.map(url => url.pathname.split('/').at(-1)))].sort()).toEqual(['service-cases', 'shipments']);
    for (const url of seen) {
        expect(url.searchParams.get('customerId')).toBe('c1');
        expect(url.searchParams.get('limit')).toBe('10');
    }
});

test('UI006.C04 bounded previews disclose their sample and link to full collections', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    await page.getByRole('button', { name: 'Thông tin khách' }).click();
    await page.getByRole('dialog', { name: 'Thông tin khách' }).getByRole('button', { name: 'Luồng tư vấn mẫu' }).click();
    await page.getByRole('tab', { name: 'Giá & tồn' }).click();
    await expect(page.getByText('Preview giới hạn ở 100 sản phẩm và 100 snapshot đầu tiên; không phải danh sách đầy đủ.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mở danh sách sản phẩm' })).toHaveAttribute('href', '/s/shop-demo/products');
    await expect(page.getByRole('link', { name: 'Mở danh sách tồn kho' })).toHaveAttribute('href', '/s/shop-demo/inventory');

    await gotoDemo(page, '/s/shop-demo/knowledge');
    await expect(page.getByText(/Bản đối chiếu giới hạn ở 100 sản phẩm và 100 snapshot đầu tiên/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mở danh sách sản phẩm' })).toHaveAttribute('href', '/s/shop-demo/products');
    await expect(page.getByRole('link', { name: 'Mở danh sách tồn kho' })).toHaveAttribute('href', '/s/shop-demo/inventory');

    await gotoDemo(page, '/s/shop-demo/customers/c1');
    await expect(page.getByText('Tối đa 10 vận đơn gần đây của khách hàng này.')).toBeVisible();
    await expect(page.getByText('Tối đa 10 yêu cầu hỗ trợ gần đây của khách hàng này.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem danh sách yêu cầu hỗ trợ' })).toHaveAttribute('href', '/s/shop-demo/service-cases');
    await expect(page.getByRole('link', { name: 'Mở danh sách vận đơn' })).toHaveAttribute('href', '/s/shop-demo/shipments');
});

test('UI006.C02 selected order identity survives a failed search and cursor retry', async ({ page }) => {
    const selectedOrderId = 'DH-DEMO-RETURN-02';
    const initialOrders = page.waitForResponse(response => response.request().method() === 'GET'
        && new URL(response.url()).pathname.endsWith('/orders')
        && !new URL(response.url()).searchParams.has('q')
        && !new URL(response.url()).searchParams.has('cursor'));
    const detailRequest = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith(`/orders/${selectedOrderId}`));
    await gotoDemo(page, `/s/shop-demo/returns?orderId=${selectedOrderId}`);
    await Promise.all([initialOrders, detailRequest]);
    await setDemoControl(page, 'fault', 'forbidden');
    await page.getByRole('button', { name: 'Tạo yêu cầu trả', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Yêu cầu trả hàng' });
    const selectedOrder = dialog.getByRole('combobox', { name: 'Đơn đủ điều kiện trả' });
    await expect(selectedOrder).toContainText(selectedOrderId);

    const query = 'ui006-no-matching-order';
    const failedSearch = page.waitForResponse(response => response.request().method() === 'GET'
        && new URL(response.url()).pathname.endsWith('/orders')
        && new URL(response.url()).searchParams.get('q') === query);
    await dialog.getByRole('textbox', { name: 'Tìm đơn hàng' }).fill(query);
    const failedResponse = await failedSearch;
    expect(failedResponse.status()).toBe(403);
    await expect(selectedOrder).toContainText(selectedOrderId);
    await expect(dialog.getByRole('alert').filter({ hasText: 'Mô phỏng mất quyền của truy vấn này.' })).toHaveCount(1);
    const retrySearch = page.waitForResponse(response => response.request().method() === 'GET'
        && new URL(response.url()).pathname.endsWith('/orders')
        && new URL(response.url()).searchParams.get('q') === query
        && response.status() === 200);
    await dialog.getByRole('button', { name: 'Thử lại danh sách đơn', exact: true }).click();
    await retrySearch;
    await expect(selectedOrder).toContainText(selectedOrderId);
    await expect(dialog.getByRole('spinbutton', { name: /tối đa/ })).toHaveCount(1);
    await expect(dialog.getByRole('button', { name: 'Tạo yêu cầu', exact: true })).toBeDisabled();
});
