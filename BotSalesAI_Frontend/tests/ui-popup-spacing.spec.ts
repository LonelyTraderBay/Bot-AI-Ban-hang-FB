import { expect, test, type Locator, type Page } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';
import { setDemoControl } from './session/demo-controls';

let url: string;
let close: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer({ cacheIsolationKey: 'popup-spacing' });
    url = server.url;
    close = server.close;
});
test.afterAll(async () => { await close?.(); });

async function openDialog(page: Page, opener: string, title: string) {
    const trigger = page.getByRole('button', { name: opener, exact: true });
    await expect(trigger).toBeEnabled();
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    await expect(dialog).toBeVisible();
    return dialog;
}

function expectTouchTargets(targets: Locator) {
    return expect.poll(() => targets.evaluateAll(nodes => nodes.length ? Math.round(Math.min(...nodes.map(node => {
        const { width, height } = node.getBoundingClientRect();
        return Math.min(width, height);
    })) * 1000) / 1000 : 0)).toBeGreaterThanOrEqual(44);
}

async function expectCompactTargets(dialog: Locator) {
    const forms = dialog.locator('[data-ui-composition="form-fields"]');
    expect(await forms.count()).toBeGreaterThan(0);
    await expect.poll(() => forms.evaluateAll(nodes => [...new Set(nodes.map(node => getComputedStyle(node).rowGap))])).toEqual(['12px']);
    const targets = dialog.locator('button:visible, [role="combobox"]:visible, .MuiInputBase-root:visible, .MuiCheckbox-root:visible');
    expect(await targets.count()).toBeGreaterThan(2);
    await expectTouchTargets(targets);
    expect(await dialog.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
}

test('R07 dialog inherits compact form spacing at mobile and desktop widths', async ({ page }) => {
    await page.goto(`${url}/s/shop-demo/customers`);
    const dialog = await openDialog(page, 'Thêm khách hàng', 'Thêm khách hàng');
    for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await expectCompactTargets(dialog);
    }
});

test('R30 provider catalog can recover inside the dialog', async ({ page }) => {
    await page.addInitScript(() => {
        const fetcher = window.fetch;
        window.fetch = (input, init) => {
            const target = new URL(input instanceof Request ? input.url : String(input), location.href);
            if (target.origin === location.origin && target.pathname.endsWith('/integrations/ai/catalog')
                && !sessionStorage.getItem('allow-provider-catalog')) {
                return Promise.resolve(Response.json({ error: { code: 'UNAVAILABLE', message: 'Không tải được dữ liệu thử.' } }, { status: 503 }));
            }
            return fetcher(input, init);
        };
    });
    await page.goto(`${url}/s/shop-demo/integrations/ai`);
    const dialog = await openDialog(page, 'Thêm kết nối AI', 'Kết nối AI mới');
    await expect(dialog.getByText(/Không tải được danh sách/)).toBeVisible();
    const retry = dialog.getByRole('button', { name: 'Thử lại danh mục provider', exact: true });
    await expect(retry).toBeVisible();
    await page.evaluate(() => sessionStorage.setItem('allow-provider-catalog', '1'));
    await retry.click();
    await expect(dialog.getByRole('combobox', { name: 'Provider đã có adapter' })).toBeVisible();
});

test('R26 identifies a saved connection outside the first lookup page', async ({ page }) => {
    await page.addInitScript(() => {
        const fetcher = window.fetch;
        window.fetch = async (input, init) => {
            const target = new URL(input instanceof Request ? input.url : String(input), location.href);
            const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
            if (method !== 'GET' || target.origin !== location.origin || !target.pathname.endsWith('/integrations/ai'))
                return fetcher(input, init);
            const cursor = target.searchParams.get('cursor');
            target.searchParams.delete('cursor');
            const response = await fetcher(target.href, init);
            if (!response.ok) return response;
            const body = await response.json();
            if (cursor) return Response.json({ ...body, page: { ...body.page, hasMore: false, nextCursor: null } });
            const [connection] = body.data;
            return Response.json({ ...body, data: [{ ...connection, id: 'r26-other-connection', name: 'Kết nối khác' }],
                page: { ...body.page, hasMore: true, nextCursor: 'r26-next-page' } });
        };
    });
    await page.goto(`${url}/s/shop-demo/bot`);
    const dialog = await openDialog(page, 'Sửa bản nháp', 'Cấu hình bản nháp');
    const select = dialog.getByRole('combobox', { name: /^Kết nối AI/ });
    await expect(select).toContainText(/Đang giữ/);
    const loadMore = dialog.getByRole('button', { name: 'Tải thêm kết nối AI', exact: true });
    await expect(loadMore).toBeVisible();
    await loadMore.click();
    await expect(select).toHaveText(/mô phỏng ·/);
    await expect(loadMore).toHaveCount(0);
});

