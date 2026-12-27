import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';
import { setDemoControl, waitForDemoMenu } from './session/demo-controls';

let server: Awaited<ReturnType<typeof startDemoServer>>;
const orderId = 'd97dc9be-dcee-4d98-957b-3766450a4368';

test.beforeAll(async () => { server = await startDemoServer({ runtime: 'dev' }); });
test.afterAll(async () => server?.close());

test('R17 keeps dense desktop rows and primary order information on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${server.url}/s/shop-demo/orders`);
    const main = page.getByRole('main');
    const region = main.getByRole('region', { name: 'Danh sách đơn hàng' });
    const rows = region.locator('tbody tr');
    await expect(rows.first()).toBeVisible();
    const heights = await rows.evaluateAll(items => items.slice(0, 3).map(row => row.getBoundingClientRect().height));
    expect(heights).toHaveLength(3);
    for (const height of heights) {
        expect(height).toBeGreaterThanOrEqual(44);
        expect(height).toBeLessThanOrEqual(48);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const h1 = main.getByRole('heading', { level: 1 });
    const create = main.getByRole('button', { name: 'Tạo đơn hàng' });
    const card = region.getByRole('listitem').first();
    await expect(card.getByText('Giao hàng', { exact: true })).toBeVisible();
    await expect(card.getByText('Thanh toán', { exact: true })).toBeVisible();
    const titleBox = (await h1.boundingBox())!;
    const createBox = (await create.boundingBox())!;
    expect(createBox.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(titleBox.y + titleBox.height / 2 - createBox.y - createBox.height / 2)).toBeLessThanOrEqual(1);
    await main.getByRole('tab', { name: 'Đang nhập' }).click();
    await expect(page).toHaveURL(/\?tab=drafts$/);
    await expect(main.getByRole('region', { name: 'Đơn đang nhập' })).toBeVisible();
});

test('R17 retains each tab’s page history while paging the other tab', async ({ page }) => {
    await page.addInitScript(() => {
        const original = window.fetch;
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            const list = url.origin === location.origin && /\/api\/v2\/shops\/shop-demo\/(orders|conversation-order-drafts)$/.exec(url.pathname);
            if (!list) return original.call(window, input, init);
            const cursor = url.searchParams.get('cursor');
            url.searchParams.delete('cursor');
            const response = await original.call(window, url, init);
            if (!response.ok) return response;
            const body = await response.json();
            return Response.json({ ...body, page: { ...body.page, hasMore: !cursor, nextCursor: cursor ? null : list[1] + '-page-2' } });
        };
    });
    await page.goto(server.url + '/s/shop-demo/orders');
    const main = page.getByRole('main');
    const orderList = main.getByRole('region', { name: 'Danh sách đơn hàng', exact: true }).locator('..');
    const draftList = main.getByRole('region', { name: 'Đơn đang nhập', exact: true }).locator('..');
    const orders = main.getByRole('tab', { name: 'Đơn hàng', exact: true });
    const drafts = main.getByRole('tab', { name: 'Đang nhập', exact: true });
    const hasBothCursors = (url: URL) => url.searchParams.get('cursor') === 'orders-page-2'
        && url.searchParams.get('draftCursor') === 'conversation-order-drafts-page-2';
    const nextOrderPage = orderList.getByRole('button', { name: 'Trang tiếp', exact: true });
    await expect(nextOrderPage).toBeEnabled({ timeout: 15_000 });
    // Customer names can change row height while the pointer is over the pager.
    await expect(orderList.getByRole('link', { name: /^Mã khách hàng:/ })).toHaveCount(0, { timeout: 15_000 });
    await nextOrderPage.click();
    await expect(page).toHaveURL(/cursor=orders-page-2/);

    await drafts.click();
    await expect(page).toHaveURL(url => url.searchParams.get('tab') === 'drafts' && url.searchParams.get('cursor') === 'orders-page-2');
    await draftList.getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    await expect(page).toHaveURL(hasBothCursors);
    await orders.click();
    await expect(page).toHaveURL(url => !url.searchParams.has('tab') && hasBothCursors(url));
    const previousOrderPage = orderList.getByRole('button', { name: 'Trang trước', exact: true });
    await expect(previousOrderPage).toBeEnabled();
    await previousOrderPage.click();
    await expect(page).not.toHaveURL(/[?&]cursor=/);
    await expect(page).toHaveURL(/draftCursor=conversation-order-drafts-page-2/);

    await drafts.click();
    await expect(page).toHaveURL(url => url.searchParams.get('tab') === 'drafts' && !url.searchParams.has('cursor')
        && url.searchParams.get('draftCursor') === 'conversation-order-drafts-page-2');
    const previousDraftPage = draftList.getByRole('button', { name: 'Trang trước', exact: true });
    await expect(previousDraftPage).toBeEnabled();
    await previousDraftPage.click();
    await expect(page).not.toHaveURL(/[?&]draftCursor=/);

    // Model a history update whose search params the router has not rendered yet.
    await orders.evaluate(tab => {
        const url = new URL(window.location.href);
        url.searchParams.set('cursor', 'orders-page-2');
        url.searchParams.set('draftCursor', 'conversation-order-drafts-page-2');
        window.history.replaceState(window.history.state, '', url);
        (tab as HTMLButtonElement).click();
    });
    await expect(page).toHaveURL(url => !url.searchParams.has('tab') && hasBothCursors(url));
});

