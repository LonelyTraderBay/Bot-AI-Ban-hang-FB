import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer({ cacheIsolationKey: 'ui028-w16-customers-layout' });
    demoUrl = server.url;
    closeDemo = server.close;
});

test.afterAll(async () => closeDemo?.());

async function gotoDemo(page: import('@playwright/test').Page, route: string) {
    await page.goto(new URL(route, demoUrl).toString());
}

async function expectDialogWithinViewport(page: import('@playwright/test').Page, dialog: import('@playwright/test').Locator, width: number, height: number) {
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
}

test('Customers R07/R08/R54 layouts fit the shell at every responsive boundary', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const routes = [
        { id: 'R07', path: '/s/shop-demo/customers', heading: 'Khách hàng' },
        { id: 'R08', path: '/s/shop-demo/customers/c1', heading: 'Linh (khách mẫu)' },
        { id: 'R54', path: '/s/shop-demo/service-cases', heading: 'Chăm sóc sau bán' },
    ];
    const observations: Array<{ route: string; width: number; clientWidth: number; scrollWidth: number }> = [];

    for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of routes) {
            await gotoDemo(page, route.path);
            await expect(page.getByRole('heading', { name: route.heading, exact: true })).toBeVisible();
            await expect(page.locator('main#main-content')).toHaveCSS('padding-left', '8px');
            const geometry = await page.evaluate(() => ({
                clientWidth: document.documentElement.clientWidth,
                scrollWidth: document.documentElement.scrollWidth,
            }));
            expect(geometry.scrollWidth, `${route.id} document width at ${width}px`).toBeLessThanOrEqual(geometry.clientWidth);
            observations.push({ route: route.id, width, ...geometry });
        }
    }

    expect(observations).toHaveLength(15);
    expect(errors).toEqual([]);
});

