import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

type FilterCase = {
    id: string;
    path: string;
    fields: string[];
    disclose?: true;
    dialog?: string;
    narrowDialog?: string;
    twoColumns?: true;
    values?: Record<string, string>;
};

const cases: FilterCase[] = [
    { id: 'R09', path: 'products', fields: ['Trạng thái', 'Danh mục'], disclose: true },
    { id: 'R15', path: 'inventory', fields: ['Kho'], dialog: 'Bộ lọc tồn kho' },
    { id: 'R16', path: 'inventory/movements', fields: ['Kho'] },
    { id: 'R17', path: 'orders', fields: ['Trạng thái đơn', 'Giao hàng', 'Thanh toán', 'Thứ tự'], dialog: 'Bộ lọc đơn hàng' },
    { id: 'R41', path: 'fulfillment', fields: ['Giai đoạn chuẩn bị', 'Người nhận việc'], twoColumns: true },
    { id: 'R58', path: 'finance/ledger', fields: ['Tài khoản sổ cái'], narrowDialog: 'Kỳ và tài khoản' },
    { id: 'R63 Công việc', path: 'operations/exceptions', fields: ['Loại công việc', 'Trạng thái', 'Người phụ trách', 'Hạn xử lý'], disclose: true },
    { id: 'R63 Tác vụ', path: 'operations/exceptions?view=jobs', fields: ['Loại tác vụ', 'Trạng thái'], values: { 'Trạng thái': 'Thất bại' }, disclose: true },
    { id: 'R63 Thao tác', path: 'operations/exceptions?view=commands', fields: ['Loại thao tác', 'Trạng thái'], values: { 'Trạng thái': 'Chưa rõ kết quả' }, disclose: true },
    { id: 'R65', path: 'finance/payment-reviews', fields: ['Loại khoản tiền', 'Tình trạng xử lý'], values: { 'Tình trạng xử lý': 'Cần xử lý' }, twoColumns: true },
];

let server: Awaited<ReturnType<typeof startDemoServer>>;
test.beforeAll(async () => { server = await startDemoServer(); });
test.afterAll(async () => server?.close());

for (const [route, suffix] of [['R05', ''], ['R06', '/cv1']] as const) {
    test(`${route} discloses unavailable filter metadata and can retry it`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.addInitScript(() => {
            const fetcher = window.fetch;
            let recovered = false;
            document.addEventListener('click', event => {
                if (event.target instanceof Element && event.target.closest('button')?.textContent?.trim() === 'Thử lại bộ lọc')
                    recovered = true;
            }, true);
            window.fetch = (input, init) => {
                const url = new URL(input instanceof Request ? input.url : String(input), location.href);
                if (url.origin === location.origin && url.pathname.endsWith('/conversations/metadata') && !recovered) {
                    return Promise.resolve(Response.json({ error: { code: 'UNAVAILABLE', message: 'Không tải được dữ liệu thử.' } }, { status: 503 }));
                }
                return fetcher(input, init);
            };
        });
        await page.goto(`${server.url}/s/shop-demo/inbox${suffix}`);
        if (suffix) await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
        const filters = page.getByRole('group', { name: 'Bộ lọc hội thoại' });
        const failure = filters.getByRole('alert').filter({ hasText: 'Không tải được bộ lọc Kênh và Nhân viên.' });
        await expect(failure).toBeVisible();
        await expect(filters.getByRole('combobox', { name: 'Trạng thái', exact: true })).toBeVisible();
        await expect(filters.getByRole('combobox', { name: 'Kênh', exact: true })).toHaveCount(0);
        await failure.getByRole('button', { name: 'Thử lại bộ lọc', exact: true }).click();
        await expect(failure).toHaveCount(0);
        await expect(filters.getByRole('combobox', { name: 'Kênh', exact: true })).toBeVisible();
        await expect(filters.getByRole('combobox', { name: 'Nhân viên', exact: true })).toBeVisible();
    });
}

