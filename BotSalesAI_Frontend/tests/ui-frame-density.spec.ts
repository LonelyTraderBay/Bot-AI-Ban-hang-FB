import { expect, test } from '@playwright/test';
import { setDemoControl } from './session/demo-controls';
import { startDemoServer } from './session/demo-server.mjs';

let server: Awaited<ReturnType<typeof startDemoServer>>;
test.beforeAll(async () => { server = await startDemoServer(); });
test.afterAll(async () => server?.close());

// Firefox can represent a 44 CSS pixel size as 43.999969 in a DOM rectangle.
const cssPixels = (value: number) => Math.round(value * 1000) / 1000;

test('independent desktop panels follow their own content height', async ({ page }) => {
    const cases = [
        ['reports/marketing', 'Câu hỏi khách thường hỏi'],
        ['bot/playground', 'Kết quả có nguồn'],
        ['settings/privacy', 'Yêu cầu của khách'],
        ['operations/digests', 'Bản tin điều hành'],
    ];
    const evidence = [];
    for (const width of [1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [route, title] of cases) {
            await page.goto(server.url + '/s/shop-demo/' + route);
            const panel = page.getByRole('heading', { name: title, exact: true }).locator('xpath=ancestor::*[@data-ui-density][1]');
            await expect(panel).toBeVisible();
            await expect.poll(() => panel.evaluate(el => getComputedStyle(el.parentElement!).alignItems)).toBe('start');
            const geometry = await panel.evaluate(el => {
                const height = el.getBoundingClientRect().height;
                const previous = el.style.alignSelf;
                el.style.alignSelf = 'start';
                const natural = el.getBoundingClientRect().height;
                el.style.alignSelf = previous;
                return { height, natural };
            });
            expect(Math.abs(geometry.height - geometry.natural), title).toBeLessThanOrEqual(2);
            evidence.push({ width, route, ...geometry });
        }
    }
    await test.info().attach('panels.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
});

for (const [route, title, baseline] of [
    ['orders', 'Danh sách đơn hàng', 307],
    ['operations', 'Công việc vận hành', 322],
] as const) {
    test(`mobile cards are at least ten percent shorter on ${route}`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(server.url + '/s/shop-demo/' + route);
        const cards = page.getByRole('region', { name: title, exact: true }).getByRole('listitem');
        await expect(cards.first()).toBeVisible();
        const heights = await cards.evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().height).sort((a, b) => a - b));
        const median = heights[Math.floor(heights.length / 2)];
        expect(median).toBeLessThanOrEqual(baseline * 0.9);
        const summary = cards.first().locator('summary');
        await summary.focus();
        await page.keyboard.press('Enter');
        await expect(cards.first().locator('details')).toHaveAttribute('open', '');
        expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.setViewportSize({ width: 320, height: 844 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
        await test.info().attach('mobile-card-median.json', { body: JSON.stringify({ route, median, baseline, heights }), contentType: 'application/json' });
    });
}

