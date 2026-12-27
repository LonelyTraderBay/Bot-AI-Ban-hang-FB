import { expect, test } from '@playwright/test';
import { expectDialogFits, expectDocumentFits } from './design/viewport';
import { startDemoServer } from './session/demo-server.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeEach(async () => {
    const server = await startDemoServer();
    demoUrl = server.url;
    closeDemo = server.close;
});

test.afterEach(async () => closeDemo?.());

const routes = [
    { path: '/s/shop-demo/operations', heading: 'Công việc hôm nay' },
    { path: '/s/shop-demo/approvals', heading: 'Cần phê duyệt' },
    { path: '/s/shop-demo/operations/digests', heading: 'Bản tin & sức khỏe' },
];

async function openRoute(page: import('@playwright/test').Page, route: string, heading: string) {
    await page.goto(new URL(route, demoUrl).toString(), { waitUntil: 'domcontentloaded' });
    await page.getByRole('progressbar', { name: 'Đang tải màn hình', exact: true }).waitFor({ state: 'hidden', timeout: 30000 });
    await expect(page.locator('main h1')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('main .MuiCircularProgress-root,main .MuiLinearProgress-root')).toHaveCount(0, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible({ timeout: 30000 });
}

for (const route of routes) {
    test(`${route.path} fits the supported page-width boundaries`, async ({ page }) => {
        await openRoute(page, route.path, route.heading);
        for (const width of [320, 390, 768, 1280, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await expectDocumentFits(page, width);
        }
    });
}

test('R52 role-control confirmation stays inside mobile and desktop viewports', async ({ page }) => {
    for (const { width, height } of [
        { width: 320, height: 844 },
        { width: 390, height: 844 },
        { width: 1280, height: 900 },
    ]) {
        await page.setViewportSize({ width, height });
        await openRoute(page, '/s/shop-demo/operations/digests', 'Bản tin & sức khỏe');
        await page.getByRole('button', { name: 'Kiểm tra điều kiện tiếp tục', exact: true }).first().click();
        await expect(page.getByRole('dialog', { name: 'Kiểm tra điều kiện tiếp tục' })).toBeVisible();
        await expectDialogFits(page, width, height);
    }
});
