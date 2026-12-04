import { expect, test } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

test('Inbox list can be resized by mouse and keyboard and keeps its width within the tab', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 947 });
    await page.goto('/s/shop-demo/inbox');
    const list = page.getByTestId('inbox-list-pane');
    const handle = page.getByRole('separator', { name: 'Độ rộng danh sách hội thoại' });
    const thread = page.getByTestId('inbox-thread');
    await expect(thread).toBeVisible();
    await expect(handle).toBeVisible();
    const width = () => list.evaluate(element => element.getBoundingClientRect().width);
    await expect.poll(width).toBe(256);
    const grip = (await handle.boundingBox())!;
    const x = grip.x + grip.width / 2;
    const y = grip.y + grip.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y, { steps: 8 });
    await page.mouse.up();
    await expect.poll(width).toBe(376);
    await expect(handle).toBeFocused();
    await expect(handle).toHaveAttribute('aria-valuenow', '376');
    await handle.press('ArrowRight');
    await expect.poll(width).toBe(392);
    await handle.press('End');
    await expect.poll(width).toBe(400);
    await handle.press('Home');
    await expect.poll(width).toBe(224);
    await handle.press('ArrowRight');
    await expect.poll(width).toBe(240);
    await expect(thread.getByRole('heading', { name: 'Linh (khách mẫu)' })).toBeVisible();

    await list.getByRole('link', { name: /Linh \(khách mẫu\)/ }).click();
    await expect(page).toHaveURL(/\/inbox\/cv1$/);
    await expect.poll(width).toBe(240);
    await page.reload();
    await expect.poll(width).toBe(240);
    await expect(thread.getByRole('textbox', { name: 'Nội dung trả lời khách' })).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 900 });
    await handle.press('End');
    await expect.poll(width).toBe(400);
    await expect(thread.getByRole('textbox', { name: 'Nội dung trả lời khách' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1280);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(handle).toBeHidden();
    await expect(list).toBeHidden();
    await expect(thread.getByRole('textbox', { name: 'Nội dung trả lời khách' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('desktop Inbox previews the first filtered result and creates a draft only after a click', async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const writes: Array<{ method: string; path: string; action?: string }> = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && path.includes('/conversations/')) {
            writes.push({ method: request.method(), path, action: request.postDataJSON()?.action });
        }
    });

    await page.goto('/s/shop-demo/inbox?q=Minh');
    const thread = page.getByTestId('inbox-thread');
    await expect(thread.getByRole('heading', { name: 'Minh (khách mẫu)' })).toBeVisible();
    await expect(page).toHaveURL(/\/inbox\?q=Minh$/);
    await expect(thread.getByRole('link', { name: 'Mở hội thoại' })).toHaveAttribute('href', '/s/shop-demo/inbox/cv2?q=Minh');
    await expect(thread.getByRole('textbox')).toHaveCount(0);
    await expect(thread.getByRole('button', { name: /Đánh giá|Tiếp quản|Trả lại bot|Giải quyết/ })).toHaveCount(0);

    const search = page.getByPlaceholder('Tìm hội thoại…');
    await search.fill('Linh');
    await search.press('Enter');
    await expect(thread.getByRole('heading', { name: 'Linh (khách mẫu)' })).toBeVisible();
    const draft = page.getByRole('complementary', { name: 'Đơn đang nhập' });
    const create = draft.getByRole('button', { name: 'Tạo đơn', exact: true });
    await expect(create).toBeEnabled();
    expect(writes).toEqual([]);

    await create.click();
    await expect(page).toHaveURL(/\/inbox\/cv1\?q=Linh$/);
    await expect(draft.getByRole('textbox', { name: 'Ghi chú giao hàng' })).toBeEditable();
    await expect(draft.getByRole('status').filter({ hasText: /^Đã lưu$/ })).toBeVisible();
    const writeAccess = { method: 'POST', path: '/api/v2/shops/shop-demo/conversations/cv1/order-draft/access' };
    expect(writes.filter(write => write.method === 'POST')).toEqual([{ ...writeAccess, action: 'open' }]);
    const writesBeforePreview = writes.slice();

    await page.goBack();
    await expect(page).toHaveURL(/\/inbox\?q=Linh$/);
    await expect(draft.getByText('Chỉ xem', { exact: true })).toBeVisible();
    const preview = await draft.evaluate(element => {
        const panel = element.querySelector('[data-ui-density]')!.getBoundingClientRect();
        const subtotal = [...element.querySelectorAll('[data-ui-detail-line]')].at(-1)!.getBoundingClientRect();
        return { height: panel.height, bottomSpace: panel.bottom - subtotal.bottom };
    });
    await info.attach('order-draft-read-only-geometry', { body: JSON.stringify(preview), contentType: 'application/json' });
    await info.attach('order-draft-read-only', { body: await draft.locator('[data-ui-density]').first().screenshot(), contentType: 'image/png' });
    await expect(draft.getByRole('textbox')).toHaveCount(0);
    await expect(draft.getByRole('combobox')).toHaveCount(0);
    await expect(draft.getByRole('button', { name: 'Thêm dòng' })).toHaveCount(0);
    await expect(draft.locator('[data-ui-detail-line]').filter({ hasText: 'Địa chỉ giao hàng' })).toContainText('Chưa chọn');
    await expect(draft.getByText('Chọn sản phẩm và số lượng để tính')).toBeVisible();
    expect(preview.bottomSpace).toBeLessThanOrEqual(16);
    const resume = draft.getByRole('button', { name: 'Tiếp tục chỉnh sửa', exact: true });
    const { width, height } = await resume.evaluate(element => element.getBoundingClientRect().toJSON());
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    expect(writes).toEqual(writesBeforePreview);

    await page.getByRole('link', { name: /Linh \(khách mẫu\)/ }).click();
    await expect(page).toHaveURL(/\/inbox\/cv1\?q=Linh$/);
    await expect(draft.getByRole('textbox', { name: 'Ghi chú giao hàng' })).toBeEditable();
    expect(writes).toEqual([...writesBeforePreview, { ...writeAccess, action: 'renew' }]);
});

type DraftRefreshPage = Window & { draftRefreshReads?: Set<string>; releaseDraftRefresh?: () => void };

test('order draft autosave refresh keeps a visible product selectable', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/s/shop-demo/inbox/cv1');
    const draft = page.getByRole('complementary', { name: 'Đơn đang nhập' });
    await draft.getByRole('button', { name: 'Tạo đơn', exact: true }).click();
    const savedStatus = draft.getByRole('status').filter({ hasText: /^Đã lưu$/ });
    await expect(savedStatus).toBeVisible();
    await draft.getByRole('textbox', { name: 'Tìm sản phẩm hoặc SKU' }).fill('AO-002');
    const product = draft.getByRole('button', { name: 'Áo thun Essential · AO-002', exact: true });
    await expect(product).toBeInViewport();
    await expect(page.getByText('Đang cập nhật dữ liệu…', { exact: true })).toHaveCount(0);
    const point = await product.evaluate(element => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2 };
    });

    await page.evaluate(() => {
        const state = window as DraftRefreshPage;
        const conversationPath = '/api/v2/shops/shop-demo/conversations/cv1';
        const reads = new Set<string>();
        state.draftRefreshReads = reads;
        const held = new Promise<void>(resolve => { state.releaseDraftRefresh = resolve; });
        const fetch = window.fetch.bind(window);
        window.fetch = async (input, init) => {
            const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
            if (init?.method === 'GET' && (pathname === conversationPath || pathname === `${conversationPath}/order-draft`)) {
                reads.add(pathname);
                await held;
            }
            return fetch(input, init);
        };
    });
    const [saved] = await Promise.all([
        page.waitForResponse(response => {
            const request = response.request();
            return request.method() === 'PATCH' && response.url().includes('/conversations/cv1/order-draft/')
                && request.postDataJSON()?.values?.lines?.[0]?.variantId === 'v-p2';
        }),
        (async () => {
            try {
                await draft.getByRole('textbox', { name: 'Số lượng' }).fill('2');
                await expect.poll(() => page.evaluate(() => (window as DraftRefreshPage).draftRefreshReads?.size)).toBe(2);
                // The pointer was aimed before autosave started refreshing the draft and its conversation.
                await page.mouse.click(point.x, point.y);
            } finally {
                await page.evaluate(() => (window as DraftRefreshPage).releaseDraftRefresh?.());
            }
            await expect(draft.getByRole('combobox', { name: 'Sản phẩm 1' })).toContainText('Áo thun Essential · AO-002');
        })(),
    ]);
    expect(saved.status()).toBe(200);
    expect((await saved.json()).data.values.lines).toEqual([{ variantId: 'v-p2', quantity: 1 }]);
    await expect(savedStatus).toBeVisible();
    await expect(draft.getByText(/249\.000/)).toBeVisible();
});

