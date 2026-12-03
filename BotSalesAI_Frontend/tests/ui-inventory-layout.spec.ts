import { expect, test } from '@playwright/test';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer({ cacheIsolationKey: 'ui028-w12-inventory-layout' });
    demoUrl = server.url;
    closeDemo = server.close;
});

test.afterAll(async () => closeDemo?.());

async function expectVisibleTableFocus(page: Page, region: Locator, info: TestInfo, name: string) {
    const path = info.outputPath(`${name}.png`);
    const screenshot = await page.screenshot({ scale: 'css', path });
    await info.attach(name, { path, contentType: 'image/png' });
    const edges = await region.evaluate(async (element, png) => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d', { willReadFrequently: true })!;
        const frame = getComputedStyle(element.parentElement!, '::after');
        context.fillStyle = frame.content === 'none' ? getComputedStyle(element).outlineColor : frame.outlineColor;
        context.fillRect(0, 0, 1, 1);
        const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
        context.drawImage(image, 0, 0);
        const bounds = element.getBoundingClientRect();
        const middle = Math.floor(bounds.top + bounds.height / 2);
        const hasOutline = (edge: number) => {
            const pixels = context.getImageData(edge, middle, 8, 1).data;
            return pixels.some((value, index) => index % 4 === 0 && value === red && pixels[index + 1] === green && pixels[index + 2] === blue);
        };
        return { left: hasOutline(Math.ceil(bounds.left)), right: hasOutline(Math.floor(bounds.right) - 8) };
    }, screenshot.toString('base64'));
    expect(edges).toEqual({ left: true, right: true });
}

test('R15 keeps a one-character SKU detail button at least 44 by 44 CSS pixels', async ({ page }) => {
    await page.addInitScript(() => {
        const fetchResponse = window.fetch.bind(window);
        window.fetch = async (input, init) => {
            const response = await fetchResponse(input, init);
            const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
            if (!response.ok || url.pathname !== '/api/v2/shops/shop-demo/inventory') return response;
            const listing = await response.json();
            if (listing.data.length) listing.data[0].sku = 'X';
            return Response.json(listing);
        };
    });
    await page.goto(new URL('/s/shop-demo/inventory', demoUrl).toString());
    const sku = page.getByRole('button', { name: 'Xem chi tiết SKU X', exact: true });
    for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(sku).toBeVisible();
        const target = (await sku.boundingBox())!;
        expect(Math.min(target.width, target.height), `${width}px viewport`).toBeGreaterThanOrEqual(44);
    }
    await sku.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Chi tiết tồn kho', exact: true })).toBeVisible();
});