test('R37 keeps one search boundary, usable controls and the shared footer inset', async ({ page }, testInfo) => {
    await page.goto(server.url + '/s/shop-demo/operations');
    const exceptions = page.getByTestId('operation-exceptions');
    const toggle = exceptions.getByRole('button', { name: /Chỉ xem ngoại lệ|Hiện mọi công việc/ });
    const pagerButton = exceptions.locator('..').getByRole('button', { name: 'Trang tiếp', exact: true });
    await expect(pagerButton).toBeVisible();

    const evidence = [];
    for (const width of [320, 390, 767, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const filtered of [false, true]) {
            await expect(toggle).toHaveAttribute('aria-pressed', String(filtered));
            const geometry = await exceptions.evaluate(async section => {
                await document.fonts.ready;
                const form = section.previousElementSibling?.querySelector('form');
                const field = form?.querySelector('.MuiOutlinedInput-root');
                const search = form?.querySelector('button[type="submit"]');
                const row = section.firstElementChild;
                const filter = row?.querySelector('button');
                const footer = document.querySelector('footer');
                const next = [...(section.parentElement?.querySelectorAll('button') ?? [])]
                    .find(button => button.textContent.trim() === 'Trang tiếp');
                const actions = next?.parentElement;
                const pager = actions?.parentElement;
                if (!field || !search || !row || !filter || !footer || !actions || !pager) {
                    throw new Error('Expected the R37 search, exception row, Pager and Shell footer');
                }
                const pagerStyle = getComputedStyle(pager);
                const footerStyle = getComputedStyle(footer);
                const exceptionStyle = getComputedStyle(section);
                return {
                    gap: row.getBoundingClientRect().top - Math.max(field.getBoundingClientRect().bottom, search.getBoundingClientRect().bottom),
                    targets: [field, search, filter, ...actions.querySelectorAll('button')].map(control => {
                        const { width, height } = control.getBoundingClientRect();
                        return Math.min(width, height);
                    }),
                    pagerInset: [pagerStyle.paddingTop, pagerStyle.paddingBottom],
                    exceptionInsets: [exceptionStyle.paddingTop, exceptionStyle.paddingLeft, exceptionStyle.paddingRight, exceptionStyle.paddingBottom],
                    dividerWidth: exceptionStyle.borderBottomWidth,
                    footerInset: [footerStyle.paddingLeft, footerStyle.paddingRight],
                    overflow: document.documentElement.scrollWidth - innerWidth,
                };
            });
            const condition = `${width}px, ${filtered ? 'exceptions only' : 'all work'}`;
            expect.soft(geometry.gap, condition + ' search to exception row').toBeCloseTo(12, 1);
            expect.soft(cssPixels(Math.min(...geometry.targets)), condition + ' smallest control target').toBeGreaterThanOrEqual(44);
            expect.soft(geometry.pagerInset, condition + ' Pager block padding').toEqual(['12px', '12px']);
            const exceptionInset = width < 768 ? '12px' : '16px';
            expect.soft(geometry.exceptionInsets, condition + ' exception row insets').toEqual(['0px', exceptionInset, exceptionInset, exceptionInset]);
            expect.soft(geometry.dividerWidth, condition + ' exception divider').toBe('1px');
            const footerInset = width < 768 ? '16px' : '24px';
            expect.soft(geometry.footerInset, condition + ' Shell footer inline padding').toEqual([footerInset, footerInset]);
            expect.soft(geometry.overflow, condition + ' viewport overflow').toBe(0);
            evidence.push({ width, filtered, ...geometry });
            await toggle.click();
        }
    }
    await testInfo.attach('r37-spacing.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
});

test('R37 reports no exceptions only after the current work list loads', async ({ page }) => {
    const searchQuery = 'r37-unmatched-work-item';
    await page.addInitScript(query => {
        const original = window.fetch;
        const release = new Promise<void>(resolve =>
            window.addEventListener('r37-work-items-failed', () => resolve(), { once: true }));
        let fail = true;
        window.addEventListener('r37-work-items-restored', () => { fail = false; }, { once: true });
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            if (fail && url.origin === location.origin && url.pathname.endsWith('/work-items') && url.searchParams.get('q') === query) {
                await release;
                return Response.json({ error: { code: 'UNAVAILABLE', message: 'Không tải được công việc thử.' } }, { status: 503 });
            }
            return original.call(window, input, init);
        };
    }, searchQuery);
    await page.goto(server.url + '/s/shop-demo/operations');
    const section = page.getByTestId('operation-exceptions');
    const panel = section.locator('..');
    await expect(panel.getByRole('region', { name: 'Công việc vận hành', exact: true })).toBeVisible();
    await section.getByRole('button', { name: /Chỉ xem ngoại lệ/ }).click();
    const toggle = section.getByRole('button', { name: /Hiện mọi công việc/ });
    const noExceptions = section.getByText('Không có ngoại lệ trong trang dữ liệu hiện tại.', { exact: true });
    await panel.getByRole('textbox', { name: 'Tìm kiếm', exact: true }).fill(searchQuery);
    await panel.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await expect(panel.getByRole('progressbar', { name: 'Đang tải dữ liệu', exact: true })).toBeVisible();
    await expect.soft(noExceptions).toHaveCount(0, { timeout: 1_000 });
    await expect.soft(toggle).toHaveAccessibleName('Hiện mọi công việc', { timeout: 1_000 });

    await page.evaluate(() => window.dispatchEvent(new Event('r37-work-items-failed')));
    const retry = panel.getByRole('button', { name: 'Thử lại', exact: true });
    await expect(retry).toBeVisible();
    await expect.soft(noExceptions).toHaveCount(0, { timeout: 1_000 });
    await expect.soft(toggle).toHaveAccessibleName('Hiện mọi công việc', { timeout: 1_000 });

    await page.evaluate(() => window.dispatchEvent(new Event('r37-work-items-restored')));
    await retry.click();
    await expect(noExceptions).toBeVisible();
    await expect(toggle).toHaveAccessibleName('Hiện mọi công việc (0)');
    await expect(retry).toHaveCount(0);
});