test('a read-only order draft shows saved details and resumes on mobile', async ({ page }) => {
    const note = 'Giao sau 17 giờ.\n' + 'Gọi khách trước khi giao.\n'.repeat(36).trimEnd();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/s/shop-demo/inbox?q=Linh');
    const draft = page.getByRole('complementary', { name: 'Đơn đang nhập' });
    await draft.getByRole('button', { name: 'Tạo đơn', exact: true }).click();
    await expect(page).toHaveURL(/\/inbox\/cv1\?q=Linh$/);
    await draft.getByRole('textbox', { name: 'Tìm sản phẩm hoặc SKU' }).fill('AO-002');
    await draft.getByRole('button', { name: 'Áo thun Essential · AO-002', exact: true }).click();
    await draft.getByRole('textbox', { name: 'Số lượng' }).fill('2');
    await draft.getByRole('combobox', { name: /^Địa chỉ giao hàng/ }).click();
    await page.getByRole('option', { name: 'Địa chỉ giao hàng mẫu', exact: true }).click();
    const saved = page.waitForResponse(response => {
        const request = response.request();
        return request.method() === 'PATCH' && response.url().includes('/order-draft/')
            && request.postDataJSON()?.values?.notes === note;
    });
    await draft.getByRole('textbox', { name: 'Ghi chú giao hàng' }).fill(note);
    const response = await saved;
    expect(response.status()).toBe(200);
    const { data } = await response.json();
    await expect(draft.getByRole('status').filter({ hasText: /^Đã lưu$/ })).toBeVisible();
    await page.goBack();
    await expect(draft.getByText('Chỉ xem', { exact: true })).toBeVisible();
    await expect(draft.getByRole('listitem')).toHaveText('Áo thun Essential · AO-002 · 2');
    await expect(draft.getByText('Kho chính · dữ liệu tổng hợp', { exact: true })).toBeVisible();
    await expect(draft.getByText('Địa chỉ giao hàng mẫu', { exact: true })).toBeVisible();
    await expect(draft.getByText('COD', { exact: true })).toBeVisible();
    await expect(draft.getByText(/498\.000/)).toBeVisible();

    await page.evaluate(id => sessionStorage.removeItem(`botsales.order-draft-tab:${id}`), data.id);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('link', { name: /Linh \(khách mẫu\)/ }).click();
    await page.getByRole('tab', { name: 'Đơn đang nhập', exact: true }).click();
    await expect(draft.getByText('Chỉ xem', { exact: true })).toBeVisible();
    await expect(draft.getByText('Giao sau 17 giờ.', { exact: false })).toBeVisible();
    const subtotal = draft.getByText(/498\.000/);
    await subtotal.scrollIntoViewIfNeeded();
    await expect(subtotal).toBeInViewport();
    expect(await subtotal.evaluate(element => {
        let parent = element.parentElement;
        while (parent && getComputedStyle(parent).overflowY !== 'auto') parent = parent.parentElement;
        return parent?.scrollTop ?? 0;
    })).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    const resumed = page.waitForResponse(result => result.request().method() === 'POST'
        && result.url().endsWith('/order-draft/access') && result.request().postDataJSON()?.action === 'resume');
    await draft.getByRole('button', { name: 'Tiếp tục chỉnh sửa', exact: true }).press('Enter');
    expect((await resumed).status()).toBe(200);
    await expect(draft.getByRole('textbox', { name: 'Số lượng' })).toHaveValue('2');
    await expect(draft.getByRole('textbox', { name: 'Ghi chú giao hàng' })).toHaveValue(note);
    await expect(draft.getByRole('combobox', { name: /^Địa chỉ giao hàng/ })).toContainText('Địa chỉ giao hàng mẫu');
});

