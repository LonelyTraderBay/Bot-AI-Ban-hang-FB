import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';
import { setDemoControl } from './session/demo-controls';
import { expectCompactTableEmpty } from './session/assert-empty-table';

// Each case owns its page/MSW state; dedicated dev caches include a unique run ID.
test.describe.configure({ mode: 'parallel' });

const manifest = JSON.parse(fs.readFileSync(path.resolve('../botsales-kit/contracts/route-manifest.json'), 'utf8')) as { routes: { id: string; path: string; title: string }[] };
const ids: Record<string, string> = { shopId: 'shop-demo', conversationId: 'cv1', customerId: 'c1', productId: 'p1', orderId: 'DH-1001', knowledgeId: 'k1', jobId: 'missing-job' };
const routePath = (id: string) => manifest.routes.find(route => route.id === id)!.path.replace(/:([A-Za-z]+)/g, (_, key: string) => ids[key] || 'missing');
let url = '', close: (() => Promise<void>) | undefined;
test.beforeAll(async () => { const server = await startDemoServer({ cacheIsolationKey: 'ui61-consistency' }); url = server.url; close = server.close; });
test.afterAll(async () => close?.());
async function ready(page: Page, id: string) {
    await page.goto(url + routePath(id));
    // Cold route chunks can still show Suspense after document navigation completes.
    await expect(page.locator('main h1'), `${id}: route bundle and page heading are ready`).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('main .MuiCircularProgress-root, main .MuiLinearProgress-root')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Không thể mở màn hình', exact: true })).toHaveCount(0);
}

test('UI61 A01 empty table content and actions fit the visible surface at 320/390/1440', async ({ page }, info) => {
    const observations = [];
    for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const id of ['R13','R25','R28','R31','R35','R38','R45','R49','R57']) {
            await ready(page, id);
            const empty = page.locator('main [role="status"]').filter({ hasText: /Chưa|Không có/ });
            expect(await empty.count(), id).toBeGreaterThan(0);
            for (const state of await empty.all()) {
                const geometry = await state.evaluate(node => {
                    const rect = node.getBoundingClientRect();
                    return { left: rect.left, right: rect.right, insideTable: !!node.closest('table'), overflow: node.scrollWidth > node.clientWidth + 1,
                        actions: [...node.querySelectorAll('button,a')].map(button => { const b = button.getBoundingClientRect(); return { left: b.left, right: b.right, height: b.height }; }) };
                });
                expect(geometry.insideTable, id).toBe(false);
                expect(geometry.overflow, id).toBe(false);
                expect(geometry.left).toBeGreaterThanOrEqual(0); expect(geometry.right).toBeLessThanOrEqual(width);
                for (const action of geometry.actions) { expect(action.left).toBeGreaterThanOrEqual(geometry.left); expect(action.right).toBeLessThanOrEqual(geometry.right); expect(action.height).toBeGreaterThanOrEqual(44); }
                observations.push({ id, width, ...geometry });
            }
        }
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await ready(page, 'R07');
    const customers = page.getByRole('region', { name: 'Danh sách khách hàng', exact: true });
    await expect(customers.getByRole('list')).toBeVisible();
    await customers.focus();
    await expect(customers).toBeFocused();
    expect(await customers.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);

    await ready(page, 'R58');
    const table = page.getByRole('region', { name: 'Sổ cái theo chứng từ', exact: true });
    await table.focus();
    const before = await table.evaluate(node => node.scrollLeft); await page.keyboard.press('ArrowRight');
    await expect.poll(() => table.evaluate(node => node.scrollLeft)).toBeGreaterThan(before);
    await info.attach('empty-geometry.json', { body: JSON.stringify(observations), contentType: 'application/json' });
});