test('R37 offers preparation navigation only with access to R41', async ({ page }) => {
    await page.goto(server.url + '/s/shop-demo/operations');
    const work = page.getByRole('region', { name: 'Công việc vận hành', exact: true });
    const preparation = work.getByRole('link', { name: 'Chuẩn bị hàng', exact: true });
    await expect(preparation.first()).toHaveAttribute('href', '/s/shop-demo/fulfillment');

    await setDemoControl(page, 'role', 'viewer');
    await expect(work.getByText('Chuẩn bị đơn hàng', { exact: true }).first()).toBeVisible();
    await expect(preparation).toHaveCount(0);
});

test('R09 mobile filter disclosure keeps URL selection when collapsed', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(server.url + '/s/shop-demo/products?status=draft');
    const filters = page.getByRole('button', { name: 'Bộ lọc (1)', exact: true });
    const status = page.getByRole('combobox', { name: 'Trạng thái', exact: true });
    await expect(filters).toHaveAttribute('aria-expanded', 'false');
    await expect(status).toBeHidden();
    await filters.press('Enter');
    await expect(status).toBeVisible();
    await status.click();
    await page.getByRole('option', { name: 'Đang bán', exact: true }).click();
    await expect(page).toHaveURL(url => url.searchParams.get('status') === 'active');
    await filters.click();
    await expect(filters).toHaveAttribute('aria-expanded', 'false');
    await page.reload();
    await expect(filters).toHaveAttribute('aria-expanded', 'false');
    await expect(status).toBeHidden();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(filters).toBeHidden();
    await expect(status).toBeVisible();
    await expect(status).toContainText('Đang bán');
});

for (const [route, title] of [
    ['operations/exceptions', 'Công việc cần xử lý'],
    ['operations/exceptions?view=jobs', 'Tác vụ nền'],
    ['operations/exceptions?view=commands', 'Thao tác cần đối chiếu'],
    ['products/promotions', 'Chương trình ưu đãi'],
    ['finance/payment-reviews', 'Hàng đợi thu và hoàn tiền'],
    ['inventory/stocktakes', 'Các phiên kiểm kê'],
] as const) {
    test(`titled list has a single header-to-search inset on ${route}`, async ({ page }) => {
        await page.goto(server.url + '/s/shop-demo/' + route);
        const panel = page.getByRole('heading', { name: title, exact: true }).locator('xpath=ancestor::*[@data-ui-density][1]');
        const search = panel.getByRole('button', { name: 'Tìm kiếm', exact: true });
        await expect(search).toBeVisible();
        for (const width of [390, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const toolbar = panel.locator('[data-ui-toolbar="afterHeader"]');
            await expect(toolbar).toHaveCSS('padding-top', '0px');
            expect.soft(await panel.evaluate(el => {
                const header = el.firstElementChild!;
                const form = header.nextElementSibling?.querySelector('form');
                if (!form) throw new Error('Expected Toolbar search after the panel header');
                return form.getBoundingClientRect().top - Math.max(...[...header.children].map(child => child.getBoundingClientRect().bottom));
            }), `${route} at ${width}px`).toBeCloseTo(12, 1);
            const target = (await search.boundingBox())!;
            expect.soft(cssPixels(Math.min(target.width, target.height))).toBeGreaterThanOrEqual(44);
        }
    });
}

test('R37 commands and R39 notifications keep one inset at their content boundaries', async ({ page }) => {
    for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(server.url + '/s/shop-demo/operations');
        const commands = page.getByRole('heading', { name: 'Trạng thái thao tác', exact: true });
        await expect(commands).toBeVisible();
        expect.soft(await commands.evaluate(title => {
            const header = title.parentElement!.parentElement!;
            const intro = header.nextElementSibling!.firstElementChild!;
            return intro.getBoundingClientRect().top - title.parentElement!.getBoundingClientRect().bottom;
        }), `R37 at ${width}px`).toBeCloseTo(12, 1);

        await page.goto(server.url + '/s/shop-demo/notifications');
        const next = page.getByRole('button', { name: 'Trang tiếp', exact: true });
        await expect(next).toBeVisible();
        expect.soft(await next.evaluate(button => {
            const pager = button.parentElement!.parentElement!;
            const list = pager.previousElementSibling;
            if (list?.getAttribute('data-ui-composition') !== 'surface-content' || !list.lastElementChild) {
                throw new Error('Expected the list and an item or empty state immediately before Pager');
            }
            return Math.min(...[...pager.children].map(child => child.getBoundingClientRect().top))
                - list.lastElementChild.getBoundingClientRect().bottom;
        }), `R39 at ${width}px`).toBeCloseTo(12, 1);
        const target = (await next.boundingBox())!;
        expect.soft(cssPixels(Math.min(target.width, target.height))).toBeGreaterThanOrEqual(44);
    }
});

