import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';
import { ownedLabelGeometry } from './design/owned-label-geometry.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer({ cacheIsolationKey: 'ui028-w15-finance-layout' });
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

test('R20/R22 report dates keep their own height with a wrapped label', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const route of ['finance', 'finance/profit-loss']) {
        await gotoDemo(page, '/s/shop-demo/' + route);
        const ending = page.locator('main .MuiInputLabel-root').filter({ hasText: 'Đến trước ngày' });
        await expect(ending).toBeVisible();
        await ending.evaluate(label => {
            label.style.fontSize = '200%';
            label.style.maxWidth = '4em';
            const range = label.closest('[data-ui-composition="form-fields"]')!;
            range.querySelector<HTMLElement>('.MuiAlert-root')!.style.minHeight = '20rem';
        });
        const labels = (await page.evaluate(ownedLabelGeometry, true))
            .filter(label => label.label === 'Từ ngày' || label.label === 'Đến trước ngày');
        expect(labels).toHaveLength(2);
        for (const label of labels) {
            expect.soft(Math.abs(label.fieldBounds.height - label.naturalHeight), route + ' ' + label.label).toBeLessThanOrEqual(1);
            expect.soft(label.overlaps || label.outsideField, route + ' label and value').toBe(false);
        }
    }
});

test('R59/R60 money disclosures keep a 44px target in their tables', async ({ page }) => {
    for (const route of ['trial-balance', 'balance-sheet']) {
        await gotoDemo(page, '/s/shop-demo/finance/' + route);
        const controls = page.getByRole('table').getByRole('button', { name: /Xem đầy đủ$/ });
        await expect(controls.first()).toBeVisible();
        for (const width of [320, 768, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const targetSizes = await controls.evaluateAll(buttons => buttons.map(button => {
                const rect = button.getBoundingClientRect();
                return Math.min(rect.width, rect.height);
            }));
            const smallestTarget = Math.round(Math.min(...targetSizes) * 1000) / 1000;
            expect.soft(smallestTarget, route + ' at ' + width).toBeGreaterThanOrEqual(44);
        }
        await controls.first().click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).first().click();
    }
});

test('Finance R20/R21/R22/R48/R49/R50 route layouts retain shell gutter without horizontal overflow from 320–1440px', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const routes = [
        { id: 'R20', path: '/s/shop-demo/finance', heading: 'Thu chi' },
        { id: 'R21', path: '/s/shop-demo/finance/entries', heading: 'Sổ thu chi' },
        { id: 'R22', path: '/s/shop-demo/finance/profit-loss', heading: 'Lợi nhuận' },
        { id: 'R48', path: '/s/shop-demo/finance/journals', heading: 'Chứng từ & sổ kép' },
        { id: 'R49', path: '/s/shop-demo/finance/reconciliation', heading: 'Đối soát' },
        { id: 'R50', path: '/s/shop-demo/finance/debts-periods', heading: 'Công nợ & khóa kỳ' },
    ];
    const observations: Array<{ route: string; width: number; clientWidth: number; scrollWidth: number }> = [];

    for (const width of [320, 390, 768, 1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const route of routes) {
            await gotoDemo(page, route.path);
            await expect(page.getByRole('heading', { name: route.heading, exact: true })).toBeVisible({ timeout: 30_000 });
            await expect(page.locator('main#main-content')).toHaveCSS('padding-left', '8px');
            const geometry = await page.evaluate(() => ({
                clientWidth: document.documentElement.clientWidth,
                scrollWidth: document.documentElement.scrollWidth,
            }));
            expect(geometry.scrollWidth, `${route.id} document width at ${width}px`).toBeLessThanOrEqual(geometry.clientWidth);
            observations.push({ route: route.id, width, ...geometry });
        }
    }

    expect(observations).toHaveLength(30);
    expect(errors).toEqual([]);
});