type PreviewStream = Window & { publishInboxEvent?: (payload: Record<string, unknown>) => void };

test('realtime can reorder the desktop queue without switching the preview', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
        const state = window as PreviewStream;
        class ControlledStream {
            onmessage?: (event: MessageEvent) => void;
            constructor() {
                state.publishInboxEvent = payload => this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(payload) }));
            }
            close() {}
        }
        Object.defineProperty(window, 'EventSource', { value: ControlledStream });
    });
    const server = await startDemoServer({ runtime: 'dev' });
    try {
        await page.goto(new URL('/s/shop-demo/inbox?status=open', server.url).toString());
        const identity = page.getByTestId('inbox-thread').getByRole('heading').first();
        await expect(identity).toBeVisible();
        const currentName = await identity.textContent();
        const queue = page.getByTestId('inbox-list-pane');
        await page.waitForFunction(() => Boolean((window as PreviewStream).publishInboxEvent));
        await page.evaluate(async () => {
            const { db } = await import('/src/mocks/database.ts');
            const state = window as PreviewStream;
            const template = db.conversations.find((row: { id: string }) => row.id === 'cv1');
            const future = '2030-01-02T00:00:00Z';
            db.conversations.unshift({ ...template, id: 'cv-preview-new', createdAt: future, updatedAt: future, displayName: 'Khách xếp đầu mới' });
            state.publishInboxEvent?.({
                eventId: 'event-inbox-preview-order', type: 'conversation.updated', schemaVersion: 2, shopId: 'shop-demo',
                resourceType: 'conversation', resourceId: 'cv-preview-new', resourceVersion: 1, occurredAt: future, sequence: 1,
            });
        });
        await expect(queue.getByRole('link').first()).toContainText('Khách xếp đầu mới');
        await expect(identity).toHaveText(currentName!);

        const pinnedHref = await queue.locator('[aria-current="true"]').getAttribute('href');
        expect(pinnedHref).toBeTruthy();
        const pinnedId = new URL(pinnedHref!, server.url).pathname.split('/').at(-1);
        await page.evaluate(async id => {
            const { db } = await import('/src/mocks/database.ts');
            const { CSRF, handle } = await import('/src/mocks/service.ts');
            const pinned = db.conversations.find((row: { id: string }) => row.id === id);
            if (!id || !pinned) throw new Error('The pinned conversation is missing from the fixture.');
            // Resolve through the serialized mock command while background reads are still active.
            const result = await handle({ op: 'resolveConversation', path: { shopId: 'shop-demo', conversationId: id },
                headers: { 'x-csrf-token': CSRF, 'if-match': String(pinned.version) } });
            if (result.status !== 202) throw new Error('The pinned conversation was not resolved.');
            (window as PreviewStream).publishInboxEvent?.({
                eventId: 'event-inbox-preview-removal', type: 'conversation.updated', schemaVersion: 2, shopId: 'shop-demo',
                resourceType: 'conversation', resourceId: id, resourceVersion: 2, occurredAt: '2030-01-02T00:00:00Z', sequence: 2,
            });
        }, pinnedId);
        await expect(queue.getByRole('link').filter({ hasText: currentName! })).toHaveCount(0);
        await expect(identity).toHaveText('Khách xếp đầu mới');

        await queue.getByRole('link', { name: /Khách xếp đầu mới/ }).click();
        await expect(page).toHaveURL(/\/inbox\/cv-preview-new\?status=open$/);
        await expect(identity).toHaveText('Khách xếp đầu mới');
    } finally {
        await server.close();
    }
});