test('Inventory R15/R16 preserve shared gutter and contain table overflow at 320-1440px', async ({ page }, info) => {
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const routes = [
        { id: 'R15', path: '/s/shop-demo/inventory', api: '/api/v2/shops/shop-demo/inventory', heading: 'Tồn kho', region: 'Tồn kho theo vị trí' },
        { id: 'R16', path: '/s/shop-demo/inventory/movements', api: '/api/v2/shops/shop-demo/inventory/movements', heading: 'Lịch sử kho', region: 'Lịch sử biến động kho' },
    ];
    const observations = [];

    for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of routes) {
            const listResponse = page.waitForResponse(response => response.request().method() === 'GET'
                && new URL(response.url()).pathname === route.api);
            await page.goto(new URL(route.path, demoUrl).toString());
            expect((await listResponse).status()).toBe(200);
            await page.getByRole('progressbar', { name: 'Đang tải màn hình', exact: true }).waitFor({ state: 'hidden' });
            await expect(page.getByRole('heading', { name: route.heading, exact: true })).toBeVisible();
            const tableRegion = page.getByRole('region', { name: route.region });
            await expect(tableRegion).toHaveAttribute('data-ui-table-layout', route.id === 'R16' && width < 768 ? 'cards' : 'table');
            await expect(page.locator('main#main-content')).toHaveCSS('padding-left', '8px');
            const geometry = await page.evaluate(() => ({
                clientWidth: document.documentElement.clientWidth,
                scrollWidth: document.documentElement.scrollWidth,
            }));
            expect(geometry.scrollWidth, `${route.id} page width at ${width}px`).toBeLessThanOrEqual(geometry.clientWidth);
            const tableGeometry = await tableRegion.evaluate(element => ({
                clientWidth: element.clientWidth,
                scrollWidth: element.scrollWidth,
            }));
            expect(tableGeometry.clientWidth, `${route.id} table region width at ${width}px`).toBeLessThanOrEqual(width);
            if (width < 768 && route.id === 'R16') expect(tableGeometry.scrollWidth, `${route.id} cards fit at ${width}px`).toBeLessThanOrEqual(tableGeometry.clientWidth + 1);
            if (route.id === 'R15') {
                await page.keyboard.press('Tab');
                await tableRegion.focus();
                await expect(tableRegion).toBeFocused();
                const focus = await tableRegion.evaluate(element => {
                    const panel = element.closest('[data-ui-density]')!;
                    const bounds = element.getBoundingClientRect();
                    const clip = panel.getBoundingClientRect();
                    const panelStyle = getComputedStyle(panel);
                    const frame = getComputedStyle(element.parentElement!, '::after');
                    const style = frame.content === 'none' ? getComputedStyle(element) : frame;
                    const ringWidth = parseFloat(style.outlineWidth);
                    const outset = Math.max(0, ringWidth + parseFloat(style.outlineOffset));
                    return {
                        visible: element.matches(':focus-visible'),
                        ringWidth,
                        leftClearance: bounds.left - outset - clip.left - parseFloat(panelStyle.borderLeftWidth),
                        rightClearance: clip.right - parseFloat(panelStyle.borderRightWidth) - bounds.right - outset,
                    };
                });
                expect(focus.visible).toBe(true);
                expect(focus.ringWidth).toBe(2);
                expect(Math.min(focus.leftClearance, focus.rightClearance), `${width}px focus ring clearance`).toBeGreaterThanOrEqual(0);
                if (width < 768) {
                    expect(tableGeometry.scrollWidth).toBeGreaterThan(tableGeometry.clientWidth);
                    if (width === 390) await expectVisibleTableFocus(page, tableRegion, info, 'r15-focus-start');
                    const before = await tableRegion.evaluate(element => element.scrollLeft);
                    await page.keyboard.press('ArrowRight');
                    await expect.poll(() => tableRegion.evaluate(element => element.scrollLeft)).toBeGreaterThan(before);
                    if (width === 390) await expectVisibleTableFocus(page, tableRegion, info, 'r15-focus-scrolled');
                }
            }
            observations.push({ route: route.id, width, ...geometry, tableRegion: tableGeometry });
        }
    }

    expect(observations).toHaveLength(10);
    expect(pageErrors).toEqual([]);
});