test('titled Finance Panels keep one 12px header-to-first-content boundary', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const cases = [
        { path: '/s/shop-demo/finance', heading: 'Kỳ báo cáo', hasAction: false, firstContentSelector: '[data-ui-detail-line]', firstContentPaddingTop: 0, detailRowPaddingTop: 8 },
        { path: '/s/shop-demo/finance/profit-loss', heading: 'Chi tiết kết quả kinh doanh', hasAction: true, firstContentSelector: '[data-ui-detail-line]', firstContentPaddingTop: 0, detailRowPaddingTop: 8 },
        // The mock notice is now first; its MUI inset is separate from the Panel header boundary.
        { path: '/s/shop-demo/finance/profit-loss', heading: 'Hỏi đáp có nguồn', hasAction: false, firstContentSelector: '.MuiAlert-root[role="alert"]', firstContentPaddingTop: 6 },
    ];
    const observations: Array<{ path: string; heading: string; width: number; headerContentBottom: number; firstContentTop: number; gap: number; bodyPaddingTop: number; bodyPaddingInlineStart: number; bodyPaddingBottom: number; firstContentPaddingTop: number; detailRowPaddingTop: number | null; detailDividers: number | null; hasAction: boolean }> = [];

    for (const width of [390, 806, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const item of cases) {
            await gotoDemo(page, item.path);
            await expect(page).toHaveURL(new RegExp(`${item.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
            const heading = page.getByRole('heading', { name: item.heading, exact: true });
            await expect(heading).toBeVisible();
            const panel = heading.locator('xpath=ancestor::*[contains(@class,"MuiPaper-root")][1]');
            await expect(panel.locator(`:scope > :last-child > ${item.firstContentSelector}:first-child`)).toBeVisible();
            const geometry = await panel.evaluate(element => {
                const header = [...element.children].find(child => child.querySelector('h2'));
                const body = [...element.children].find(child => child !== header);
                const firstContent = body?.firstElementChild;
                if (!header || !firstContent) return null;
                const headerContentBottom = Math.max(...[...header.children].map(child => child.getBoundingClientRect().bottom));
                const firstContentTop = firstContent.getBoundingClientRect().top;
                const bodyStyle = getComputedStyle(body!);
                const firstContentStyle = getComputedStyle(firstContent);
                const detailRow = firstContent.matches('[data-ui-detail-line]') ? firstContent.firstElementChild : null;
                return {
                    headerContentBottom,
                    firstContentTop,
                    gap: firstContentTop - headerContentBottom,
                    bodyPaddingTop: Number.parseFloat(bodyStyle.paddingTop),
                    bodyPaddingInlineStart: Number.parseFloat(bodyStyle.paddingInlineStart),
                    bodyPaddingBottom: Number.parseFloat(bodyStyle.paddingBottom),
                    firstContentPaddingTop: Number.parseFloat(firstContentStyle.paddingTop),
                    detailRowPaddingTop: detailRow ? Number.parseFloat(getComputedStyle(detailRow).paddingTop) : null,
                    detailDividers: detailRow ? firstContent.querySelectorAll('.MuiDivider-root').length : null,
                    hasAction: header!.children.length > 1,
                };
            });
            expect(geometry, `${item.heading} must expose header and first body content`).not.toBeNull();
            observations.push({ path: item.path, heading: item.heading, width, ...geometry! });
        }
    }

    await test.info().attach('finance-panel-boundaries.json', {
        body: JSON.stringify(observations, null, 2),
        contentType: 'application/json',
    });
    expect(observations).toHaveLength(9);
    expect(pageErrors).toEqual([]);
    const mismatches = observations.filter(item =>
        Math.abs(item.gap - 12) > 0.5 ||
        item.bodyPaddingTop !== 0 ||
        item.firstContentPaddingTop !== cases.find(testCase => testCase.heading === item.heading)?.firstContentPaddingTop ||
        item.detailRowPaddingTop !== (cases.find(testCase => testCase.heading === item.heading)?.detailRowPaddingTop ?? null) ||
        item.detailDividers !== (item.detailRowPaddingTop === null ? null : 1) ||
        item.hasAction !== cases.find(testCase => testCase.heading === item.heading)?.hasAction ||
        item.bodyPaddingInlineStart !== 12 ||
        item.bodyPaddingBottom !== 12,
    );
    expect(mismatches, JSON.stringify(observations)).toEqual([]);
});

test('Finance report, entry, journal, reconciliation and period dialogs remain in the viewport without submitting', async ({ page }) => {
    const errors: string[] = [];
    const writes: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
        const url = new URL(request.url());
        if (url.pathname.startsWith('/api/v2/') && request.method() !== 'GET') writes.push(`${request.method()} ${url.pathname}`);
    });

    for (const { width, height } of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
        await page.setViewportSize({ width, height });

        await gotoDemo(page, '/s/shop-demo/finance/entries');
        await page.getByRole('button', { name: 'Tạo phiếu', exact: true }).click();
        let dialog = page.getByRole('dialog', { name: 'Phiếu thu chi mới' });
        await expect(dialog.getByRole('textbox', { name: /Số tiền/ })).toBeVisible();
        await expectDialogWithinViewport(page, dialog, width, height);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);

        await gotoDemo(page, '/s/shop-demo/finance/entries');
        await page.getByRole('region', { name: 'Chứng từ thu chi', exact: true }).getByRole('button', { name: 'Chi tiết', exact: true }).first().click();
        dialog = page.getByRole('dialog').first();
        await expect(dialog.getByRole('button', { name: 'Đóng', exact: true }).last()).toBeVisible();
        await expectDialogWithinViewport(page, dialog, width, height);
        await dialog.getByRole('button', { name: 'Đóng', exact: true }).last().click();
        await expect(dialog).toHaveCount(0);

        await gotoDemo(page, '/s/shop-demo/finance/profit-loss');
        await page.getByRole('button', { name: 'Tạo giải thích mô phỏng', exact: true }).click();
        await expect(page.getByRole('region', { name: 'Giải thích báo cáo mô phỏng' })).toBeVisible();

        await gotoDemo(page, '/s/shop-demo/finance/journals');
        await page.getByRole('button', { name: 'Tạo bút toán nháp', exact: true }).click();
        dialog = page.getByRole('dialog', { name: 'Bút toán nháp' });
        await expect(dialog.getByRole('textbox', { name: 'Nợ' }).first()).toBeVisible();
        await expectDialogWithinViewport(page, dialog, width, height);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);

        await gotoDemo(page, '/s/shop-demo/finance/reconciliation');
        await page.getByRole('button', { name: 'Nhập bảng đối soát', exact: true }).click();
        dialog = page.getByRole('dialog', { name: 'Nhập bảng đối soát' });
        await expect(dialog.getByRole('textbox', { name: 'Mã đợt nhập duy nhất' })).toBeVisible();
        await expectDialogWithinViewport(page, dialog, width, height);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);

        const casesResponse = page.waitForResponse(response => response.request().method() === 'GET'
            && new URL(response.url()).pathname === '/api/v2/shops/shop-demo/reconciliation-cases');
        await gotoDemo(page, '/s/shop-demo/finance/reconciliation?tab=cases');
        const casesResult = await casesResponse;
        expect(casesResult.status()).toBe(200);
        const casesPayload = await casesResult.json();
        expect(Array.isArray(casesPayload.data)).toBe(true);
        await expect(page.getByRole('heading', { name: 'Đối soát', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Ghép giao dịch', exact: true })).toHaveCount(casesPayload.data.length);
        const match = page.getByRole('button', { name: 'Ghép giao dịch', exact: true }).first();
        if (await match.isVisible().catch(() => false)) {
            await match.click();
            dialog = page.getByRole('dialog', { name: 'Ghép giao dịch với công nợ' });
            await expect(dialog.getByRole('textbox', { name: 'Giao dịch ngoài hệ thống' })).toBeVisible();
            await expectDialogWithinViewport(page, dialog, width, height);
            await page.keyboard.press('Escape');
            await expect(dialog).toHaveCount(0);
        }

        const periodsResponse = page.waitForResponse(response => response.request().method() === 'GET'
            && new URL(response.url()).pathname === '/api/v2/shops/shop-demo/periods');
        await gotoDemo(page, '/s/shop-demo/finance/debts-periods');
        const periodsResult = await periodsResponse;
        expect(periodsResult.status()).toBe(200);
        const periodsPayload = await periodsResult.json();
        expect(Array.isArray(periodsPayload.data)).toBe(true);
        await expect(page.getByRole('heading', { name: 'Công nợ & khóa kỳ', exact: true })).toBeVisible();
        const closedPeriodCount = periodsPayload.data.filter((period: { state: string }) => period.state === 'closed').length;
        await expect(page.getByRole('button', { name: 'Kiểm & khóa kỳ', exact: true })).toHaveCount(periodsPayload.data.length - closedPeriodCount);
        await expect(page.getByRole('button', { name: 'Mở lại có phê duyệt', exact: true })).toHaveCount(closedPeriodCount);
        const closePeriod = page.getByRole('button', { name: 'Kiểm & khóa kỳ', exact: true }).first();
        if (await closePeriod.isVisible().catch(() => false)) {
            await closePeriod.click();
            dialog = page.getByRole('dialog', { name: 'Khóa kỳ kế toán' });
            await expect(dialog.getByRole('button', { name: 'Khóa kỳ kế toán', exact: true })).toBeVisible();
            await expectDialogWithinViewport(page, dialog, width, height);
            await page.keyboard.press('Escape');
            await expect(dialog).toHaveCount(0);
        }
        const reopenPeriod = page.getByRole('button', { name: 'Mở lại có phê duyệt', exact: true }).first();
        if (await reopenPeriod.isVisible().catch(() => false)) {
            await reopenPeriod.click();
            dialog = page.getByRole('dialog', { name: 'Mở lại kỳ đã khóa' });
            await expect(dialog.getByRole('textbox', { name: 'Mã phê duyệt đúng kỳ' })).toBeVisible();
            await expectDialogWithinViewport(page, dialog, width, height);
            await page.keyboard.press('Escape');
            await expect(dialog).toHaveCount(0);
        }
    }

    expect(writes).toEqual([]);
    expect(errors).toEqual([]);
});