test('narrow Inbox starts with the list and keeps the composer and reading area visible', async ({ page }, info) => {
    const measurements = [];
    for (const width of [390, 705]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/s/shop-demo/inbox?q=Hà');
        await expect(page.getByTestId('inbox-thread')).toHaveCount(0);
        await expect(page.getByText('Chọn một cuộc trò chuyện để xem lịch sử, tiếp quản và tạo đơn.')).toBeHidden();
        const filtersToggle = page.getByRole('button', { name: 'Bộ lọc', exact: true });
        const filters = page.getByRole('group', { name: 'Bộ lọc hội thoại' });
        await expect(filtersToggle).toHaveAttribute('aria-expanded', 'false');
        await expect(filters).toBeHidden();
        await filtersToggle.click();
        await expect(filters.getByRole('combobox')).toHaveCount(4);
        await filtersToggle.click();
        await page.getByRole('link', { name: /Hà \(khách mẫu\)/ }).click();
        await expect(page.getByText('Đã hết thời hạn trả lời trên kênh này.')).toBeVisible();
        const reading = page.getByRole('region', { name: 'Lịch sử tin nhắn' });
        await expect(reading).toBeVisible();
        await expect.poll(async () => (await reading.boundingBox())?.height ?? 0).toBeGreaterThan(180);
        const submit = page.getByRole('button', { name: 'Gửi trả lời' });
        await expect(submit).toBeDisabled();
        await expect(submit).toBeInViewport({ ratio: 1 });
        measurements.push({ width, reading: await reading.boundingBox(), reply: await submit.boundingBox() });
        await page.getByRole('tab', { name: 'Đơn đang nhập', exact: true }).click();
        await expect(page.getByRole('tabpanel', { name: 'Đơn đang nhập' }).getByRole('complementary', { name: 'Đơn đang nhập' })).toBeVisible();
        await page.getByRole('tab', { name: 'Tin nhắn', exact: true }).click();
        await expect(page.getByRole('tabpanel', { name: 'Tin nhắn' }).getByRole('region', { name: 'Lịch sử tin nhắn' })).toBeVisible();
    }
    await info.attach('narrow-inbox-geometry', { body: JSON.stringify(measurements), contentType: 'application/json' });
});