test('Inventory filters reset cursor and preserve other URL state; adjustment validation sends no command', async ({ page }) => {
    const pageErrors: string[] = [];
    const writes: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('request', request => {
        if (request.method() !== 'POST') return;
        const url = new URL(request.url());
        if (url.pathname.includes('/shops/shop-demo/')) writes.push(url.pathname);
    });

    await page.setViewportSize({ width: 390, height: 844 });
    const staleInventoryCursor = 'w12-stale-cursor-probe';
    const inventoryCursorRequest = page.waitForRequest(request => request.method() === 'GET' && new URL(request.url()).searchParams.get('cursor') === staleInventoryCursor);
    await page.goto(new URL(`/s/shop-demo/inventory?cursor=${staleInventoryCursor}&preserve=keep`, demoUrl).toString());
    const stockFilters = page.getByRole('dialog', { name: 'Bộ lọc tồn kho' });
    await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
    await inventoryCursorRequest;

    await stockFilters.getByRole('combobox', { name: 'Kho', exact: true }).click();
    await page.getByRole('option', { name: 'MAIN · Kho chính · dữ liệu tổng hợp', exact: true }).click();
    const filteredRequest = page.waitForRequest(request => request.method() === 'GET' && new URL(request.url()).searchParams.get('warehouseId') === 'warehouse-01');
    await stockFilters.getByRole('button', { name: 'Áp dụng bộ lọc', exact: true }).click();
    const request = await filteredRequest;
    const appliedQuery = new URL(request.url()).searchParams;
    expect(appliedQuery.get('warehouseId')).toBe('warehouse-01');
    expect(appliedQuery.has('cursor')).toBe(false);
    await expect(page).toHaveURL(/preserve=keep/);
    await expect(page).not.toHaveURL(/cursor=/);
    await page.getByRole('button', { name: 'Bộ lọc (1)', exact: true }).click();
    await stockFilters.getByRole('button', { name: 'Đặt lại bộ lọc', exact: true }).click();
    await expect(page).toHaveURL(/preserve=keep/);
    await expect(page).not.toHaveURL(/warehouseId=/);
    await expect(page).not.toHaveURL(/cursor=/);

    const staleMovementCursor = 'w12-stale-cursor-probe';
    const movementCursorRequest = page.waitForRequest(request => request.method() === 'GET' && new URL(request.url()).searchParams.get('cursor') === staleMovementCursor);
    await page.goto(new URL(`/s/shop-demo/inventory/movements?cursor=${staleMovementCursor}&preserve=keep`, demoUrl).toString());
    await page.getByRole('textbox', { name: 'Mã biến thể' }).waitFor({ state: 'visible' });
    await movementCursorRequest;
    await page.getByRole('combobox', { name: 'Kho', exact: true }).click();
    await page.getByRole('option', { name: 'MAIN · Kho chính · dữ liệu tổng hợp', exact: true }).click();
    await page.getByRole('textbox', { name: 'Mã biến thể' }).fill('v-p1');
    const movementFilterRequest = page.waitForRequest(request => {
        const query = new URL(request.url()).searchParams;
        return request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/inventory/movements') && query.get('warehouseId') === 'warehouse-01' && query.get('variantId') === 'v-p1';
    });
    await page.getByRole('button', { name: 'Áp dụng bộ lọc', exact: true }).click();
    const movementRequest = await movementFilterRequest;
    const movementQuery = new URL(movementRequest.url()).searchParams;
    expect(movementQuery.get('warehouseId')).toBe('warehouse-01');
    expect(movementQuery.get('variantId')).toBe('v-p1');
    expect(movementQuery.has('kind')).toBe(false);
    expect(movementQuery.has('cursor')).toBe(false);
    await expect(page).toHaveURL(/preserve=keep/);
    await expect(page).toHaveURL(/warehouseId=warehouse-01/);
    await expect(page).toHaveURL(/variantId=v-p1/);
    await expect(page).not.toHaveURL(/cursor=/);

    for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(new URL('/s/shop-demo/inventory', demoUrl).toString());
        await page.getByRole('button', { name: /^Xem chi tiết SKU / }).first().click();
        await page.getByRole('dialog', { name: 'Chi tiết tồn kho' }).getByRole('button', { name: 'Điều chỉnh', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        const box = await dialog.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
        await dialog.getByRole('textbox', { name: 'Thay đổi số lượng' }).fill('0');
        await dialog.getByRole('textbox', { name: 'Lý do điều chỉnh' }).fill('Kiểm tra layout kho');
        await dialog.getByRole('button', { name: 'Xác nhận điều chỉnh', exact: true }).click();
        await expect(dialog.getByText(/Số điều chỉnh phải khác 0/)).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }

    expect(writes).toEqual([]);
    expect(pageErrors).toEqual([]);
});