test('R18 shows products and leaves the draft submission within reach on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${server.url}/s/shop-demo/orders/new`);
    const main = page.getByRole('main');
    const products = main.getByRole('heading', { name: 'Sản phẩm đặt mua' });
    const product = main.getByRole('combobox', { name: 'Sản phẩm 1' });
    const submit = main.getByRole('button', { name: 'Lưu đơn nháp' });
    await expect(products).toBeInViewport();
    await expect(submit).toBeInViewport({ ratio: 1 });
    await expect(submit).toBeDisabled();
    expect(await product.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.bottom - 2));
    })).toBe(true);

    await main.getByRole('combobox', { name: 'Khách hàng', exact: true }).click();
    await page.getByRole('option', { name: 'Linh (khách mẫu)', exact: true }).click();
    await product.click();
    await page.getByRole('option', { name: 'Áo thun Essential · L · Than · AO-002', exact: true }).click();
    await expect(submit).toBeEnabled();
    await expect(submit).toBeInViewport({ ratio: 1 });
    const delivery = main.getByRole('heading', { name: 'Giao hàng và thanh toán' });
    expect((await products.boundingBox())!.y).toBeLessThan((await delivery.boundingBox())!.y);
    await expect(main.getByText('Tạm tính', { exact: true })).toHaveCount(0);
});