test('keyboard Tạo đơn focuses its tab and reports a changed permission to edit', async ({ page }) => {
    await page.setViewportSize({ width: 705, height: 844 });
    await page.addInitScript(() => {
        const original = window.fetch.bind(window);
        window.fetch = async (input, init) => {
            const response = await original(input, init);
            const url = new URL(input instanceof Request ? input.url : input, window.location.href);
            if (url.pathname.endsWith('/conversations/cv1/order-draft') && response.ok) {
                const result = await response.json();
                return Response.json({ ...result, data: { ...result.data, canOpen: false } });
            }
            return response;
        };
    });
    await page.goto('/s/shop-demo/inbox/cv1');
    const create = page.getByTestId('inbox-thread').getByRole('button', { name: 'Tạo đơn', exact: true });
    await create.press('Enter');
    const draftTab = page.getByRole('tab', { name: 'Đơn đang nhập' });
    await expect(draftTab).toBeFocused();
    await expect(draftTab).toHaveAttribute('aria-selected', 'true');
    const draftPane = page.getByRole('tabpanel', { name: 'Đơn đang nhập' });
    await expect(draftPane).toHaveAttribute('id', (await draftTab.getAttribute('aria-controls'))!);
    await expect(draftPane.getByRole('alert')).toHaveText('Chưa thể mở quyền sửa bản đang nhập. Kiểm tra trạng thái hội thoại và thử lại.');
});