test('UI61 R49 keeps the bank empty action usable with compact spacing', async ({ page }, info) => {
    await ready(page, 'R04');
    await setDemoControl(page, 'fault', 'empty_persistent');
    const bankRead = page.waitForResponse(response => response.request().method() === 'GET'
        && new URL(response.url()).pathname.endsWith('/bank-transactions'));
    await page.evaluate(nextPath => {
        window.history.pushState({}, '', nextPath);
        window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    }, routePath('R49'));
    await page.getByRole('tab', { name: 'Ngân hàng', exact: true }).click();
    const response = await bankRead;
    expect(response.status()).toBe(200);
    expect((await response.json()).data).toEqual([]);
    const bank = page.getByRole('region', { name: 'Giao dịch sao kê ngân hàng', exact: true });
    const empty = page.getByRole('status').filter({ hasText: 'Chưa có giao dịch sao kê trong phạm vi đang xem.' });
    const action = empty.getByRole('button', { name: 'Nhập bảng sao kê', exact: true });
    const measurements = [];
    for (const [width, layout] of [[320, 'cards'], [390, 'cards'], [1440, 'table']] as const) {
        await page.setViewportSize({ width, height: 900 });
        await expect(bank).toHaveAttribute('data-ui-table-layout', layout);
        await expectCompactTableEmpty(empty, `R49 ${width}px`);
        await expect(action).toBeVisible();
        const geometry = await action.evaluate(button => {
            const text = button.closest('[role="status"]')?.querySelector('p');
            if (!text) throw new Error('The bank empty state has no explanatory text');
            const target = button.getBoundingClientRect();
            return { targetWidth: target.width, targetHeight: target.height, gap: target.top - text.getBoundingClientRect().bottom };
        });
        expect(Math.min(geometry.targetWidth, geometry.targetHeight)).toBeGreaterThanOrEqual(44);
        expect(geometry.gap).toBeCloseTo(8, 3);
        await bank.focus();
        await page.keyboard.press('Tab');
        await expect(action.and(page.locator(':focus-visible')), `R49 ${width}px keyboard focus`).toBeFocused();
        measurements.push({ width, layout, ...geometry, focusVisible: true });
    }
    await info.attach('bank-empty-action-geometry', { body: JSON.stringify(measurements), contentType: 'application/json' });
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Nhập bảng đối soát', exact: true });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(action).toBeFocused();
});

test('UI61 R49 hides both statement import actions for a manager without reconcile permission', async ({ page }) => {
    await ready(page, 'R04');
    await setDemoControl(page, 'role', 'manager');
    await setDemoControl(page, 'fault', 'empty_persistent');
    await page.evaluate(nextPath => {
        window.history.pushState({}, '', nextPath);
        window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    }, routePath('R49'));
    const empty = page.getByRole('status').filter({ hasText: 'Chưa có giao dịch sao kê trong phạm vi đang xem.' });
    await expect(empty).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nhập bảng đối soát', exact: true })).toHaveCount(0);
    await expect(empty.getByRole('button', { name: 'Nhập bảng sao kê', exact: true })).toHaveCount(0);
    for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectCompactTableEmpty(empty, `R49 read-only ${width}px`);
        const bottomInset = await empty.locator('p').evaluate(text => text.parentElement!.getBoundingClientRect().bottom - text.getBoundingClientRect().bottom);
        expect(bottomInset).toBeCloseTo(12, 3);
    }
});

test('UI61 A02 status chips retain intrinsic width in headers and privacy fields', async ({ page }, info) => {
    const observations = [];
    for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const id of ['R22','R24','R26','R30','R35','R51']) {
            await ready(page, id);
            const chips = await page.locator('main .MuiChip-root').evaluateAll(nodes => nodes.filter(node => !node.closest('td, [data-ui-table-layout="cards"]')).map(node => {
                const clone = node.cloneNode(true) as HTMLElement;
                Object.assign(clone.style, { position: 'fixed', visibility: 'hidden', width: 'max-content', maxWidth: node.parentElement!.clientWidth + 'px' });
                node.parentElement!.append(clone); const natural = clone.getBoundingClientRect().width; clone.remove();
                return { text: node.textContent, width: node.getBoundingClientRect().width, natural };
            }));
            expect(chips.length, id).toBeGreaterThan(0);
            for (const chip of chips) expect(chip.width, `${id} ${chip.text}`).toBeLessThanOrEqual(chip.natural + 1);
            observations.push({ id, width, chips });
        }
    }
    await info.attach('status-geometry.json', { body: JSON.stringify(observations), contentType: 'application/json' });
});