test('R17 returns focus to the disclosure when a pinned menu disappears on resize', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${server.url}/s/shop-demo/orders`);
    const pinned = page.getByRole('combobox', { name: 'Trạng thái đơn', exact: true });
    await pinned.press('Enter');
    const menu = page.getByRole('listbox', { name: 'Trạng thái đơn', exact: true });
    await expect(menu.getByRole('option', { selected: true })).toBeFocused();
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Bộ lọc', exact: true })).toBeFocused();
});

test('R65 explains empty results in the selected stage', async ({ page }) => {
    const keyword = 'r65-empty-no-matching-payment';
    const states = [
        { urlStage: '', requestStage: 'open', label: 'Tình trạng xử lý · Cần xử lý', empty: 'Không có khoản cần xử lý theo bộ lọc hiện tại.' },
        { urlStage: 'settled', requestStage: 'settled', label: 'Tình trạng xử lý · Đã xử lý', empty: 'Không có khoản đã xử lý theo bộ lọc hiện tại.' },
        { urlStage: 'all', requestStage: null, label: 'Tình trạng xử lý', empty: 'Không có khoản tiền theo bộ lọc hiện tại.' },
    ];
    for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        for (const { urlStage, requestStage, label, empty } of states) {
            const params = new URLSearchParams({ q: keyword });
            if (urlStage) params.set('stage', urlStage);
            const result = page.waitForResponse(response => {
                const url = new URL(response.url());
                return url.pathname === '/api/v2/shops/shop-demo/payment-reviews' && url.searchParams.get('q') === keyword
                    && url.searchParams.get('stage') === requestStage;
            });
            await page.goto(`${server.url}/s/shop-demo/finance/payment-reviews?${params}`);
            const response = await result;
            expect(response.status()).toBe(200);
            expect((await response.json()).data).toEqual([]);
            await expect(page.getByRole('combobox', { name: 'Tình trạng xử lý', exact: true })).toHaveText(label);
            await expect(page.getByText(empty, { exact: true })).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
    }
});

for (const { id, path, fields, disclose, dialog, narrowDialog, twoColumns, values } of cases) {
    test(`${id} uses inline filter labels and 44px targets`, async ({ page }, info) => {
        const measurements = [];
        for (const width of [320, 390, 1440]) {
            await page.setViewportSize({ width, height: 844 });
            await page.goto(server.url + '/s/shop-demo/' + path);
            const main = page.getByRole('main');
            await expect(main.getByRole('heading').first()).toBeVisible();
            const title = dialog ?? (width < 768 ? narrowDialog : undefined);
            if (dialog || (disclose && (id !== 'R09' || width < 768))) {
                await main.getByRole('button', { name: /^Bộ lọc(?: \(\d+\))?$/ }).click();
            } else if (title) {
                await main.getByRole('button', { name: title, exact: true }).click();
            }
            const scope = title ? page.getByRole('dialog', { name: title, exact: true }) : main;
            const boxes = [];
            for (const label of fields) {
                const field = scope.getByRole('combobox', { name: label, exact: true });
                const value = values?.[label];
                await expect(field).toHaveText(value ? `${label} · ${value}` : label);
                const geometry = () => field.evaluate(node => {
                    const { x, y, width, height } = node.getBoundingClientRect();
                    return { x, y, width, height };
                });
                // A popup may still be animating when its controls first become visible.
                await expect.poll(async () => {
                    const { height, width } = await geometry();
                    return Math.min(height, width);
                }).toBeGreaterThanOrEqual(44);
                boxes.push(await geometry());
                expect(await field.evaluate(node => node.closest('.MuiFormControl-root')?.querySelector('label')?.textContent ?? '')).toBe('');

                await field.press('Enter');
                const menu = page.getByRole('listbox', { name: label, exact: true });
                await expect(menu.getByRole('option', { name: 'Tất cả', exact: true, selected: !value })).toBeVisible();
                await expect.poll(() => menu.getByRole('option').evaluateAll(options => options.length ? Math.min(...options.map(option => {
                    const { width: optionWidth, height } = option.getBoundingClientRect();
                    return Math.min(optionWidth, height);
                })) : 0)).toBeGreaterThanOrEqual(44);
                await page.keyboard.press('Escape');
                await expect(menu).toBeHidden();
                await expect(field).toBeFocused();
            }
            if (twoColumns) {
                expect(boxes[0].y).toBeCloseTo(boxes[1].y, 0);
                expect(boxes[1].x - (boxes[0].x + boxes[0].width)).toBeCloseTo(12, 0);
            }
            if (id === 'R65' && width === 390) {
                const stage = scope.getByRole('combobox', { name: 'Tình trạng xử lý', exact: true });
                await stage.press('Enter');
                const request = page.waitForResponse(response => {
                    const url = new URL(response.url());
                    return url.pathname.endsWith('/payment-reviews') && !url.searchParams.has('stage');
                });
                await page.getByRole('option', { name: 'Tất cả', exact: true }).press('Enter');
                expect((await request).status()).toBe(200);
                await expect(page).toHaveURL(url => url.searchParams.get('stage') === 'all');
                await expect(stage).toHaveText('Tình trạng xử lý');
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            measurements.push({ width, fields, boxes });
        }
        await info.attach('compact-filter-geometry', { body: JSON.stringify(measurements), contentType: 'application/json' });
    });
}