test('keyboard order creation from customer details moves focus into the selected draft', async ({ page }) => {
    const tab = page.getByRole('tab', { name: 'Đơn đang nhập' });
    for (const width of [705, 1920]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/s/shop-demo/inbox/cv1');
        if (width === 1920) {
            const layout = page.getByTestId('inbox-conversation-layout');
            await expect.poll(() => layout.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(2);
        }
        await page.getByRole('button', { name: 'Thông tin khách', exact: true }).press('Enter');
        const drawer = page.getByRole('dialog', { name: 'Thông tin khách', exact: true });
        await drawer.getByRole('button', { name: 'Tạo đơn từ hội thoại', exact: true }).press('Enter');
        await expect(drawer).toBeHidden();
        if (width === 705) {
            await expect(tab).toHaveAttribute('aria-selected', 'true');
            await expect(tab).toBeFocused();
        } else {
            await expect(tab).toHaveCount(0);
            await expect(page.getByRole('complementary', { name: 'Đơn đang nhập', exact: true })).toBeFocused();
        }
    }
});

for (const estimateAvailable of [true, false]) {
    test(`draft conversion dialog shows the customer and quantities with estimate ${estimateAvailable ? 'available' : 'unavailable'}`, async ({ page }) => {
        if (!estimateAvailable) await page.addInitScript(() => {
            const original = window.fetch.bind(window);
            window.fetch = (input, init) => {
                const url = new URL(input instanceof Request ? input.url : input, window.location.href);
                if (/\/order-draft\/[^/]+\/estimate$/.test(url.pathname)) return Promise.resolve(new Response(null, { status: 503 }));
                return original(input, init);
            };
        });
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/s/shop-demo/inbox/cv1');
        const draft = page.getByRole('complementary', { name: 'Đơn đang nhập' });
        const create = draft.getByRole('button', { name: 'Tạo đơn', exact: true });
        await create.click();
        await expect(draft.getByRole('status').filter({ hasText: /^Đã lưu$/ })).toBeVisible();
        const productSearch = draft.getByRole('textbox', { name: 'Tìm sản phẩm hoặc SKU' });
        const [products] = await Promise.all([
            page.waitForResponse(response => {
                const url = new URL(response.url());
                return response.request().method() === 'GET' && url.pathname === '/api/v2/shops/shop-demo/products' && url.searchParams.get('q') === 'AO-002';
            }, { timeout: 15_000 }),
            productSearch.fill('AO-002'),
        ]);
        expect(products.status()).toBe(200);
        await expect(productSearch).toHaveValue('AO-002');
        const product = draft.getByRole('button', { name: 'Áo thun Essential · AO-002', exact: true });
        await expect(product).toBeEnabled();
        await product.click();
        await draft.getByRole('textbox', { name: 'Số lượng' }).fill('2');
        if (estimateAvailable) {
            const subtotal = draft.locator('[data-ui-detail-line]').filter({ hasText: 'Tạm tính tiền hàng' });
            await expect(subtotal).toContainText('498.000');
        }
        await create.click();
        const dialog = page.getByRole('dialog', { name: 'Xác nhận tạo đơn' });
        await expect(dialog.getByText('Linh (khách mẫu)', { exact: true })).toBeVisible();
        await expect(dialog.getByRole('listitem')).toHaveText('Áo thun Essential · AO-002 · 2');
        await expect(dialog.getByText(estimateAvailable ? /498\.000/ : 'Chưa có dự toán')).toBeVisible();
        await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(create).toBeFocused();
    });
}
