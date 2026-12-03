import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer({ cacheIsolationKey: 'ui028-w13-procurement-layout' });
    demoUrl = server.url;
    closeDemo = server.close;
});

test.afterAll(async () => closeDemo?.());

async function gotoDemo(page: import('@playwright/test').Page, route: string) {
    await page.goto(new URL(route, demoUrl).toString(), { waitUntil: 'domcontentloaded' });
    await page.getByRole('progressbar', { name: /^Đang tải (phiên làm việc|cửa hàng)$/ }).waitFor({ state: 'hidden', timeout: 30_000 });
    await page.getByRole('progressbar', { name: 'Đang tải màn hình', exact: true }).waitFor({ state: 'hidden', timeout: 30_000 });
    await expect(page.locator('main h1')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('main .MuiCircularProgress-root, main .MuiLinearProgress-root')).toHaveCount(0, { timeout: 30_000 });
}

async function chooseOption(page: import('@playwright/test').Page, label: string, value: string | RegExp, within?: import('@playwright/test').Locator) {
    const scope = within || page;
    await scope.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: value, exact: typeof value === 'string' }).click();
}

async function expectDialogWithinViewport(page: import('@playwright/test').Page, dialog: import('@playwright/test').Locator, width: number) {
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(900);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
}

const layoutRoutes = [
    { id: 'R44', path: '/s/shop-demo/suppliers', heading: 'Nhà cung cấp' },
    { id: 'R45', path: '/s/shop-demo/replenishment', heading: 'Đề nghị nhập' },
    { id: 'R46', path: '/s/shop-demo/purchases', heading: 'Đơn mua hàng' },
    { id: 'R47', path: '/s/shop-demo/receipts', heading: 'Nhận hàng' },
];
const layoutWidths = [320, 390, 768, 1280, 1440];

for (const route of layoutRoutes) {
    test(`${route.id} preserves the shared page gutter and contains its table at 320-1440px`, async ({ page }) => {
        const pageErrors: string[] = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        const observations = [];

        await page.setViewportSize({ width: layoutWidths[0], height: 900 });
        await gotoDemo(page, route.path);
        await expect(page.getByRole('heading', { name: route.heading, exact: true })).toBeVisible();
        await expect(page.locator('main [data-ui-table-layout="cards"]').first()).toBeVisible();

        for (const width of layoutWidths) {
            await page.setViewportSize({ width, height: 900 });
            const collection = width < 768 ? page.locator('main [data-ui-table-layout="cards"]').first() : page.getByRole('table').first();
            await expect(collection).toBeVisible();
            await expect(page.locator('main#main-content')).toHaveCSS('padding-left', '8px');
            const geometry = await page.evaluate(() => ({
                clientWidth: document.documentElement.clientWidth,
                scrollWidth: document.documentElement.scrollWidth,
            }));
            expect(geometry.scrollWidth, `${route.id} document width at ${width}px`).toBeLessThanOrEqual(geometry.clientWidth);
            observations.push({ width, ...geometry });
        }

        expect(observations).toHaveLength(layoutWidths.length);
        expect(pageErrors).toEqual([]);
    });
}

async function mockTwoPageLists(page: import('@playwright/test').Page, endpoints: string[]) {
    await page.addInitScript(listEndpoints => {
        const originalFetch = window.fetch;
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
            const endpoint = url.pathname.split('/').at(-1);
            if (method !== 'GET' || url.origin !== location.origin || !endpoint || !listEndpoints.includes(endpoint)) return originalFetch(input, init);
            const cursor = url.searchParams.get('cursor');
            url.searchParams.delete('cursor');
            const response = await originalFetch(url, init);
            if (!response.ok) return response;
            const body = await response.json();
            return Response.json({ ...body, page: { ...body.page, hasMore: !cursor, nextCursor: cursor ? null : endpoint } });
        };
    }, endpoints);
}

test('R44 remembers the previous page of each supplier list while paging the other list', async ({ page }) => {
    await mockTwoPageLists(page, ['suppliers', 'supplier-offers']);
    await gotoDemo(page, '/s/shop-demo/suppliers');
    const previous = page.getByRole('button', { name: 'Trang trước', exact: true });
    const next = page.getByRole('button', { name: 'Trang tiếp', exact: true });
    await expect(previous).toHaveCount(2);
    await expect(previous.first()).toBeDisabled();
    await expect(previous.last()).toBeDisabled();
    await next.first().click();
    await expect(page).toHaveURL(/\?supplierCursor=suppliers$/);
    await expect(previous).toHaveCount(2);
    await expect(previous.first()).toBeEnabled();
    await next.last().click();
    await expect(page).toHaveURL(/\?supplierCursor=suppliers&offerCursor=supplier-offers$/);
    await expect(previous).toHaveCount(2);
    await expect(previous.first()).toBeEnabled();
    await expect(previous.last()).toBeEnabled();

    await previous.first().click();
    await expect(page).toHaveURL(/\?offerCursor=supplier-offers$/);
    await expect(previous).toHaveCount(2);
    await expect(previous.first()).toBeDisabled();
    await expect(previous.last()).toBeEnabled();
    await previous.last().click();
    await expect(page).toHaveURL(/\/suppliers$/);
    await expect(previous).toHaveCount(2);
    await expect(previous.first()).toBeDisabled();
    await expect(previous.last()).toBeDisabled();
});