for (const action of ['Thêm địa chỉ', 'Sửa địa chỉ'] as const) {
    test(`R08 ${action} uses compact rows and groups related fields`, async ({ page }, info) => {
        await page.setViewportSize({ width: 1440, height: 916 });
        await page.goto(`${url}/s/shop-demo/customers/c1`);
        const opener = action === 'Thêm địa chỉ' ? action : 'Sửa địa chỉ Địa chỉ giao hàng mẫu';
        await page.getByRole('button', { name: opener, exact: true }).click();
        const dialog = page.getByRole('dialog', { name: new RegExp(`^${action}`) });
        const form = dialog.locator('form');
        await expect(dialog.getByLabel('Tên địa chỉ', { exact: true })).toHaveValue(action === 'Thêm địa chỉ' ? '' : 'Địa chỉ giao hàng mẫu');

        for (const width of [1440, 390, 320]) {
            await page.setViewportSize({ width, height: 916 });
            const geometry = await form.evaluate(source => {
                const inputs = [...source.querySelectorAll('input[name]')];
                const fields = Object.fromEntries(inputs.map(input => {
                    const control = input.closest('.MuiInputBase-root')!;
                    const field = control.parentElement!;
                    const { x, y, width, height } = control.getBoundingClientRect();
                    return [(input as HTMLInputElement).name, { x, y, width, height, fieldY: field.getBoundingClientRect().top }];
                }));
                const paper = source.closest('[role="dialog"]')!;
                const content = source.closest('.MuiDialogContent-root')!;
                return {
                    fields, height: source.getBoundingClientRect().height, popupHeight: paper.getBoundingClientRect().height,
                    gap: getComputedStyle(source.querySelector('[data-ui-composition="section-grid"]') ?? source).rowGap,
                    contentWidth: content.clientWidth, contentScrollWidth: content.scrollWidth,
                };
            });
            await info.attach(`r08-address-${width}-geometry`, { body: JSON.stringify(geometry), contentType: 'application/json' });
            await info.attach(`r08-address-${width}`, { body: await dialog.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
            const { fields } = geometry;
            expect(Object.keys(fields)).toHaveLength(9);
            expect.soft(Object.values(fields).map(field => field.height)).toEqual(Array(9).fill(44));
            expect(geometry.gap).toBe('12px');
            expect(geometry.contentScrollWidth).toBeLessThanOrEqual(geometry.contentWidth + 1);
            for (const [left, right] of [['recipient', 'phone'], ['ward', 'district'], ['postalCode', 'countryCode']]) {
                if (width === 1440) {
                    expect.soft(fields[right].fieldY).toBeCloseTo(fields[left].fieldY, 1);
                    expect.soft(fields[right].x).toBeGreaterThan(fields[left].x);
                } else {
                    expect(fields[right].fieldY).toBeGreaterThan(fields[left].fieldY);
                    expect(fields[right].x).toBeCloseTo(fields[left].x, 1);
                }
            }
            await expectCompactTargets(dialog);
            await expect(dialog.getByRole('button', { name: 'Lưu địa chỉ', exact: true })).toBeInViewport({ ratio: 1 });
        }
        await expect(dialog).toHaveAccessibleName(action);
    });
}

type FieldPair = readonly [string | RegExp, string | RegExp];

async function expectGroupedDialog(page: Page, dialog: Locator, pairs: readonly FieldPair[]) {
    for (const width of [1440, 768, 767, 320]) {
        await test.step('Kiểm tra biểu mẫu tại ' + width + ' CSS px', async () => {
            await page.setViewportSize({ width, height: 900 });
            for (const pair of pairs) {
                const [left, right] = await Promise.all(pair.map(label => dialog.getByLabel(label, { exact: true }).evaluate(node => {
                    const input = node.closest('.MuiInputBase-root')!;
                    const { x, height } = input.getBoundingClientRect();
                    const field = input.closest('.MuiFormControl-root')!;
                    const grid = field.closest('[data-ui-composition="section-grid"]');
                    return { x, height, y: field.getBoundingClientRect().top, gap: grid && getComputedStyle(grid).rowGap };
                })));
                expect.soft([left.height, right.height], pair.join(' / ') + ' giữ mức 44 px').toEqual([44, 44]);
                expect.soft([left.gap, right.gap], pair.join(' / ') + ' dùng nhịp 12 px').toEqual(['12px', '12px']);
                if (width >= 768) {
                    expect.soft(right.y, pair.join(' / ') + ' cùng hàng').toBeCloseTo(left.y, 1);
                    expect.soft(right.x).toBeGreaterThan(left.x);
                } else {
                    expect.soft(right.x, pair.join(' / ') + ' cùng cột').toBeCloseTo(left.x, 1);
                    expect.soft(right.y).toBeGreaterThan(left.y);
                }
            }
            await expectCompactTargets(dialog);
            await expect(dialog.locator('.MuiOutlinedInput-root:not(.MuiInputBase-multiline):not(.MuiInputBase-sizeSmall):visible')).toHaveCount(0);
            const content = dialog.locator('.MuiDialogContent-root');
            expect(await content.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
            await expect(dialog.locator('.MuiDialogActions-root')).toBeInViewport({ ratio: 1 });
        });
    }
}

const compactEditors = [
    { name: 'R21 phiếu thu chi', path: 'finance/entries', opener: 'Tạo phiếu', title: 'Phiếu thu chi mới',
        pairs: [['Loại phiếu', 'Phân loại'], [/^Số tiền \(/, 'Thời điểm ISO 8601']] },
    { name: 'R30 kết nối AI mới', path: 'integrations/ai', opener: 'Thêm kết nối AI', title: 'Kết nối AI mới',
        pairs: [['Tên kết nối', 'Model ID được adapter hỗ trợ']] },
    { name: 'R30 sửa kết nối AI', path: 'integrations/ai', opener: 'Sửa / xoay khóa', title: 'Sửa kết nối / xoay khóa',
        pairs: [['Tên kết nối', 'Model ID được adapter hỗ trợ']] },
    { name: 'R44 thêm nhà cung cấp', path: 'suppliers', opener: 'Thêm nhà cung cấp', title: 'Nhà cung cấp mới',
        pairs: [['Tên nhà cung cấp', 'Đầu mối liên hệ'], ['Thời gian giao (ngày)', 'Cách gửi đơn']] },
    { name: 'R44 sửa nhà cung cấp', path: 'suppliers', opener: 'Sửa', title: 'Cập nhật nhà cung cấp',
        pairs: [['Tên nhà cung cấp', 'Đầu mối liên hệ'], ['Thời gian giao (ngày)', 'Cách gửi đơn']] },
] as const;

for (const editor of compactEditors) {
    test(editor.name + ' groups fields and keeps compact targets', async ({ page }) => {
        await page.goto(url + '/s/shop-demo/' + editor.path);
        const dialog = await openDialog(page, editor.opener, editor.title);
        await expectGroupedDialog(page, dialog, editor.pairs);
    });
}

async function expectReadableLocalDateTime(dialog: Locator, label: string) {
    const dateTime = dialog.getByRole('group', { name: label, exact: true });
    const date = dateTime.getByLabel('Ngày', { exact: true });
    const time = dateTime.getByLabel('Giờ', { exact: true });
    await expect(date).toHaveAttribute('type', 'date');
    await expect(time).toHaveAttribute('type', 'time');
    await expect(date).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await expect(time).toHaveValue(/^\d{2}:\d{2}$/);
    await expectTouchTargets(dateTime.locator('.MuiInputBase-root'));
    const content = dialog.locator('.MuiDialogContent-root');
    expect(await content.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    return dateTime;
}

test('R38 expiry keeps date and time separately readable at 320 and 390 CSS px', async ({ page }) => {
    await page.goto(url + '/s/shop-demo/approvals');
    const dialog = await openDialog(page, 'Tạo ủy quyền có giới hạn', 'Tạo ủy quyền mua hàng');
    for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await expectReadableLocalDateTime(dialog, 'Hết hạn vào');
    }
});

test('R42 shipment event keeps related fields together', async ({ page }) => {
    await page.goto(url + '/s/shop-demo/shipments');
    await page.getByRole('region', { name: 'Danh sách vận đơn', exact: true }).getByRole('button', { name: 'Chi tiết' }).first().click();
    const detail = page.getByRole('dialog', { name: 'Chi tiết vận đơn', exact: true });
    await detail.getByRole('button', { name: 'Cập nhật hành trình', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Cập nhật hành trình có bằng chứng', exact: true });
    await expectReadableLocalDateTime(dialog, 'Thời gian sự kiện');
    await expectGroupedDialog(page, dialog, [['Sự kiện', 'Mã sự kiện bên vận chuyển']]);
    for (const width of [1440, 768, 767, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        const dateTime = await expectReadableLocalDateTime(dialog, 'Thời gian sự kiện');
        const evidence = dialog.getByLabel('Mã bằng chứng', { exact: true }).locator('xpath=ancestor::*[contains(@class,"MuiFormControl-root")][1]');
        const [dateBox, evidenceBox] = await Promise.all([dateTime.boundingBox(), evidence.boundingBox()]);
        if (width >= 768) {
            expect(evidenceBox!.y).toBeCloseTo(dateBox!.y, 1);
            expect(evidenceBox!.x).toBeGreaterThan(dateBox!.x);
        } else {
            expect(evidenceBox!.x).toBeCloseTo(dateBox!.x, 1);
            expect(evidenceBox!.y).toBeGreaterThan(dateBox!.y);
        }
    }
});

test('R48 journal groups debit and credit on existing and added rows', async ({ page }) => {
    await page.goto(url + '/s/shop-demo/finance/journals');
    const dialog = await openDialog(page, 'Tạo bút toán nháp', 'Bút toán nháp');
    await expect(dialog.getByRole('combobox', { name: 'Tài khoản dòng 2', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Thêm dòng', exact: true }).click();
    await expect(dialog.getByRole('combobox', { name: 'Tài khoản dòng 3', exact: true })).toBeVisible();
    await expectGroupedDialog(page, dialog, [
        ['Loại chứng từ nguồn', 'Mã chứng từ nguồn'],
        ['Nợ dòng 1', 'Có dòng 1'], ['Nợ dòng 2', 'Có dòng 2'], ['Nợ dòng 3', 'Có dòng 3'],
    ]);
    await dialog.getByRole('button', { name: 'Bỏ dòng 3', exact: true }).click();
    await expect(dialog.getByLabel('Nợ dòng 3', { exact: true })).toHaveCount(0);
});

test('R57 opening balance groups account and inventory field pairs', async ({ page }) => {
    await page.goto(url + '/s/shop-demo/finance/opening-balances');
    const dialog = await openDialog(page, 'Tạo nháp mở sổ', 'Nháp mở sổ mới');
    await dialog.getByRole('button', { name: 'Thêm số dư tài khoản', exact: true }).click();
    await dialog.getByRole('button', { name: 'Thêm tồn đầu kỳ', exact: true }).click();
    await expectGroupedDialog(page, dialog, [
        ['Ngày mở sổ', 'Chính sách mở sổ'], [/^Nợ số dư 1 /, /^Có số dư 1 /],
        ['Kho tồn đầu 1', 'Biến thể tồn đầu 1'], ['Số lượng tồn đầu 1', /^Giá vốn đơn vị 1 /],
    ]);
});

test('R45 compact rule editor preserves a 44 px checkbox and menu choices', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${url}/s/shop-demo/replenishment`);
    const dialog = await openDialog(page, 'Thêm quy tắc', 'Quy tắc nhập lại');
    await expect(dialog.getByRole('checkbox', { name: 'Bật quy tắc' })).toBeChecked();
    const mode = dialog.getByRole('combobox', { name: /^Mức tự động/ });
    for (const width of [390, 767, 768, 1440]) {
        await test.step(`Menu hit targets at ${width} CSS px`, async () => {
            await page.setViewportSize({ width, height: 844 });
            await expectCompactTargets(dialog);
            await mode.click();
            const menu = page.getByRole('listbox');
            await expect(menu.getByRole('option', { name: '1 · Chỉ cảnh báo' })).toBeVisible();
            await expectTouchTargets(menu.getByRole('option', { disabled: false }));
            await page.keyboard.press('Escape');
            await expect(menu).toBeHidden();
            await expect(mode).toBeFocused();
        });
    }
});

test('R46 dependent offer uses a compact status before supplier selection and keeps the ready field operable', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${url}/s/shop-demo/purchases`);
    const dialog = await openDialog(page, 'Tạo đơn mua', 'Đơn mua mới');
    await expect(dialog.getByRole('status').filter({ hasText: 'Báo giá dòng 1' })).toContainText('Chọn nhà cung cấp');
    await expect(dialog.getByRole('combobox', { name: 'Báo giá dòng 1' })).toHaveCount(0);
    await expect(dialog.getByRole('spinbutton', { name: 'Số lượng dòng 1' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Lưu đơn nháp' })).toBeDisabled();
    await expectCompactTargets(dialog);

    await dialog.getByRole('combobox', { name: 'Nhà cung cấp đã duyệt' }).click();
    await page.getByRole('option', { name: 'Xưởng hàng mẫu' }).click();
    await dialog.getByRole('combobox', { name: 'Báo giá dòng 1' }).click();
    await page.getByRole('option', { name: /v-p1/ }).click();
    await expect(dialog.getByRole('spinbutton', { name: 'Số lượng dòng 1' })).toHaveValue('5');
    await expect(dialog.getByRole('button', { name: 'Lưu đơn nháp' })).toBeEnabled();
    await expectCompactTargets(dialog);
});

test('R67 stock transfer waits for a source warehouse before showing SKU controls', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${url}/s/shop-demo/overview`);
    await expect(page.locator('main h1')).toBeVisible();
    const created = await page.evaluate(async () => {
        const response = await fetch('/api/v2/auth/csrf');
        const { data } = await response.json();
        const warehouse = await fetch('/api/v2/shops/shop-demo/warehouses', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrfToken, 'idempotency-key': crypto.randomUUID() },
            body: JSON.stringify({ code: 'SPACING-SECOND', name: 'Kho nhận kiểm thử', addressLine: 'Địa chỉ mẫu' }),
        });
        return warehouse.status;
    });
    expect(created).toBe(201);
    await navigateInDemo(page, 'inventory/transfers');
    const dialog = await openDialog(page, 'Tạo phiếu chuyển', 'Tạo phiếu chuyển');
    await expect(dialog.getByRole('status').filter({ hasText: 'Chọn kho để tìm SKU trong tồn kho.' })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Tìm mã SKU trong kho' })).toHaveCount(0);
    await expect(dialog.getByRole('combobox', { name: 'Thêm SKU từ tồn kho' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Lưu phiếu nháp' })).toBeDisabled();
    await expectCompactTargets(dialog);
});

const emptyLookups = [
    { path: 'products/promotions', opener: 'Tạo ưu đãi', title: 'Tạo ưu đãi', field: 'SKU dòng 1', status: 'Chưa có SKU để chọn.', save: 'Lưu bản nháp' },
    { path: 'receipts', opener: 'Tạo phiếu nhận', title: 'Phiếu nhận hàng mới', field: 'Đơn mua đã xác nhận', status: 'Chưa có đơn mua đủ điều kiện nhận.', save: 'Tạo phiếu nháp' },
    { path: 'integrations/ai', opener: 'Thêm kết nối AI', title: 'Kết nối AI mới', field: 'Provider đã có adapter', status: 'Chưa có provider được hỗ trợ.', save: 'Lưu cấu hình' },
    { path: 'finance/journals', opener: 'Tạo bút toán nháp', title: 'Bút toán nháp', field: 'Tài khoản dòng 1', status: 'Chưa có tài khoản đang hoạt động để chọn.' },
];

async function navigateInDemo(page: Page, route: string) {
    await page.evaluate(path => {
        window.history.pushState({}, '', `/s/shop-demo/${path}`);
        window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    }, route);
}

for (const { path, opener, title, field, status, save } of emptyLookups) {
    test(`empty lookup in ${title} replaces the dead combobox`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`${url}/s/shop-demo/overview`);
        await setDemoControl(page, 'fault', 'empty_persistent');
        await navigateInDemo(page, path);
        const dialog = await openDialog(page, opener, title);
        await expect(dialog.getByRole('status').filter({ hasText: field })).toContainText(status);
        await expect(dialog.getByRole('combobox', { name: field, exact: true })).toHaveCount(0);
        if (save) await expect(dialog.getByRole('button', { name: save, exact: true })).toBeDisabled();
        await expectCompactTargets(dialog);
    });
}