test('R19 links to its conversation and reveals and copies the full server order ID', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async (value: string) => sessionStorage.setItem('copied-order-id', value),
    } }));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${server.url}/s/shop-demo/overview`);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(async id => {
        const database = '/src/mocks/database.ts';
        const { find, insert } = await import(database);
        insert('orders', 'Order', 'shop-demo', { ...find('orders', 'DH-1001', 'shop-demo'), id });
    }, orderId);
    await page.getByRole('button', { name: 'Mở menu' }).click();
    await page.getByRole('link', { name: 'Đơn hàng', exact: true }).click();
    const order = page.getByRole('region', { name: 'Danh sách đơn hàng' }).getByRole('listitem').filter({ hasText: orderId });
    await order.getByRole('link', { name: 'Xem đơn', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${orderId}$`));

    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Chi tiết đơn hàng');
    const conversation = main.getByRole('link', { name: 'Mở hội thoại' });
    await expect(conversation).toHaveAttribute('href', '/s/shop-demo/inbox/cv1');
    await expect(conversation).toBeInViewport();
    const statuses = main.getByRole('region', { name: 'Trạng thái đơn hàng' });
    for (const label of ['Đơn hàng', 'Giao hàng', 'Thanh toán']) await expect(statuses.getByText(label, { exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Giá trị đơn hàng' })).toBeVisible();
    await main.getByRole('button', { name: 'Xem mã đơn hàng' }).press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Mã đơn hàng' });
    await expect(dialog.getByText(orderId, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Sao chép mã đơn hàng' }).click();
    await expect(dialog.getByRole('status')).toHaveText('Đã sao chép mã đơn hàng.');
    expect(await page.evaluate(() => sessionStorage.getItem('copied-order-id'))).toBe(orderId);
    await page.keyboard.press('Escape');
    await expect(main.getByRole('button', { name: 'Xem mã đơn hàng' })).toBeFocused();
    await conversation.click();
    await expect(page).toHaveURL(/\/inbox\/cv1$/);
    await page.goBack();
    await expect(conversation).toBeVisible();
    await setDemoControl(page, 'role', 'warehouse');
    await expect(main.getByRole('link', { name: 'Mở hội thoại' })).toHaveCount(0);
});

test('R19 cancelled order keeps the total card compact and shows each reference once', async ({ page, browserName }) => {
    const sku = 'SKU-R19-REFERENCE-01';
    await page.goto(server.url + '/s/shop-demo/overview');
    await expect(page.locator('main h1')).toBeVisible();
    await page.evaluate(async ({ id, sku }) => {
        const database = '/src/mocks/database.ts';
        const { find, insert } = await import(database);
        const order = find('orders', 'DH-1001', 'shop-demo');
        insert('orders', 'Order', 'shop-demo', {
            ...order, id, version: 4, orderState: 'cancelled', prepTaskId: 'seed-workitem-10009', allowedActions: [],
            lines: [{ ...order.lines[0], sku, name: sku + ' · Sản phẩm hồi quy' }],
        });
        const next = '/s/shop-demo/orders/' + id;
        window.history.pushState({}, '', next);
        window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    }, { id: orderId, sku });

    const main = page.getByRole('main');
    const shipping = main.getByRole('heading', { name: 'Khách và giao hàng', exact: true }).locator('xpath=ancestor::*[@data-ui-density][1]');
    const value = main.getByRole('heading', { name: 'Giá trị đơn hàng', exact: true }).locator('xpath=ancestor::*[@data-ui-density][1]');
    await expect(shipping).toBeVisible();
    await expect.soft(main.getByText('Kho chính · dữ liệu tổng hợp · MAIN', { exact: true })).toBeVisible({ timeout: 3_000 });
    await expect.soft(main.getByRole('link', { name: 'Chuẩn bị đơn', exact: true })).toHaveCount(0, { timeout: 1_000 });
    await expect(main.getByText('Phiên bản 4', { exact: true })).toBeVisible();
    const header = shipping.locator('[data-ui-panel-header]');
    await expect.soft(header.getByRole('link', { name: 'Linh (khách mẫu)', exact: true })).toBeVisible({ timeout: 3_000 });

    for (const width of [1440, 768, 767, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        const total = await value.evaluate(panel => {
            const bottom = panel.querySelector('[data-ui-detail-line]')!.getBoundingClientRect().bottom;
            return { extra: panel.getBoundingClientRect().bottom - bottom, gap: getComputedStyle(panel.parentElement!).gap };
        });
        expect.soft(total.extra, 'Giữ đúng đệm và viền dưới Tổng tiền tại ' + width).toBeCloseTo(13, 0);
        expect.soft(total.gap).toBe('16px');
        const viewport = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
        expect.soft(viewport.content).toBeLessThanOrEqual(viewport.viewport);
        const customer = main.getByRole('link', { name: 'Linh (khách mẫu)', exact: true });
        const target = (await customer.boundingBox())!;
        const cssMinHeight = await customer.evaluate(link => getComputedStyle(link).minHeight);
        const minHeight = cssMinHeight.endsWith('px') ? Number.parseFloat(cssMinHeight) : Number.NaN;
        expect.soft(minHeight, `CSS min-height của liên kết khách hàng tại ${width}px`).toBeGreaterThanOrEqual(44);
        // Firefox's bounding-box height can undershoot an exact 44px minimum by floating-point noise.
        const heightRoundingTolerance = browserName === 'firefox' && minHeight === 44 ? 0.0001 : 0;
        expect.soft(target.width, `Chiều rộng vùng bấm khách hàng tại ${width}px`).toBeGreaterThanOrEqual(44);
        expect.soft(target.height, `Chiều cao vùng bấm khách hàng tại ${width}px`).toBeGreaterThanOrEqual(44 - heightRoundingTolerance);
        const title = (await shipping.getByRole('heading', { name: 'Khách và giao hàng' }).boundingBox())!;
        if (width < 768) expect.soft(target.x).toBeCloseTo(title.x, 1);
        else expect.soft(target.y + target.height / 2).toBeCloseTo(title.y + title.height / 2, 1);
        const products = main.getByRole('heading', { name: 'Sản phẩm trong đơn', exact: true }).locator('xpath=ancestor::*[@data-ui-density][1]');
        await expect.soft(products.getByText('Sản phẩm hồi quy', { exact: true })).toHaveCount(1, { timeout: 1_000 });
        await expect.soft(products.getByText(sku, { exact: true })).toHaveCount(1);
        await expect.soft(products.getByText(sku + ' · Sản phẩm hồi quy', { exact: true })).toHaveCount(0, { timeout: 1_000 });
    }
});

test('R19 keeps a fresh quote valid after the order has been open past the quote lifetime', async ({ page }) => {
    await page.clock.install();
    await page.goto(server.url + '/s/shop-demo/orders/DH-1001');
    const issueQuote = page.getByRole('button', { name: 'Lấy báo giá hiện tại', exact: true });
    await expect(issueQuote).toBeVisible();
    await page.clock.setSystemTime(await page.evaluate(() => Date.now()) + 16 * 60_000);
    const quoteResponse = page.waitForResponse(response =>
        response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/orders/DH-1001/quote'));
    await issueQuote.click();
    const response = await quoteResponse;
    expect(response.ok()).toBe(true);
    const { data, meta } = await response.json();
    const validityMs = Date.parse(data.expiresAt) - Date.parse(meta.asOf);
    expect(validityMs).toBeGreaterThan(2_000);
    await expect(page.getByRole('heading', { name: 'Báo giá và xác nhận khách', exact: true })).toBeVisible();
    await page.clock.fastForward(2_000);
    const expired = page.getByText(/Báo giá đã hết hạn\. Lấy báo giá mới/);
    await expect(expired).toHaveCount(0);

    await page.getByRole('button', { name: 'Mô phỏng khách đồng ý báo giá', exact: true }).click();
    const confirm = page.getByRole('button', { name: 'Xác nhận đơn & giữ hàng', exact: true });
    await expect(confirm).toBeEnabled();
    await page.clock.setSystemTime(await page.evaluate(() => Date.now()) + validityMs + 1_000);
    await expect(expired).toBeVisible();
    await expect(confirm).toBeDisabled();
});

test('R19 groups preparation navigation and uses the existing warehouse read permission', async ({ page }) => {
    const url = server.url + '/s/shop-demo/orders/DH-DEMO-PAID-01';
    await page.goto(url);
    const main = page.getByRole('main');
    const prep = main.getByRole('link', { name: 'Chuẩn bị đơn', exact: true });
    await expect(prep).toHaveAttribute('href', '/s/shop-demo/fulfillment');
    expect.soft(await prep.evaluate(link => getComputedStyle(link.parentElement!).columnGap)).toBe('8px');
    expect((await prep.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect.soft(main.getByText('Kho chính · dữ liệu tổng hợp · MAIN', { exact: true })).toBeVisible({ timeout: 3_000 });

    await page.goto(server.url + '/s/shop-demo/overview');
    await setDemoControl(page, 'role', 'accountant');
    const lookups: string[] = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (path.startsWith('/api/v2/shops/shop-demo/warehouses/')) lookups.push(path);
    });
    await page.evaluate(() => {
        window.history.pushState({}, '', '/s/shop-demo/orders/DH-DEMO-PAID-01');
        window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    });
    await expect.soft(main.getByText('Không có quyền xem kho', { exact: true })).toBeVisible({ timeout: 3_000 });
    await expect.soft(prep).toHaveCount(0, { timeout: 1_000 });
    expect(lookups).toEqual([]);
});

test('R19 uses a readable warehouse fallback when its saved warehouse is unavailable', async ({ page }) => {
    const warehouseId = 'warehouse-missing-r19';
    await page.goto(server.url + '/s/shop-demo/overview');
    await expect(page.locator('main h1')).toBeVisible();
    const [response] = await Promise.all([
        page.waitForResponse(response => response.request().method() === 'GET'
            && response.url() === `${server.url}/api/v2/shops/shop-demo/warehouses/${warehouseId}`),
        page.evaluate(async ({ id, warehouseId }) => {
            const database = '/src/mocks/database.ts';
            const { find, insert } = await import(database);
            insert('orders', 'Order', 'shop-demo', { ...find('orders', 'DH-1001', 'shop-demo'), id, warehouseId });
            window.history.pushState({}, '', '/s/shop-demo/orders/' + id);
            window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
        }, { id: orderId, warehouseId }),
    ]);
    expect(response.status()).toBe(404);
    expect(await response.finished()).toBeNull();
    const main = page.getByRole('main');
    await expect.soft(main.getByText('Không tìm thấy kho', { exact: true })).toBeVisible({ timeout: 3_000 });
    await expect.soft(main.getByText(warehouseId, { exact: true })).toHaveCount(0, { timeout: 1_000 });
});

test('R18 focuses the visible control for a server field error and preserves the draft', async ({ page }) => {
    await page.addInitScript(() => {
        const fetchFromBrowser = window.fetch.bind(window);
        window.fetch = (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            const method = init?.method || (input instanceof Request ? input.method : 'GET');
            if (url.pathname !== '/api/v2/shops/shop-demo/orders' || method !== 'POST') return fetchFromBrowser(input, init);
            return Promise.resolve(new Response(JSON.stringify({
                type: 'about:blank', title: 'Dữ liệu chưa hợp lệ', status: 422,
                code: 'VALIDATION_ERROR', detail: 'Cần kiểm tra lại sản phẩm.', requestId: 'r18-field-error',
                errors: [{ path: '/lines/0/variantId', code: 'VARIANT_INVALID', message: 'Sản phẩm không còn khả dụng.' }],
            }), { status: 422, headers: { 'content-type': 'application/problem+json' } }));
        };
    });
    await page.goto(`${server.url}/s/shop-demo/orders/new`);
    const customer = page.getByRole('combobox', { name: 'Khách hàng', exact: true });
    await customer.click();
    await page.getByRole('option', { name: 'Linh (khách mẫu)', exact: true }).click();
    const product = page.getByRole('combobox', { name: 'Sản phẩm 1', exact: true });
    await product.click();
    await page.getByRole('option', { name: 'Áo thun Essential · L · Than · AO-002', exact: true }).click();
    await page.getByRole('button', { name: 'Lưu đơn nháp' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Sản phẩm không còn khả dụng.' })).toBeVisible();
    await expect(product).toBeFocused();
    await expect(product).toHaveAttribute('aria-invalid', 'true');
    await expect(product).toHaveText('Áo thun Essential · L · Than · AO-002');
});

test('R17 sends both state filters to the API, restores them from the URL and clears them together', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${server.url}/s/shop-demo/orders`);
    const orders = page.getByRole('region', { name: 'Danh sách đơn hàng' });
    await expect(orders.getByRole('listitem')).toHaveCount(3);
    await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Bộ lọc đơn hàng' });
    await dialog.getByRole('combobox', { name: 'Giao hàng', exact: true }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.getByRole('option', { name: 'Đã giao', exact: true }).click();
    await dialog.getByRole('combobox', { name: 'Thanh toán', exact: true }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.getByRole('option', { name: 'Đã xác minh', exact: true }).click();
    const filtered = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname.endsWith('/shops/shop-demo/orders') && url.searchParams.get('fulfillmentState') === 'delivered' && url.searchParams.get('paymentState') === 'verified';
    });
    await dialog.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
    expect((await filtered).status()).toBe(200);
    await expect(orders.getByRole('listitem')).toHaveCount(1);
    await expect(orders.getByRole('listitem')).toContainText('DH-DEMO-RETURN-02');
    await page.reload();
    await expect(orders.getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Bộ lọc (2)', exact: true }).click();
    await dialog.getByRole('button', { name: 'Đặt lại bộ lọc' }).click();
    await expect(orders.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Bộ lọc', exact: true })).toBeFocused();
});

test('R18 estimates current inputs through the API and removes an obsolete estimate without saving', async ({ page }) => {
    const creates: string[] = [];
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/shops/shop-demo/orders')) creates.push(request.url());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${server.url}/s/shop-demo/orders/new`);
    const compute = page.getByRole('button', { name: 'Tính dự toán', exact: true });
    await expect(compute).toBeDisabled();
    await page.getByRole('combobox', { name: 'Khách hàng', exact: true }).click();
    await waitForDemoMenu(page, 'Khách hàng *');
    await page.getByRole('option', { name: 'Linh (khách mẫu)', exact: true }).click();
    await page.getByRole('combobox', { name: 'Sản phẩm 1', exact: true }).click();
    await waitForDemoMenu(page, 'Sản phẩm 1');
    await page.getByRole('option', { name: 'Áo thun Essential · L · Than · AO-002', exact: true }).click();
    const quantity = page.getByRole('textbox', { name: 'Số lượng', exact: true });
    await quantity.fill('2');
    const first = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/orders/estimate'));
    await compute.click();
    const response = await first;
    expect(response.status()).toBe(200);
    expect(response.request().postDataJSON().lines[0].quantity).toBe(2);
    await expect(page.getByRole('status').filter({ hasText: 'Tạm tính tiền hàng' })).toContainText('498.000');
    await quantity.fill('3');
    await expect(page.getByText('Tạm tính tiền hàng', { exact: true })).toHaveCount(0);
    await compute.click();
    await expect(page.getByRole('status').filter({ hasText: 'Tạm tính tiền hàng' })).toContainText('747.000');
    expect(creates).toEqual([]);
    await expect(page.getByRole('button', { name: 'Lưu đơn nháp' })).toBeEnabled();
});