test('UI61 A03 R38 delegation create button stays left with 8 px above and below', async ({ page }, info) => {
    const observations = [];
    for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 }); await ready(page, 'R38');
        const panel = page.locator('[data-ui-density]').filter({ has: page.getByRole('heading', { name: 'Ủy quyền gửi đơn mua', exact: true }) });
        const create = panel.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true });
        await expect(create).toBeEnabled();
        await expect(panel.getByText('Chưa có ủy quyền gửi đơn mua.', { exact: true })).toBeVisible();
        const geometry = await create.evaluate(action => {
            const panel = action.closest('[data-ui-density]')!;
            const notice = panel.querySelector<HTMLElement>('.MuiAlert-root')!;
            const description = panel.firstElementChild!.querySelector('p')!;
            const collection = panel.querySelector('[data-ui-table-layout]')!;
            const border = getComputedStyle(panel);
            const bounds = panel.getBoundingClientRect();
            const noticeBounds = notice.getBoundingClientRect();
            const descriptionBottom = description.getBoundingClientRect().bottom;
            const measure = (previousBottom: number) => {
                const target = action.getBoundingClientRect();
                return { above: target.top - previousBottom, below: collection.getBoundingClientRect().top - target.bottom,
                    left: target.left - bounds.left - Number.parseFloat(border.borderLeftWidth), width: target.width, height: target.height };
            };
            const withNotice = measure(noticeBounds.bottom);
            const noticeInset = { left: noticeBounds.left - bounds.left - Number.parseFloat(border.borderLeftWidth),
                right: bounds.right - noticeBounds.right - Number.parseFloat(border.borderRightWidth) };
            // Model the same layout without the development-only notice.
            const display = notice.style.display;
            notice.style.display = 'none';
            const withoutNotice = measure(description.getBoundingClientRect().bottom);
            notice.style.display = display;
            return { headerGap: noticeBounds.top - descriptionBottom, noticeInset, withNotice, withoutNotice };
        });
        expect(geometry.noticeInset).toEqual({ left: 12, right: 12 });
        expect(geometry.headerGap).toBeCloseTo(8, 3);
        for (const state of [geometry.withNotice, geometry.withoutNotice]) {
            expect(state.above).toBeCloseTo(8, 3);
            expect(state.below).toBeCloseTo(8, 3);
            expect(state.left).toBe(12);
            expect(state.height).toBe(44);
            expect(state.width).toBeGreaterThanOrEqual(44);
        }
        observations.push({ width, ...geometry });
    }
    await info.attach('delegation-action-spacing', { body: JSON.stringify(observations), contentType: 'application/json' });
});

for (const hasNotice of [false, true]) {
    test(`R67 search has one 12 px boundary ${hasNotice ? 'with' : 'without'} a warehouse notice`, async ({ page }) => {
        if (hasNotice) await ready(page, 'R67');
        else {
            await ready(page, 'R04');
            const status = await page.evaluate(async nextPath => {
                const csrf = await (await fetch('/api/v2/auth/csrf')).json();
                const created = await fetch('/api/v2/shops/shop-demo/warehouses', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json', 'x-csrf-token': csrf.data.csrfToken, 'idempotency-key': crypto.randomUUID() },
                    body: JSON.stringify({ code: 'SPACING-02', name: 'Kho kiểm khoảng cách', addressLine: 'Địa chỉ mẫu' }),
                });
                window.history.pushState({}, '', nextPath);
                window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
                return created.status;
            }, routePath('R67'));
            expect(status).toBe(201);
        }
        const panel = page.locator('[data-ui-density]').filter({ has: page.getByRole('heading', { name: 'Điều chuyển giữa kho', exact: true }) });
        const notice = panel.getByRole('alert').filter({ hasText: 'Cần ít nhất hai kho' });
        if (hasNotice) await expect(notice).toBeVisible();
        else await expect(page.getByRole('button', { name: 'Tạo phiếu chuyển', exact: true })).toBeEnabled();
        await expect(notice).toHaveCount(hasNotice ? 1 : 0);
        for (const width of [390, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const gap = await panel.locator('[data-ui-toolbar]').evaluate(toolbar => {
                const panel = toolbar.closest('[data-ui-density]')!;
                const previous = panel.querySelector('[role="alert"]');
                const previousEnd = previous?.getBoundingClientRect().bottom
                    ?? Math.max(...Array.from(panel.firstElementChild!.children, node => node.getBoundingClientRect().bottom));
                return toolbar.firstElementChild!.getBoundingClientRect().top - previousEnd;
            });
            expect(gap, `R67 at ${width}px`).toBeCloseTo(12, 2);
        }
    });
}

