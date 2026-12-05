import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';
let url = '', close: (() => Promise<void>) | undefined;
test.beforeAll(async () => { const server = await startDemoServer({ cacheIsolationKey: 'table-reflow-20261112' }); url = server.url; close = server.close; });
test.afterAll(async () => close?.());
for (const [route, label] of [['inventory/movements', 'Lịch sử biến động kho'], ['settings/team', 'Nhân sự và quyền truy cập']] as const) {
    test(`${route} reflows without horizontal scrolling`, async ({ page }, info) => {
        for (const width of [320, 390, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            await page.goto(`${url}/s/shop-demo/${route}`);
            const region = page.getByRole('region', { name: label, exact: true });
            if (width < 768) {
                await expect(region.getByRole('listitem').first()).toBeVisible();
                await expect(region.getByRole('table')).toHaveCount(0);
            } else {
                const table = region.getByRole('table', { name: label, exact: true });
                await expect(table.locator('tbody tr').first()).toBeVisible();
                await expect(table.getByRole('columnheader')).toHaveCount(route === 'inventory/movements' ? 9 : 4);
            }
            await page.screenshot({ path: info.outputPath(`${width}.png`), fullPage: true });
            const geometry = await region.evaluate(node => ({ client: node.clientWidth, scroll: node.scrollWidth }));
            if (width < 600) expect(geometry.scroll, `${route} ${width}`).toBeLessThanOrEqual(geometry.client + 1);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
            if (width < 600) {
                const clipped = await region.getByRole('listitem').evaluateAll(cards => cards.some(cell => {
                    const a = cell.getBoundingClientRect(), r = cell.closest('[data-ui-table-layout="cards"]')!.getBoundingClientRect();
                    return a.left < r.left - 1 || a.right > r.right + 1;
                }));
                expect(clipped).toBe(false);
            }
            if (route === 'inventory/movements') await expect(region.getByText('Áo mẫu A · M · Xanh · DEMO-001').first()).toBeVisible();
            else { await region.getByRole('button', { name: 'Chi tiết nhân sự', exact: true }).first().click(); await expect(page.getByRole('dialog', { name: 'Chi tiết nhân sự' })).toBeVisible(); }
        }
    });
}

for (const width of [320, 390]) {
    test(`trial balance keeps keyboard-focused amounts clear of the pinned column at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`${url}/s/shop-demo/finance/trial-balance?fromDate=2026-09-01&toDate=2026-10-01`);
        const region = page.getByRole('region', { name: 'Cân đối phát sinh các tài khoản', exact: true });
        const row = region.locator('tbody tr').first();
        const controls = row.getByRole('link').or(row.getByRole('button'));
        await expect(controls).toHaveCount(7);
        await expect(row.getByRole('cell').first()).toHaveCSS('position', 'sticky');
        await row.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
        await region.focus();
        const range = await region.evaluate(element => element.scrollWidth - element.clientWidth);
        expect(range).toBeGreaterThan(0);
        for (let distance = 0; distance < range; distance += 40) await page.keyboard.press('ArrowRight');
        await expect.poll(() => region.evaluate(element => element.scrollLeft)).toBe(range);

        const actions = await controls.all();
        for (const [key, targets] of [['Tab', actions], ['Shift+Tab', actions.slice(1, -1).reverse()]] as const) {
            for (const target of targets) {
                await page.keyboard.press(key);
                await expect(target).toBeFocused();
                await expect.poll(() => target.evaluate(element => {
                    // Remove vertical shell occlusion without moving the table's horizontal scroll.
                    const before = element.getBoundingClientRect();
                    const header = document.querySelector('header')?.getBoundingClientRect();
                    if ((header && before.top < header.bottom) || before.bottom > innerHeight)
                        window.scrollBy(0, before.top - innerHeight / 3);
                    const box = element.getBoundingClientRect();
                    const container = element.closest('[data-ui-table-layout]')!.getBoundingClientRect();
                    const pinned = element.closest('tr')!.cells[0];
                    const inPinnedCell = pinned.contains(element);
                    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
                    return {
                        focusVisible: element.matches(':focus-visible'),
                        targetFits: box.width >= 44 && box.height >= 44,
                        leftClear: box.left >= (inPinnedCell ? container.left : pinned.getBoundingClientRect().right) - 1,
                        rightClear: box.right <= container.right + 1,
                        centerHits: element.contains(hit),
                    };
                }), { message: `${key} at ${width}px should reveal ${await target.getAttribute('aria-label') ?? 'the account link'}` })
                    .toEqual({ focusVisible: true, targetFits: true, leftClear: true, rightClear: true, centerHits: true });
            }
        }
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Đầu kỳ Nợ', exact: true });
        await expect(dialog.getByText('0 VND', { exact: true })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(actions[1]).toBeFocused();
    });
}