test('R45 keeps the previous page available when switching between replenishment lists', async ({ page }) => {
    await mockTwoPageLists(page, ['purchase-suggestions', 'reorder-rules']);
    await gotoDemo(page, '/s/shop-demo/replenishment');
    const previous = page.getByRole('button', { name: 'Trang trước', exact: true });
    const next = page.getByRole('button', { name: 'Trang tiếp', exact: true });
    const suggestions = page.getByRole('tab', { name: 'Đề nghị nhập', exact: true });
    const rules = page.getByRole('tab', { name: 'Quy tắc theo SKU', exact: true });
    await next.click();
    await expect(page).toHaveURL(/\?suggestionCursor=purchase-suggestions$/);
    await expect(previous).toBeEnabled();
    await rules.click();
    await expect(previous).toBeDisabled();
    await next.click();
    await expect(page).toHaveURL(/\?suggestionCursor=purchase-suggestions&ruleCursor=reorder-rules$/);
    await expect(previous).toBeEnabled();
    await suggestions.click();
    await expect(previous).toBeEnabled();
    await previous.click();
    await expect(page).toHaveURL(/\?ruleCursor=reorder-rules$/);
    await rules.click();
    await expect(previous).toBeEnabled();
});

test('Procurement supplier, offer, rule, purchase and receipt dialogs fit narrow and desktop viewports without writes', async ({ page }) => {
    const pageErrors: string[] = [];
    const writes: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('request', request => {
        if (request.method() !== 'POST') return;
        const url = new URL(request.url());
        if (/\/shops\/shop-demo\/(suppliers|supplier-offers|reorder-rules|purchase-orders|goods-receipts)(\/|$)/.test(url.pathname)) writes.push(url.pathname);
    });

    for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 900 });

        await gotoDemo(page, '/s/shop-demo/suppliers');
        await page.getByRole('button', { name: 'Thêm nhà cung cấp', exact: true }).click();
        await expectDialogWithinViewport(page, page.getByRole('dialog', { name: 'Nhà cung cấp mới' }), width);
        await page.keyboard.press('Escape');
        const supplier = page.getByRole('region', { name: 'Nhà cung cấp', exact: true })
            .getByRole(width < 768 ? 'listitem' : 'row').filter({ hasText: 'Xưởng hàng mẫu' });
        await supplier.getByRole('button', { name: 'Thêm báo giá', exact: true }).click();
        await expectDialogWithinViewport(page, page.getByRole('dialog', { name: /Báo giá — Xưởng hàng mẫu/ }), width);
        await page.keyboard.press('Escape');

        await gotoDemo(page, '/s/shop-demo/replenishment');
        await page.getByRole('button', { name: 'Thêm quy tắc', exact: true }).click();
        const rule = page.getByRole('dialog', { name: 'Quy tắc nhập lại' });
        await expectDialogWithinViewport(page, rule, width);
        await chooseOption(page, 'Báo giá / SKU', /v-p1 · supplier-01/, rule);
        await expect(rule.getByRole('button', { name: 'Lưu quy tắc' })).toBeEnabled();
        await page.keyboard.press('Escape');

        await gotoDemo(page, '/s/shop-demo/purchases');
        const purchaseRow = page.getByRole('region', { name: 'Đơn mua hàng', exact: true })
            .getByRole(width < 768 ? 'listitem' : 'row').filter({ hasText: 'seed-purchaseorder-10046' });
        await purchaseRow.getByRole('button', { name: 'Xem chi tiết', exact: true }).click({ timeout: 10_000 });
        const purchaseDetail = page.getByRole('dialog', { name: 'Đơn mua seed-purchaseorder-10046', exact: true });
        await expect(purchaseDetail.getByText('Xưởng hàng mẫu', { exact: true })).toBeVisible();
        await expectDialogWithinViewport(page, purchaseDetail, width);
        await page.keyboard.press('Escape');
        await expect(purchaseDetail).toBeHidden();

        await page.getByRole('button', { name: 'Tạo đơn mua', exact: true }).click();
        const purchase = page.getByRole('dialog', { name: 'Đơn mua mới' });
        await expectDialogWithinViewport(page, purchase, width);
        await expect(purchase).toHaveCSS('width', `${Math.min(768, width - 32)}px`);
        await expect(purchase.locator('.MuiDialogActions-root')).toHaveCSS('padding', '8px 16px');
        await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu', purchase);
        await chooseOption(page, 'Báo giá dòng 1', /v-p1/, purchase);
        await expect(purchase.getByRole('spinbutton', { name: 'Số lượng dòng 1' })).toHaveValue('5');
        await expect(purchase.getByRole('button', { name: 'Lưu đơn nháp' })).toBeEnabled();
        await page.keyboard.press('Escape');

        await gotoDemo(page, '/s/shop-demo/receipts');
        await page.getByRole('button', { name: 'Tạo phiếu nhận', exact: true }).click();
        const receipt = page.getByRole('dialog', { name: 'Phiếu nhận hàng mới' });
        await expectDialogWithinViewport(page, receipt, width);
        await expect(receipt).toHaveCSS('width', `${Math.min(768, width - 32)}px`);
        await chooseOption(page, 'Đơn mua đã xác nhận', 'seed-purchaseorder-10046', receipt);
        await expect(receipt.getByText('Đặt 10 · đã nhận 4 · bị từ chối 0 · còn 6')).toBeVisible();
        await expect(receipt.getByRole('spinbutton', { name: 'Nhận đạt mã biến thể v-p6' })).toBeVisible();
        await page.keyboard.press('Escape');
    }

    expect(writes).toEqual([]);
    expect(pageErrors).toEqual([]);
});