test('R08 opens as a profile and keeps the customer context in recent orders', async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoDemo(page, '/s/shop-demo/customers/c1');
    const contact = page.getByRole('heading', { name: 'Thông tin khách hàng', exact: true });
    const addresses = page.getByRole('heading', { name: 'Địa chỉ khách hàng', exact: true });
    const orders = page.getByRole('heading', { name: 'Đơn hàng gần đây', exact: true });
    const edit = page.getByRole('button', { name: 'Chỉnh sửa hồ sơ', exact: true });
    await expect(contact).toBeVisible();
    await expect(page.getByLabel('Tên khách hàng', { exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeHidden();
    const contactPanel = page.locator('[data-ui-density]').filter({ has: contact });
    const ordersPanel = page.locator('[data-ui-density]').filter({ has: orders });
    await expect(contactPanel.getByText('Ẩn theo quyền', { exact: true })).toBeVisible();
    await expect(contactPanel.getByText('Chưa có dữ liệu', { exact: true })).toBeVisible();
    await expect(edit).toBeEnabled();
    const desktop = { contact: (await contactPanel.boundingBox())!, orders: (await ordersPanel.boundingBox())! };
    expect(desktop.orders.y).toBeCloseTo(desktop.contact.y, 0);
    expect(desktop.orders.x).toBeGreaterThan(desktop.contact.x);
    const recentRow = page.getByRole('list', { name: 'Đơn hàng gần đây' }).getByRole('listitem').filter({ hasText: 'DH-1001' });
    await expect(recentRow.getByText('DH-1001', { exact: true })).toHaveCount(1);
    await expect(recentRow.getByText('Bản nháp', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Địa chỉ trong hồ sơ khách' })).toBeVisible();
    await info.attach('r08-desktop', { body: await page.screenshot(), contentType: 'image/png' });
    for (const width of [1440, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const regions = await page.locator('[aria-label="Đơn hàng gần đây"], [aria-label="Địa chỉ trong hồ sơ khách"]').evaluateAll(elements =>
            elements.map(element => ({ width: element.clientWidth, scrollWidth: element.scrollWidth })));
        expect(regions).toHaveLength(2);
        for (const region of regions) expect(region.scrollWidth).toBeLessThanOrEqual(region.width);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    expect((await orders.boundingBox())!.y).toBeGreaterThan((await addresses.boundingBox())!.y);
    expect((await edit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await info.attach('r08-mobile', { body: await page.screenshot(), contentType: 'image/png' });
    await edit.press('Enter');
    const editor = page.getByRole('dialog', { name: 'Chỉnh sửa hồ sơ', exact: true });
    await expectDialogWithinViewport(page, editor, 390, 844);
    await info.attach('r08-editor', { body: await page.screenshot(), contentType: 'image/png' });
    await editor.getByLabel('Tên khách hàng', { exact: true }).fill('Thay đổi chưa lưu');
    await editor.getByRole('button', { name: 'Hủy', exact: true }).click();
    await page.getByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?' }).getByRole('button', { name: 'Bỏ thay đổi' }).click();
    await expect(editor).toBeHidden();
    await expect(edit).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Linh (khách mẫu)', exact: true })).toBeVisible();

    const allOrders = page.getByRole('link', { name: 'Xem đơn của khách này', exact: true });
    await expect(allOrders).toHaveAttribute('href', '/s/shop-demo/orders?customerId=c1');
    const scoped = page.waitForRequest(request => {
        const url = new URL(request.url());
        return url.pathname === '/api/v2/shops/shop-demo/orders' && url.searchParams.get('customerId') === 'c1' && url.searchParams.get('limit') === '20';
    });
    await allOrders.click();
    await scoped;
    await expect(page).toHaveURL(/\/orders\?customerId=c1$/);
    await expect(page.getByText('Đang lọc theo khách hàng.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Bỏ lọc khách', exact: true }).click();
    await expect(page).toHaveURL(/\/orders$/);
});

test('Customer create and service-case dialogs stay in the viewport without submitting', async ({ page }) => {
    const errors: string[] = [];
    const writes: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
        const url = new URL(request.url());
        if (url.pathname.startsWith('/api/v2/') && request.method() !== 'GET') writes.push(`${request.method()} ${url.pathname}`);
    });

    for (const { width, height } of [{ width: 390, height: 844 }, { width: 705, height: 811 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize({ width, height });

        await gotoDemo(page, '/s/shop-demo/customers');
        await page.getByRole('button', { name: 'Thêm khách hàng', exact: true }).click();
        let dialog = page.getByRole('dialog', { name: 'Thêm khách hàng' });
        await expect(dialog.getByLabel('Tên khách hàng')).toBeVisible();
        await expectDialogWithinViewport(page, dialog, width, height);
        await page.keyboard.press('Escape');

        await gotoDemo(page, '/s/shop-demo/service-cases');
        await page.getByRole('button', { name: 'Tạo yêu cầu', exact: true }).click();
        dialog = page.getByRole('dialog', { name: 'Yêu cầu mới' });
        await expect(dialog.getByLabel('Khách hàng')).toBeVisible();
        await expect(dialog.getByRole('status').filter({ hasText: 'Đơn hàng liên quan' })).toContainText('Chọn khách hàng để xem đơn của họ.');
        await expect(dialog.getByRole('combobox', { name: 'Đơn hàng liên quan (không bắt buộc)' })).toHaveCount(0);
        await dialog.getByRole('combobox', { name: 'Khách hàng', exact: true }).click();
        await page.getByRole('option', { name: 'Linh (khách mẫu)', exact: true }).click();
        await expect(dialog.getByRole('combobox', { name: 'Đơn hàng liên quan (không bắt buộc)' })).toBeVisible();
        await expect(dialog.getByLabel('Nội dung')).toBeVisible();
        await expect(dialog.locator('.MuiInputBase-multiline')).toHaveCSS('min-height', '64px');
        await expect(dialog).toHaveCSS('width', `${width === 390 ? 358 : 560}px`);
        await expectDialogWithinViewport(page, dialog, width, height);
        const selects = await dialog.getByRole('combobox').evaluateAll(controls => controls.map(control => {
            const rect = control.closest('.MuiInputBase-root')!.getBoundingClientRect();
            return { top: rect.top, height: rect.height };
        }));
        expect(selects.map(control => control.height)).toEqual([44, 44, 44]);
        expect(selects[1]!.top === selects[2]!.top).toBe(width !== 390);
        await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
        await page.getByRole('dialog', { name: 'Rời biểu mẫu chưa lưu?' }).getByRole('button', { name: 'Bỏ thay đổi' }).click();
        await expect(dialog).toBeHidden();

        await page.getByRole('button', { name: 'Chi tiết yêu cầu', exact: true }).first().click();
        dialog = page.getByRole('dialog', { name: 'Chi tiết yêu cầu sau bán' });
        await expect(dialog.getByText('Mã yêu cầu', { exact: true })).toBeVisible();
        await expect(dialog).toHaveCSS('width', `${width === 390 ? 358 : 560}px`);
        const footer = dialog.locator('.MuiDialogActions-root');
        await expect(footer.getByRole('button', { name: 'Đóng', exact: true })).toBeVisible();
        await expect(footer.getByRole('button', { name: 'Hủy', exact: true })).toHaveCount(0);
        await expectDialogWithinViewport(page, dialog, width, height);

        if (width === 390) await footer.getByRole('button', { name: 'Xử lý', exact: true }).click();
        else {
            await footer.getByRole('button', { name: 'Đóng', exact: true }).click();
            await expect(dialog).toBeHidden();
            await page.getByRole('button', { name: 'Xử lý', exact: true }).first().click();
        }

        dialog = page.getByRole('dialog', { name: 'Cập nhật yêu cầu' });
        await expect(dialog.getByLabel('Trạng thái mới')).toBeVisible();
        await expect(dialog.getByLabel('Kết quả / lý do')).toBeVisible();
        await expect(dialog.locator('.MuiInputBase-multiline')).toHaveCSS('min-height', '64px');
        await expect(dialog).toHaveCSS('width', `${width === 390 ? 358 : 560}px`);
        await expectDialogWithinViewport(page, dialog, width, height);
        await page.keyboard.press('Escape');
    }

    expect(errors).toEqual([]);
    expect(writes).toEqual([]);
});