test('UI61 A04 operational cards and outlined form lines use card radius while dialogs keep dialog radius', async ({ page }) => {
    for (const width of [390,1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const id of ['R02','R39','R52']) {
            await ready(page, id);
            const surfaces = await page.locator('main').evaluate(node => [...node.querySelectorAll('*')].filter(el => {
                const s = getComputedStyle(el); return s.borderStyle === 'solid' && parseFloat(s.borderWidth) > 0 && !el.closest('a,button,input,fieldset,.MuiInputBase-root,.MuiAvatar-root');
            }).map(el => ({ radius: getComputedStyle(el).borderTopLeftRadius, tag: el.tagName })).filter(el => el.radius !== '0px'));
            expect(surfaces.length).toBeGreaterThan(0);
            for (const surface of surfaces) expect(surface.radius, `${id} ${surface.tag}`).toBe('12px');
        }
        for (const id of ['R46','R47']) {
            await ready(page, id); await page.getByRole('button', { name: id === 'R46' ? 'Tạo đơn mua' : 'Tạo phiếu nhận', exact: true }).click();
            const dialog = page.getByRole('dialog'); await expect(dialog).toHaveCSS('border-top-left-radius','16px');
            if (id === 'R47') {
                await dialog.getByRole('combobox', { name: 'Đơn mua đã xác nhận', exact:true }).click();
                await page.getByRole('option', { name: 'seed-purchaseorder-10046',exact:true }).click();
            }
            await expect.poll(() => dialog.locator('[data-ui-composition="form-fields"]').evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).borderStyle === 'solid').map(node => getComputedStyle(node).borderTopLeftRadius))).toEqual(['12px']);
            await page.keyboard.press('Escape');
            const discard=page.getByRole('button',{name:'Bỏ thay đổi',exact:true});
            if (await discard.isVisible()) await discard.click();
            await expect(page.getByRole('dialog')).toHaveCount(0);
        }
    }
});

test('UI61 A05 Pager count and three actions reflow consistently with 44px targets', async ({ page }, info) => {
    const observations = [];
    const cssPixels = (value: number) => Math.round(value * 1000) / 1000;
    for (const width of [320,390,768,1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const id of ['R07','R39']) {
            await ready(page, id);
            const first = page.getByRole('button', { name: 'Đầu danh sách', exact: true });
            const geometry = await first.evaluate(node => {
                const actions = node.parentElement!, pager = actions.parentElement!, count = pager.firstElementChild!, c = count.getBoundingClientRect(), a = actions.getBoundingClientRect();
                return { direction: getComputedStyle(pager).flexDirection, countInset: c.left - pager.closest('.MuiPaper-root')!.getBoundingClientRect().left - 1, gap: a.top - c.bottom, countLines: c.height, buttons: [...actions.children].map(b => { const r = b.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, width: r.width, height: r.height }; }) };
            });
            expect(geometry.direction).toBe(width < 600 ? 'column' : 'row');
            expect(cssPixels(geometry.countInset)).toBe(12);
            if (width < 600) {
                expect(cssPixels(geometry.gap)).toBe(8);
                expect(new Set(geometry.buttons.map(b => cssPixels(b.top))).size).toBe(1);
            }
            for (const b of geometry.buttons) {
                expect(cssPixels(Math.min(b.width, b.height))).toBeGreaterThanOrEqual(44);
                expect(cssPixels(b.left)).toBeGreaterThanOrEqual(0);
                expect(cssPixels(b.right)).toBeLessThanOrEqual(width);
            }
            observations.push({ id, width, ...geometry });
        }
    }
    await info.attach('pager-geometry.json', { body: JSON.stringify(observations), contentType: 'application/json' });
});

for (const width of [390,1440]) test(`UI61 all canonical routes retain loaded layout at ${width}px`, async ({ page }, info) => {
    test.setTimeout(300_000); const errors: string[] = [], observations = [];
    page.on('pageerror', error => errors.push(error.message)); await page.setViewportSize({ width, height: 900 });
    for (const route of manifest.routes) {
        await ready(page, route.id);
        const geometry = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, title: document.querySelector('main h1')?.textContent, emptyStates: document.querySelectorAll('main [role="status"]').length }));
        expect(geometry.document, route.id).toBeLessThanOrEqual(geometry.viewport);
        observations.push({ id: route.id, state: ['R14','R36','R61'].includes(route.id) ? 'missing-fixture-state' : 'seed-content', ...geometry });
    }
    expect(observations.map(({ id }) => id)).toEqual(manifest.routes.map(({ id }) => id));
    expect(errors).toEqual([]);
    await info.attach(`routes-${width}.json`, { body: JSON.stringify(observations), contentType:'application/json' });
});