test('empty R04 order summaries and R39 notifications keep their content insets', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(server.url + '/s/shop-demo/operations');
    await setDemoControl(page, 'dataset', 'finance-empty');
    await page.locator('nav a[href="/s/shop-demo/overview"]').click();

    for (const [heading, message] of [
        ['Đơn chờ', 'Chưa có đơn chờ.'],
        ['Đơn đã hoàn tất', 'Chưa có đơn hoàn tất.'],
    ]) {
        const title = page.getByRole('heading', { name: heading, exact: true });
        const empty = title.locator('xpath=ancestor::*[@data-ui-density][1]').getByText(message, { exact: true });
        await expect(empty).toBeVisible();
        expect.soft(await empty.evaluate(el => {
            const header = el.parentElement!.previousElementSibling!;
            return el.getBoundingClientRect().top - Math.max(...[...header.children].map(child => child.getBoundingClientRect().bottom));
        }), heading).toBeCloseTo(12, 1);
    }

    await page.getByRole('link', { name: 'Thông báo', exact: true }).first().click();
    const empty = page.getByRole('status').filter({ hasText: 'Chưa có thông báo.' });
    const next = page.getByRole('button', { name: 'Trang tiếp', exact: true });
    await expect(empty).toBeVisible();
    await expect(next).toBeDisabled();
    expect.soft((await next.boundingBox())!.y - ((await empty.boundingBox())!.y + (await empty.boundingBox())!.height)).toBeCloseTo(12, 1);
});

test('compact KPI grids use the available tracks and reduce mobile height', async ({ page }) => {
    const evidence = [];
    for (const [route, baseline] of [['overview', 408], ['finance', 310], ['finance/profit-loss', 382], ['reports/marketing', 463]] as const) {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(server.url + '/s/shop-demo/' + route);
        const grid = page.locator('main [data-ui-stats]');
        await expect(grid).toHaveAttribute('data-ui-stats', 'compact');
        const stats = await grid.evaluate(el => ({ height: el.getBoundingClientRect().height, columns: new Set([...el.children].map(card => card.getBoundingClientRect().x)).size }));
        expect(stats.height, route).toBeLessThanOrEqual(baseline * 0.8);
        expect(stats.columns, route).toBe(2);
        evidence.push({ route, baseline, ...stats });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(server.url + '/s/shop-demo/finance');
    const grid = page.locator('main [data-ui-stats]');
    await expect(grid.locator('[data-ui-stat]')).toHaveCount(3);
    const layout = await grid.evaluate(el => {
        const right = el.lastElementChild!.getBoundingClientRect().right;
        return { leftover: el.getBoundingClientRect().right - right };
    });
    expect(layout.leftover).toBeLessThanOrEqual(1);
    await test.info().attach('kpi-density.json', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
});

test('standalone forms and transaction forms have bounded surfaces', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    for (const [route, title, limit] of [
        ['products/new', 'Thông tin bán hàng', 1024],
        ['products/p1', 'Thông tin bán hàng', 1024],
        ['orders/new', 'Khách hàng', 1024],
        ['imports', 'Tệp & ánh xạ', 896],
        ['settings/shop', 'Thông tin cơ sở', 896],
    ] as const) {
        await page.goto(server.url + '/s/shop-demo/' + route);
        const panel = page.getByRole('heading', { name: title, exact: true }).locator('xpath=ancestor::*[@data-ui-density][1]');
        await expect(panel).toBeVisible();
        expect((await panel.boundingBox())!.width, route).toBeLessThanOrEqual(limit + 1);
    }
});

test('short category and warehouse dialogs use compact width and retain draft focus', async ({ page }) => {
    for (const [route, label] of [['categories', 'Thêm danh mục'], ['settings/warehouses', 'Thêm kho']] as const) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(server.url + '/s/shop-demo/' + route);
        const opener = page.getByRole('button', { name: label, exact: true });
        await opener.click();
        const dialog = page.getByRole('dialog', { name: label, exact: true });
        await expect(dialog).toBeVisible();
        expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(577);
        await page.setViewportSize({ width: 320, height: 568 });
        await expect.poll(async () => (await dialog.boundingBox())!.width).toBeLessThanOrEqual(320);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(opener).toBeFocused();
    }
});
