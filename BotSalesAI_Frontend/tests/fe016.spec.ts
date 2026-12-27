import { createGotoDemo, setDemoControl } from './session/demo-controls';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';

let demoUrl = '';
let closeDemo: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
    const server = await startDemoServer({ runtime: 'dev' });
    demoUrl = server.url;
    closeDemo = server.close;
});

test.afterAll(async () => closeDemo?.());

const gotoDemo = createGotoDemo(() => demoUrl);

async function expectComposerActionBesideSubmit(action: Locator, width: number) {
    // Read both positions in one layout snapshot while the inbox reflows after a resize.
    await expect.poll(() => action.evaluate(element => {
        const control = element.getBoundingClientRect();
        const submit = element.closest('form')?.querySelector('button[type="submit"]')?.getBoundingClientRect();
        return {
            pageWidth: document.documentElement.scrollWidth,
            aligned: !!submit && Math.abs(control.y + control.height / 2 - submit.y - submit.height / 2) < 1,
            touchTargets: !!submit && Math.min(control.width, control.height, submit.width, submit.height) >= 44,
        };
    })).toEqual({ pageWidth: width, aligned: true, touchTargets: true });
}

async function openCustomerDetails(page: Page) {
    await page.getByRole('button', { name: 'Thông tin khách', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Thông tin khách', exact: true });
    await expect(drawer).toBeVisible();
    return drawer;
}

async function openSalesPreview(page: Page) {
    const details = await openCustomerDetails(page);
    await details.getByRole('button', { name: 'Luồng tư vấn mẫu', exact: true }).click();
    const preview = page.getByRole('dialog', { name: 'Luồng tư vấn mẫu', exact: true });
    await expect(preview).toBeVisible();
    return preview;
}

async function seedInboxCursorFixture(page: import('@playwright/test').Page, newestFirst = false) {
    await gotoDemo(page, '/s/shop-demo/inbox');
    await expect(page.getByRole('heading', { name: 'Hộp thư khách hàng', exact: true })).toBeVisible();
    return page.evaluate(async (newestFirst) => {
        const { db } = await import('/src/mocks/database.ts');
        const conversation = db.conversations.find(item => item.shopId === 'shop-demo');
        const message = db.messages.find(item => item.shopId === 'shop-demo');
        if (!conversation || !message) throw new Error('Inbox seed templates are missing.');
        const conversationCount = 45;
        const messageCount = 105;
        const targetConversationId = 'ui002-conversation-41';
        const conversations = Array.from({ length: conversationCount }, (_, index) => {
            const number = String(index + 1).padStart(2, '0');
            return {
                ...structuredClone(conversation),
                id: `ui002-conversation-${number}`,
                shopId: 'shop-demo',
                displayName: `UI002 Conversation ${number}`,
                mode: 'human',
                assignedUserId: 'user-demo',
                lastMessagePreview: `UI002 message ${messageCount}`,
                unreadCount: 0,
            };
        });
        const messages = Array.from({ length: messageCount }, (_, index) => ({
            ...structuredClone(message),
            id: `ui002-message-${String(index + 1).padStart(3, '0')}`,
            shopId: 'shop-demo',
            conversationId: targetConversationId,
            text: `UI002 message ${index + 1}`,
            createdAt: new Date(Date.parse('2026-09-29T10:00:00Z') + index * 1000).toISOString(),
        }));
        db.conversations = db.conversations.filter(item => item.shopId !== 'shop-demo' || item.id === conversation.id).concat(conversations);
        db.messages = db.messages.filter(item => item.shopId !== 'shop-demo').concat(newestFirst ? messages.reverse() : messages);
        return {
            conversationCount,
            messageCount,
            targetConversationId,
            seededConversationCount: db.conversations.filter(item => item.shopId === 'shop-demo' && item.id.startsWith('ui002-conversation-')).length,
        };
    }, newestFirst);
}

test('UI015 inbox stays within narrow viewports without demo controls', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');

    await expect(page.locator('header').getByText(/^(?:Demo|Dữ liệu mô phỏng)$/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Công cụ demo/i })).toHaveCount(0);

    const composer = page.getByRole('textbox', { name: 'Nội dung trả lời khách' });
    await expect(composer).toBeVisible();
    await expect(page.getByRole('link', { name: 'Danh sách hội thoại' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thông tin khách' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const width of [320, 390, 768, 1279, 1280, 1440, 1680]) {
        await page.setViewportSize({ width, height: 844 });
        const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(documentWidth, `document overflow at ${width}px`).toBeLessThanOrEqual(width);
        await expect(composer).toBeVisible();
        const list = page.getByTestId('inbox-list-pane');
        if (width < 1280) await expect(list).toBeHidden();
        else await expect(list).toBeVisible();
    }
});

test('FE016 conversation fills desktop height and keeps its composer usable', async ({ page }, info) => {
    await page.setViewportSize({ width: 1440, height: 768 });
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');

    const thread = page.getByTestId('inbox-thread');
    const sendReply = thread.getByRole('button', { name: 'Gửi trả lời' });
    const main = page.locator('#main-content');
    await thread.getByTestId('inbox-message-bubble').first().waitFor();
    await expect(thread.getByRole('textbox', { name: 'Nội dung trả lời khách' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    for (const height of [768, 1120]) {
        await page.setViewportSize({ width: 1440, height });
        const layout = await page.evaluate(() => {
            const bottom = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().bottom;
            const footer = document.querySelector('footer')!;
            const main = document.querySelector('main')!;
            return {
                listBottom: bottom('[data-testid="inbox-list-pane"]'),
                threadBottom: bottom('[data-testid="inbox-thread"]'),
                composerBottom: bottom('[data-testid="inbox-thread"] form'),
                footerTop: footer.getBoundingClientRect().top,
                footerBottom: footer.getBoundingClientRect().bottom,
                pageInset: parseFloat(getComputedStyle(main).paddingBottom),
                documentHeight: document.documentElement.scrollHeight,
            };
        });
        expect(layout.listBottom).toBeCloseTo(layout.threadBottom, 0);
        expect(layout.footerTop - layout.threadBottom).toBeCloseTo(layout.pageInset, 0);
        expect(layout.footerBottom).toBeCloseTo(height, 0);
        expect(layout.documentHeight).toBe(height);
        expect(layout.composerBottom).toBeLessThanOrEqual(layout.threadBottom + 1);
        await expect(sendReply).toBeInViewport({ ratio: 1 });
    }

    await page.setViewportSize({ width: 1440, height: 620 });
    await main.press('End');
    await expect.poll(() => main.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    await expect(sendReply).toBeInViewport({ ratio: 1 });

    await page.setViewportSize({ width: 1600, height: 900 });
    await thread.getByRole('checkbox', { name: 'Ghi chú nội bộ (không gửi khách)', exact: true }).check();
    const draft = thread.getByRole('textbox', { name: 'Ghi chú cho nhóm' });
    const value = Array.from({ length: 9 }, (_, index) => `Dòng nháp ${index + 1}`).join('\n');
    await draft.fill(value);
    await page.evaluate(() => {
        for (const element of document.querySelectorAll<HTMLElement>('main *')) {
            element.dataset.originalFontSize = String(Number.parseFloat(getComputedStyle(element).fontSize));
        }
        for (const element of document.querySelectorAll<HTMLElement>('main [data-original-font-size]')) {
            element.style.fontSize = `${Number(element.dataset.originalFontSize) * 2}px`;
        }
    });
    await page.evaluate(() => document.fonts.ready.then(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
    const enlarged = await page.evaluate(() => {
        const thread = document.querySelector<HTMLElement>('[data-testid="inbox-thread"]')!;
        const messages = document.querySelector<HTMLElement>('[data-testid="inbox-message-list"]')!;
        const composer = thread.querySelector<HTMLElement>('form')!;
        const style = getComputedStyle(messages);
        const message = messages.querySelector('[data-testid="inbox-message-bubble"] p')!;
        return { threadBottom: thread.getBoundingClientRect().bottom, composerBottom: composer.getBoundingClientRect().bottom,
            messageContentHeight: messages.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom),
            messageLineHeight: Number.parseFloat(getComputedStyle(message).lineHeight),
            messageBottom: messages.getBoundingClientRect().bottom, composerTop: composer.getBoundingClientRect().top };
    });
    expect(enlarged.composerBottom).toBeLessThanOrEqual(enlarged.threadBottom + 1);
    expect(enlarged.messageBottom).toBeLessThanOrEqual(enlarged.composerTop + 1);
    expect(enlarged.messageContentHeight).toBeGreaterThanOrEqual(enlarged.messageLineHeight);
    await expect(draft).toHaveValue(value);
    const submit = thread.getByRole('button', { name: 'Lưu ghi chú', exact: true });
    const boundedComposer = await thread.evaluate(element => {
        const form = element.querySelector('form')!;
        const body = form.querySelector('[data-testid="inbox-composer-body"]')!;
        const button = form.querySelector('button[type="submit"]')!;
        const textarea = form.querySelector('textarea:not([aria-hidden="true"])')!;
        const describe = (node: Element) => {
            const rect = node.getBoundingClientRect();
            return { top: rect.top, bottom: rect.bottom };
        };
        return { form: describe(form), body: describe(body), button: describe(button),
            bodyHeight: body.clientHeight, bodyOverflow: getComputedStyle(body).overflowY,
            lineHeight: Number.parseFloat(getComputedStyle(textarea).lineHeight) };
    });
    expect(boundedComposer.bodyOverflow).toBe('auto');
    expect(boundedComposer.bodyHeight).toBeGreaterThanOrEqual(boundedComposer.lineHeight);
    expect(boundedComposer.body.bottom).toBeLessThanOrEqual(boundedComposer.button.top);
    expect(boundedComposer.button.bottom).toBeLessThanOrEqual(boundedComposer.form.bottom + 1);
    await draft.focus();
    await draft.press('Tab');
    const internalMode = thread.getByRole('checkbox', { name: 'Ghi chú nội bộ (không gửi khách)', exact: true });
    await expect(internalMode).toBeFocused();
    await internalMode.press('Tab');
    await expect(submit).toBeFocused();
    await info.attach('enlarged-composer-focus', { body: JSON.stringify(await thread.evaluate(element => {
        const form = element.querySelector('form')!;
        const button = form.querySelector('button[type="submit"]')!;
        const describe = (node: Element) => {
            const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
            return { y: rect.y, bottom: rect.bottom, height: rect.height, clientHeight: node.clientHeight,
                scrollHeight: node.scrollHeight, scrollTop: node.scrollTop, overflow: style.overflow, flex: style.flex };
        };
        return { thread: describe(element), form: describe(form), button: describe(button) };
    })), contentType: 'application/json' });
    await expect.poll(async () => {
        const reachable = await submit.boundingBox();
        const form = await thread.locator('form').boundingBox();
        return reachable!.y + reachable!.height - form!.y - form!.height;
    }).toBeLessThanOrEqual(1);
    expect(await submit.evaluate(button => {
        const rect = button.getBoundingClientRect();
        return document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest('button') === button;
    })).toBe(true);
    await submit.press('Shift+Tab');
    await expect(internalMode).toBeFocused();
    await internalMode.press('Shift+Tab');
    await expect(draft).toBeFocused();
    await expect(draft).toHaveValue(value);
    await draft.fill('');
});

test('FE016 two-pane workspace opens customer and sales views with keyboard and preserves the draft', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    const trigger = page.getByRole('button', { name: 'Thông tin khách', exact: true });
    const draft = page.getByRole('textbox', { name: 'Nội dung trả lời khách' });
    await draft.fill('Bản nháp đang xử lý');
    const thread = page.getByTestId('inbox-thread');
    const chatWidth = (await thread.boundingBox())!.width;
    await trigger.press('Enter');
    const customer = page.getByRole('dialog', { name: 'Thông tin khách', exact: true });
    const sales = page.getByRole('dialog', { name: 'Luồng tư vấn mẫu', exact: true });
    const salesTrigger = customer.getByRole('button', { name: 'Luồng tư vấn mẫu', exact: true });
    await expect(customer).toHaveCSS('width', '420px');
    await expect.poll(() => customer.evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
    for (const key of ['Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        await expect.poll(() => customer.evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
    }
    await customer.getByRole('link', { name: 'Hồ sơ khách' }).click();
    const draftGuard = page.getByRole('dialog', { name: 'Rời màn hình chưa lưu?' });
    await expect(draftGuard).toBeVisible();
    await draftGuard.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }).click();
    await expect(draftGuard).toBeHidden();
    await expect(page).toHaveURL(/\/inbox\/cv1$/);
    await salesTrigger.click();
    await expect(sales).toHaveCSS('width', '640px');
    await expect(sales.getByRole('heading', { name: 'Luồng tư vấn mẫu', exact: true })).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await sales.getByRole('button', { name: 'Về thông tin khách' }).click();
    await expect(salesTrigger).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(customer).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(draft).toHaveValue('Bản nháp đang xử lý');
    expect((await thread.boundingBox())!.width).toBe(chatWidth);

    await openCustomerDetails(page);
    await page.setViewportSize({ width: 390, height: 480 });
    await expect(customer).toHaveCSS('width', '390px');
    const body = customer.getByRole('region', { name: 'Chi tiết khách hàng' });
    await body.press('End');
    await expect.poll(() => body.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    await expect(customer.getByRole('heading', { name: 'Thông tin khách' })).toBeInViewport({ ratio: 1 });
    await customer.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(trigger).toBeFocused();
    await expect(draft).toHaveValue('Bản nháp đang xử lý');
    await draft.fill('');
});

test('FE016 expired reply keeps chat space and records only the authorized internal note', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (request.method() === 'POST' && path.includes('/conversations/')) writes.push(path);
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoDemo(page, '/s/shop-demo/inbox/cv4');
    const thread = page.getByTestId('inbox-thread');
    await expect(thread.getByRole('alert').filter({ hasText: 'Đã hết thời hạn trả lời trên kênh này.' })).toBeVisible();
    const history = thread.getByRole('region', { name: 'Lịch sử tin nhắn' });
    await expect(history.getByText('Mình sẽ nhắn lại sau nhé.')).toBeVisible();
    expect((await thread.boundingBox())!.width).toBeGreaterThanOrEqual(700);
    expect((await history.boundingBox())!.height).toBeGreaterThanOrEqual(240);
    const message = 'Nhắc nhóm kiểm tra lại vào ca sau.';
    await thread.getByRole('textbox', { name: 'Nội dung trả lời khách' }).fill(message);
    await expect(thread.getByRole('button', { name: 'Gửi trả lời' })).toBeDisabled();
    await thread.locator('form').evaluate(form => (form as HTMLFormElement).requestSubmit());
    await expect(thread.getByRole('button', { name: 'Đính kèm' })).toBeDisabled();
    await thread.getByRole('checkbox', { name: 'Ghi chú nội bộ (không gửi khách)' }).check();
    await expect(thread.getByRole('textbox', { name: 'Ghi chú cho nhóm' })).toHaveValue(message);
    await thread.getByRole('button', { name: 'Lưu ghi chú' }).click();
    await expect(history.getByText(message, { exact: true })).toBeVisible();
    expect(writes).toEqual(['/api/v2/shops/shop-demo/conversations/cv4/notes']);
});

test('FE016 drawer keeps the selected assignee and submits the assignment once', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    let assignments = 0;
    const assignmentPath = '/api/v2/shops/shop-demo/conversations/cv1/assign';
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname === assignmentPath) assignments += 1;
    });
    const drawer = await openCustomerDetails(page);
    const assignee = drawer.getByRole('combobox', { name: /Giao cho nhân viên/ });
    await assignee.click();
    const name = 'Chủ shop (mẫu)';
    const option = page.getByRole('option', { name, exact: true });
    await expect(option).toBeVisible();
    await option.click();
    await drawer.getByRole('button', { name: 'Đóng', exact: true }).click();
    await openCustomerDetails(page);
    await expect(assignee).toHaveText(name);
    const write = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === assignmentPath);
    await drawer.getByRole('button', { name: 'Phân công', exact: true }).click();
    const response = await write;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON()).toMatchObject({ userId: 'user-demo', expectedVersion: expect.any(Number) });
    await expect(drawer.getByText('Jokertrader · tài khoản mẫu', { exact: true })).toBeVisible();
    expect(assignments).toBe(1);
});

test('FE016.AC01 inbox filters call canonical query fields and remain bookmarked through conversation details', async ({ page }) => {
    const responseWait = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('mode') === 'human';
    });
    await gotoDemo(page, '/s/shop-demo/inbox?q=Minh&status=open&mode=human&channelId=fb-01&assignedUserId=user-demo');
    const response = await responseWait;
    const url = new URL(response.url());
    expect(url.searchParams.get('q')).toBe('Minh');
    expect(url.searchParams.get('status')).toBe('open');
    expect(url.searchParams.get('channelId')).toBe('fb-01');
    expect(url.searchParams.get('assignedUserId')).toBe('user-demo');
    expect((await response.json()).data.map((conversation: { id: string }) => conversation.id)).toEqual(['cv2']);
    await expect(page.getByRole('link', { name: /Minh \(khách mẫu\)/ })).toBeVisible();

    const statusFilter = page.locator('[aria-label="Bộ lọc hội thoại"]').getByRole('combobox').first();
    await statusFilter.click();
    await page.getByRole('option', { name: 'Đã giải quyết', exact: true }).click();
    await expect(page).toHaveURL(/status=resolved/);
    await expect(page.getByText('Chưa có hội thoại phù hợp.')).toBeVisible();

    await statusFilter.click();
    await page.getByRole('option', { name: 'Đang mở', exact: true }).click();
    await page.getByRole('link', { name: /Minh \(khách mẫu\)/ }).click();
    await expect(page).toHaveURL(/q=Minh.*status=open.*mode=human.*channelId=fb-01.*assignedUserId=user-demo/);
    await expect(page.getByRole('heading', { name: 'Minh (khách mẫu)' })).toBeVisible();
});

test('Shared consolidation Inbox preserves selected filters and composer draft through metadata pending error empty and recovery', async ({ page }, info) => {
    await page.addInitScript(() => {
        const state = window as unknown as { sharedSource: EventSource; sharedSequence?: number };
        const Original = window.EventSource;
        window.EventSource = class extends Original {
            constructor(url: string | URL, options?: EventSourceInit) {
                super(url, options); state.sharedSource = this;
                this.addEventListener('message', event => { try { state.sharedSequence = JSON.parse(event.data).sequence; } catch { /* Other suites own malformed events. */ } });
            }
        };
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await gotoDemo(page, '/s/shop-demo/inbox/cv1?status=open&channelId=fb-01&assignedUserId=user-demo');
    const draft = page.getByRole('textbox', { name: 'Nội dung trả lời khách', exact: true });
    await expect(draft).toBeVisible(); await draft.fill('Bản nháp giữ nguyên khi metadata thay đổi');
    const fixtureUrl = '/@fs/' + path.resolve('tests/design/shared-consolidation-fixture.ts').replaceAll('\\', '/');
    await page.evaluate(async url => { (await import(/* @vite-ignore */ url)).installMetadataBranches(); }, fixtureUrl);
    const results = [];
    for (const mode of ['pending', 'error', 'empty', 'normal'] as const) {
        const before = await page.evaluate(async url => (await import(/* @vite-ignore */ url)).metadataState().reads, fixtureUrl);
        const received = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/conversations/metadata'));
        await page.evaluate(async ({ url, mode }) => {
            (await import(/* @vite-ignore */ url)).setMetadataMode(mode);
            const state = window as unknown as { sharedSource: EventSource; sharedSequence?: number };
            state.sharedSource.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ eventId: crypto.randomUUID(), type: 'resync.required', schemaVersion: 2, shopId: 'shop-demo', resourceType: 'shop', resourceId: 'shop-demo', resourceVersion: 0, occurredAt: '2030-01-01T00:00:00Z', sequence: (state.sharedSequence ?? 0) + 1 }) }));
        }, { url: fixtureUrl, mode });
        await expect.poll(() => page.evaluate(async url => (await import(/* @vite-ignore */ url)).metadataState().reads, fixtureUrl)).toBeGreaterThan(before);
        if (mode === 'pending') {
            await expect.poll(() => page.evaluate(async url => (await import(/* @vite-ignore */ url)).metadataState().pending, fixtureUrl)).toBe(true);
            await expect(draft).toHaveValue('Bản nháp giữ nguyên khi metadata thay đổi');
            await page.evaluate(async url => (await import(/* @vite-ignore */ url)).finishMetadata(), fixtureUrl);
        }
        const response = await received;
        expect(response.status()).toBe(mode === 'error' ? 422 : 200);
        const payload = await response.json();
        if (mode === 'empty') expect(payload.data).toEqual({ channels: [], assignees: [] });
        if (mode === 'normal' || mode === 'pending') expect(payload.data.channels.length).toBeGreaterThan(0);
        await page.waitForFunction(() => !document.querySelector('main .MuiCircularProgress-root, main .MuiLinearProgress-root'));
        await expect(draft).toHaveValue('Bản nháp giữ nguyên khi metadata thay đổi');
        expect(new URL(page.url()).searchParams.get('channelId')).toBe('fb-01');
        expect(new URL(page.url()).searchParams.get('assignedUserId')).toBe('user-demo');
        results.push({ mode, responseStatus: response.status(), data: payload, draftPreserved: true, selectedKeysPreserved: true });
    }
    const filterToggle = page.getByRole('button', { name: 'Bộ lọc', exact: true });
    await expect(filterToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText(/^Đang lọc · /)).toContainText('Đang mở');
    await filterToggle.click();
    const filters = page.getByRole('group', { name: 'Bộ lọc hội thoại', exact: true });
    const status = filters.getByRole('combobox', { name: /^Trạng thái(?: |$)/ });
    await expect(status).toHaveText('Trạng thái · Đang mở');
    await expect(filters.getByRole('combobox', { name: 'Nhân viên', exact: true })).toHaveText('Nhân viên · Chủ shop (mẫu)');
    const search = page.getByRole('textbox', { name: 'Tìm kiếm', exact: true });
    await expect(search).toHaveValue('');
    await search.fill('Linh'); await expect(search).toHaveValue('Linh');
    await status.focus(); await status.press('Enter');
    await page.getByRole('option', { name: 'Tất cả', exact: true }).press('Enter');
    expect(new URL(page.url()).searchParams.has('status')).toBe(false);
    await expect(status).toBeFocused();
    await expect(search).toHaveValue('Linh');
    await search.press('Enter');
    await expect(page).toHaveURL(url => url.searchParams.get('q') === 'Linh');
    await page.getByRole('button', { name: 'Xóa tìm kiếm', exact: true }).click();
    await expect(page).toHaveURL(url => !url.searchParams.has('q')
        && url.searchParams.get('channelId') === 'fb-01'
        && url.searchParams.get('assignedUserId') === 'user-demo');
    await filterToggle.click();
    await expect(filterToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(filters).toBeHidden();
    await expect(draft).toHaveValue('Bản nháp giữ nguyên khi metadata thay đổi');
    await info.attach('metadata-draft-branches', { body: JSON.stringify(results), contentType: 'application/json' });
    await draft.fill('');
});

test('FE016.AC01 list cursor is isolated from message cursor and restored on back navigation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const listWait = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('cursor') === 'cv1';
    });
    await gotoDemo(page, '/s/shop-demo/inbox?cursor=cv1');
    const listResponse = await listWait;
    expect((await listResponse.json()).data.map((conversation: { id: string }) => conversation.id)).not.toContain('cv1');
    const messageWait = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/messages'));
    await page.getByRole('link', { name: /Minh \(khách mẫu\)/ }).click();
    await expect(page).toHaveURL(/listCursor=cv1/);
    const messageResponse = await messageWait;
    expect(new URL(messageResponse.url()).searchParams.has('cursor')).toBe(false);

    await page.getByRole('link', { name: 'Danh sách hội thoại' }).click();
    await expect(page).toHaveURL(/cursor=cv1/);
});

test('UI002 inbox list and message cursors stay independent through paging, conversation switch and shop change', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    const requests: Array<{ shopId: string; resource: string; conversationId: string | null; cursor: string | null }> = [];
    const invalidCursorResponses: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET') return;
        const url = new URL(request.url());
        const match = url.pathname.match(/\/shops\/([^/]+)\/(conversations(?:\/([^/]+)\/messages)?)$/);
        if (match) requests.push({ shopId: match[1] || '', resource: match[2] || '', conversationId: match[3] || null, cursor: url.searchParams.get('cursor') });
    });
    page.on('response', response => {
        if (response.status() === 422 && /\/(conversations|messages)(\/|\?|$)/.test(new URL(response.url()).pathname)) {
            invalidCursorResponses.push(`${response.status()} ${response.url()}`);
        }
    });

    const fixture = await seedInboxCursorFixture(page);
    expect(fixture.seededConversationCount).toBe(fixture.conversationCount);
    await expect(page.getByRole('textbox', { name: 'Tìm kiếm' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('UI002');
    const firstListResponse = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('q') === 'UI002' && !url.searchParams.has('cursor');
    });
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    const firstList = await firstListResponse;
    expect(firstList.status()).toBe(200);
    expect((await firstList.json()).page.total).toBe(fixture.conversationCount);
    await expect(page.getByRole('button', { name: 'Trang tiếp', exact: true })).toBeEnabled();

    const secondListResponse = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('cursor') === 'ui002-conversation-40';
    });
    const firstMessageResponse = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith(`/${fixture.targetConversationId}/messages`));
    await page.getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await secondListResponse).status()).toBe(200);
    await expect(page.getByRole('link', { name: /UI002 Conversation 41/ })).toBeVisible();
    const history = page.getByTestId('inbox-message-list');
    await expect(history.getByRole('button', { name: 'Trang tiếp', exact: true })).toHaveCount(0);
    await test.info().attach('ui002-conversation-page-2.png', { body: await page.screenshot(), contentType: 'image/png' });

    await page.getByRole('link', { name: /UI002 Conversation 41/ }).click();
    await expect(page).toHaveURL(/listCursor=ui002-conversation-40/);
    expect(new URL(page.url()).searchParams.has('cursor')).toBe(false);
    expect((await firstMessageResponse).status()).toBe(200);
    await expect(history.getByText('UI002 message 100', { exact: true })).toBeVisible();
    const pageTwoConversation = page.getByRole('listitem').filter({ hasText: 'UI002 Conversation 41' });
    await expect(pageTwoConversation).toBeVisible();
    const firstPageRequest = requests.find(request => request.shopId === 'shop-demo' && request.resource === 'conversations' && request.cursor === 'ui002-conversation-40');
    expect(firstPageRequest).toBeDefined();

    const requestCountBeforeMessagePaging = requests.length;
    const messagePageTwoResponse = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith(`/${fixture.targetConversationId}/messages`) && new URL(response.url()).searchParams.get('cursor') === 'ui002-message-100');
    await page.getByTestId('inbox-message-list').getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await messagePageTwoResponse).status()).toBe(200);
    await expect(page).toHaveURL(/listCursor=ui002-conversation-40.*cursor=ui002-message-100|cursor=ui002-message-100.*listCursor=ui002-conversation-40/);
    expect(requests.slice(requestCountBeforeMessagePaging).filter(request => request.shopId === 'shop-demo' && request.resource === 'conversations')).toEqual([]);
    await expect(page.getByTestId('inbox-message-list')).toContainText('UI002 message 105');
    expect(invalidCursorResponses).toEqual([]);
    await test.info().attach('ui002-message-page-2.png', { body: await page.screenshot(), contentType: 'image/png' });

    const nextConversationMessageResponse = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/ui002-conversation-42/messages'));
    await page.getByRole('link', { name: /UI002 Conversation 42/ }).click();
    await expect(page).toHaveURL(/listCursor=ui002-conversation-40/);
    expect(new URL(page.url()).searchParams.has('cursor')).toBe(false);
    expect((await nextConversationMessageResponse).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'UI002 Conversation 42', exact: true })).toBeVisible();
    expect(invalidCursorResponses).toEqual([]);

    await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: /Joker Studio/ }).click();
    await expect(page.getByRole('heading', { name: 'Chọn cửa hàng', exact: true })).toBeVisible();
    await page.locator('a[href="/s/shop-second/overview"]').click();
    const beforeOtherShopDetail = requests.length;
    const secondShopMessages = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/shop-second/conversations/b-cv1/messages');
    });
    await page.getByRole('link', { name: 'Hộp thư khách hàng', exact: true }).click();
    await expect(page.getByRole('link', { name: /Linh \(khách mẫu\)/ })).toBeVisible();
    await page.getByRole('link', { name: /Linh \(khách mẫu\)/ }).click();
    expect((await secondShopMessages).status()).toBe(200);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const secondShopDetails = await openCustomerDetails(page);
    await expect(secondShopDetails).toContainText('Mã hội thoại · b-cv1');
    await expect(secondShopDetails.getByRole('link', { name: 'Hồ sơ khách' })).toHaveAttribute('href', /\/s\/shop-second\/customers\//);
    expect(requests.slice(beforeOtherShopDetail).filter(request => request.shopId === 'shop-second').every(request => request.cursor === null)).toBe(true);
    await expect(page.getByText(/UI002 message/)).toHaveCount(0);
    expect(invalidCursorResponses).toEqual([]);
    await test.info().attach('ui002-shop-scope-requests.json', {
        body: JSON.stringify({ fixture, requests, invalidCursorResponses, assertions: ['45 conversations paged independently from 105 messages', 'list cursor retained through message page and conversation change', 'shop-second Inbox has no shop-demo cursor or data'] }, null, 2),
        contentType: 'application/json',
    });
});

test('SC-036 prepends older messages without moving the reading position or announcing them as new', async ({ page }, info) => {
    await page.setViewportSize({ width: info.project.name === 'firefox' ? 390 : 1440, height: 900 });
    await seedInboxCursorFixture(page, true);
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('UI002 Conversation 41');
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await page.getByRole('link', { name: /UI002 Conversation 41/ }).click();
    await expect(page).toHaveURL(/\/inbox\/ui002-conversation-41(?:\?|$)/);
    await expect(page.getByRole('button', { name: 'Thông tin khách', exact: true })).toBeVisible();
    const messages = page.getByTestId('inbox-message-list');
    let anchor = messages.getByText('UI002 message 6', { exact: true });
    await expect(messages.getByTestId('inbox-message-bubble')).toHaveCount(100);
    const older = messages.getByRole('button', { name: 'Tải tin cũ hơn', exact: true });
    await expect(older).toBeVisible();
    await older.scrollIntoViewIfNeeded();
    const position = () => anchor.evaluate(element => element.getBoundingClientRect().top
        - element.closest('[data-testid="inbox-message-list"]')!.getBoundingClientRect().top);
    let before = await position();
    const details = await openCustomerDetails(page);
    await details.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(details).toBeHidden();
    expect(Math.abs(await position() - before)).toBeLessThanOrEqual(1);
    if (info.project.name === 'firefox') {
        await page.evaluate(async () => {
            const { setOperationDelay } = await import('/src/mocks/service.ts');
            setOperationDelay('listMessages', 1500);
        });
    }
    const response = page.waitForResponse(reply => {
        const url = new URL(reply.url());
        return url.pathname.endsWith('/ui002-conversation-41/messages') && url.searchParams.get('cursor') === 'ui002-message-006';
    });
    await older.focus();
    await older.press('Enter');
    if (info.project.name === 'firefox') {
        await expect(older).toBeDisabled();
        anchor = messages.getByText('UI002 message 12', { exact: true });
        await anchor.evaluate(element => {
            const region = element.closest<HTMLElement>('[data-testid="inbox-message-list"]')!;
            region.scrollTop += element.getBoundingClientRect().top - region.getBoundingClientRect().top - 45;
            region.dispatchEvent(new Event('scroll', { bubbles: true }));
        });
        before = await position();
    }
    expect((await response).status()).toBe(200);
    await expect(messages.getByTestId('inbox-message-bubble')).toHaveCount(105);
    await expect(messages.getByText('UI002 message 1', { exact: true })).toHaveCount(1);
    await expect(messages.getByText('UI002 message 105', { exact: true })).toHaveCount(1);
    expect(Math.abs(await position() - before)).toBeLessThanOrEqual(1);
    expect(new URL(page.url()).searchParams.has('cursor')).toBe(false);
    await expect(page.getByRole('button', { name: 'Có tin nhắn mới', exact: true })).toHaveCount(0);
    await expect(messages).toBeFocused();
});

test('UI002 mobile keeps the list page while messages page and Back restores it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedInboxCursorFixture(page);
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('UI002');
    const firstList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('q') === 'UI002' && !url.searchParams.has('cursor');
    });
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    expect((await firstList).status()).toBe(200);

    const pageTwoList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('cursor') === 'ui002-conversation-40';
    });
    await page.getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await pageTwoList).status()).toBe(200);
    await page.getByRole('link', { name: /UI002 Conversation 41/ }).click();
    await expect(page).toHaveURL(/listCursor=ui002-conversation-40/);
    await expect(page.getByRole('heading', { name: 'UI002 Conversation 41', exact: true })).toBeVisible();

    const draft = 'Bản nháp giữ nguyên khi chuyển trang tin nhắn.';
    const composer = page.getByRole('textbox', { name: 'Nội dung trả lời khách' });
    await composer.fill(draft);
    const pageTwoMessages = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/ui002-conversation-41/messages') && url.searchParams.get('cursor') === 'ui002-message-100';
    });
    await page.getByTestId('inbox-message-list').getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await pageTwoMessages).status()).toBe(200);
    await expect(page).toHaveURL(/listCursor=ui002-conversation-40.*cursor=ui002-message-100|cursor=ui002-message-100.*listCursor=ui002-conversation-40/);
    await expect(composer).toHaveValue(draft);

    await page.getByRole('link', { name: 'Danh sách hội thoại' }).click();
    const leaveDraft = page.getByRole('dialog', { name: 'Rời màn hình chưa lưu?' });
    await expect(leaveDraft).toBeVisible();
    await leaveDraft.getByRole('button', { name: 'Rời màn hình', exact: true }).click();
    await expect(page).toHaveURL(/cursor=ui002-conversation-40/);
    const url = new URL(page.url());
    expect(url.searchParams.get('cursor')).toBe('ui002-conversation-40');
    expect(url.searchParams.has('listCursor')).toBe(false);
    await expect(page.getByRole('link', { name: /UI002 Conversation 41/ })).toBeVisible();
});

test('UI002 Inbox search resets only the list cursor while a message page is open', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    const invalidCursorResponses: string[] = [];
    const requests: Array<{ path: string; cursor: string | null; q: string | null }> = [];
    page.on('request', request => {
        if (request.method() !== 'GET') return;
        const url = new URL(request.url());
        if (/\/shops\/shop-demo\/conversations(?:\/[^/]+\/messages)?$/.test(url.pathname)) {
            requests.push({ path: url.pathname, cursor: url.searchParams.get('cursor'), q: url.searchParams.get('q') });
        }
    });
    page.on('response', response => {
        if (response.status() === 422 && /\/conversations(?:\/[^/]+\/messages)?$/.test(new URL(response.url()).pathname)) invalidCursorResponses.push(response.url());
    });

    const fixture = await seedInboxCursorFixture(page);
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('UI002');
    const firstList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('q') === 'UI002';
    });
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    const firstListResponse = await firstList;
    expect(firstListResponse.status()).toBe(200);
    expect((await firstListResponse.json()).page).toMatchObject({ total: fixture.conversationCount, hasMore: true });
    const pageTwoList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('cursor') === 'ui002-conversation-40';
    });
    await page.getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await pageTwoList).status()).toBe(200);
    await page.getByRole('link', { name: /UI002 Conversation 41/ }).click();

    const pageTwoMessages = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/ui002-conversation-41/messages') && url.searchParams.get('cursor') === 'ui002-message-100';
    });
    await page.getByTestId('inbox-message-list').getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await pageTwoMessages).status()).toBe(200);
    await expect(page.getByTestId('inbox-message-list')).toContainText('UI002 message 105');

    const requestsBeforeFilter = requests.length;
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('UI002 Conversation');
    const filteredList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('q') === 'UI002 Conversation';
    });
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    expect((await filteredList).status()).toBe(200);
    const url = new URL(page.url());
    expect(url.searchParams.has('listCursor')).toBe(false);
    expect(url.searchParams.get('cursor')).toBe('ui002-message-100');
    expect(requests.find(request => request.path.endsWith('/conversations') && request.q === 'UI002 Conversation')?.cursor).toBeNull();
    expect(requests.slice(requestsBeforeFilter).filter(request => request.path.endsWith('/ui002-conversation-41/messages')).every(request => request.cursor === 'ui002-message-100')).toBe(true);
    expect(invalidCursorResponses).toEqual([]);
    await expect(page.getByTestId('inbox-message-list')).toContainText('UI002 message 105');
    await test.info().attach('ui002-filter-ownership-requests.json', { body: JSON.stringify({ requests, invalidCursorResponses, finalUrl: page.url() }, null, 2), contentType: 'application/json' });
});

test('UI002 deep link, refresh and mobile Back preserve their own cursors', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const observed: Array<{ path: string; cursor: string | null }> = [];
    const invalid: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET') return;
        const url = new URL(request.url());
        if (/\/shops\/shop-demo\/conversations(?:\/[^/]+\/messages)?$/.test(url.pathname)) {
            observed.push({ path: url.pathname, cursor: url.searchParams.get('cursor') });
        }
    });
    page.on('response', response => {
        if (response.status() === 422 && /\/conversations(?:\/[^/]+\/messages)?$/.test(new URL(response.url()).pathname)) invalid.push(response.url());
    });

    const deepLink = '/s/shop-demo/inbox/cv2?listCursor=cv1&cursor=m2';
    const list = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('cursor') === 'cv1';
    });
    const messages = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/cv2/messages') && url.searchParams.get('cursor') === 'm2';
    });
    await gotoDemo(page, deepLink);
    expect((await list).status()).toBe(200);
    expect((await messages).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Minh (khách mẫu)', exact: true })).toBeVisible();

    const priorRequests = observed.length;
    const refreshList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('cursor') === 'cv1';
    });
    const refreshMessages = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/cv2/messages') && url.searchParams.get('cursor') === 'm2';
    });
    await page.reload();
    expect((await refreshList).status()).toBe(200);
    expect((await refreshMessages).status()).toBe(200);
    expect(observed.length).toBeGreaterThan(priorRequests);
    await expect(page).toHaveURL(/listCursor=cv1.*cursor=m2|cursor=m2.*listCursor=cv1/);

    await page.getByRole('link', { name: 'Danh sách hội thoại' }).click();
    await expect(page).toHaveURL(/\/inbox\?cursor=cv1/);
    await expect(page.getByRole('link', { name: 'Minh (khách mẫu)' })).toBeVisible();
    const listUrl = new URL(page.url());
    expect(listUrl.searchParams.get('cursor')).toBe('cv1');
    expect(listUrl.searchParams.has('listCursor')).toBe(false);
    expect(invalid).toEqual([]);
    await test.info().attach('ui002-deeplink-refresh-mobile.json', { body: JSON.stringify({ deepLink, requests: observed, invalid }, null, 2), contentType: 'application/json' });
});

test('UI002 list and message panel errors remain isolated', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    await gotoDemo(page, '/s/shop-demo/inbox/cv2');
    await page.evaluate(async () => {
        const { setOperationFailure } = await import('/src/mocks/service.ts');
        setOperationFailure('listConversations', { status: 503, code: 'UI002_LIST_FAILURE', message: 'UI002_LIST_FAILURE' });
    });
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('force-list-error');
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'UI002_LIST_FAILURE' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Minh (khách mẫu)', exact: true })).toBeVisible();
    await expect(page.getByTestId('inbox-message-list')).toContainText('Mình muốn đổi size của đơn hàng.');

    await gotoDemo(page, '/s/shop-demo/inbox/cv2');
    await page.evaluate(async () => {
        const { setOperationFailure } = await import('/src/mocks/service.ts');
        setOperationFailure('listMessages', { status: 503, code: 'UI002_MESSAGE_FAILURE', message: 'UI002_MESSAGE_FAILURE' });
    });
    await page.getByRole('link', { name: /Linh \(khách mẫu\)/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'UI002_MESSAGE_FAILURE' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Linh (khách mẫu)', exact: true })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Minh (khách mẫu)' })).toBeVisible();
});

test('UI002 send, invalidation and resync keep both cursors and send only once', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    const calls: Array<{ method: string; path: string; cursor: string | null; body: string | null }> = [];
    const invalidCursorResponses: string[] = [];
    let sendCount = 0;
    page.on('request', request => {
        const url = new URL(request.url());
        if (!url.pathname.includes('/conversations')) return;
        if (request.method() === 'POST' && url.pathname.endsWith('/ui002-conversation-41/messages')) sendCount++;
        calls.push({ method: request.method(), path: url.pathname, cursor: url.searchParams.get('cursor'), body: request.postData() });
    });
    page.on('response', response => {
        if (response.status() === 422 && /\/(conversations|messages)(\/|\?|$)/.test(new URL(response.url()).pathname)) invalidCursorResponses.push(response.url());
    });

    await seedInboxCursorFixture(page);
    await page.getByRole('textbox', { name: 'Tìm kiếm' }).fill('UI002');
    const firstList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('q') === 'UI002';
    });
    await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    expect((await firstList).status()).toBe(200);
    const pageTwoList = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/conversations') && url.searchParams.get('cursor') === 'ui002-conversation-40';
    });
    await page.getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await pageTwoList).status()).toBe(200);
    await page.getByRole('link', { name: /UI002 Conversation 41/ }).click();
    await expect(page).toHaveURL(/listCursor=ui002-conversation-40/);

    const draft = 'Phản hồi thử sau khi xác nhận đúng cửa hàng.';
    const composer = page.getByRole('textbox', { name: 'Nội dung trả lời khách' });
    await composer.fill(draft);
    const pageTwoMessages = page.waitForResponse(response => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname.endsWith('/ui002-conversation-41/messages') && url.searchParams.get('cursor') === 'ui002-message-100';
    });
    await page.getByTestId('inbox-message-list').getByRole('button', { name: 'Trang tiếp', exact: true }).click();
    expect((await pageTwoMessages).status()).toBe(200);
    await expect(composer).toHaveValue(draft);

    const requestStart = calls.length;
    const sendRequest = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/ui002-conversation-41/messages'));
    const sendResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/ui002-conversation-41/messages'));
    await page.getByRole('button', { name: 'Gửi trả lời', exact: true }).dblclick({ delay: 30 });
    const posted = await sendRequest;
    expect(JSON.parse(posted.postData() || 'null')).toMatchObject({ text: draft, expectedConversationVersion: 1 });
    expect((await sendResponse).status()).toBe(202);
    expect(sendCount).toBe(1);
    await expect(composer).toHaveValue('');
    await expect(page).toHaveURL(/listCursor=ui002-conversation-40.*cursor=ui002-message-100|cursor=ui002-message-100.*listCursor=ui002-conversation-40/);
    await expect.poll(() => calls.slice(requestStart).some(call => call.method === 'GET' && call.path.endsWith('/conversations') && call.cursor === 'ui002-conversation-40')).toBe(true);
    await expect.poll(() => calls.slice(requestStart).some(call => call.method === 'GET' && call.path.endsWith('/ui002-conversation-41/messages') && call.cursor === 'ui002-message-100')).toBe(true);
    expect(calls.filter(call => call.method === 'POST').length).toBe(1);
    expect(invalidCursorResponses).toEqual([]);
    await test.info().attach('ui002-send-resync-requests.json', { body: JSON.stringify({ calls, sendCount, invalidCursorResponses }, null, 2), contentType: 'application/json' });
});

test('FE016.AC01 takeover and reply use current versions and show API send state without claiming delivery', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    await page.getByRole('button', { name: 'Tiếp quản', exact: true }).click();
    const takeoverDialog = page.getByRole('dialog', { name: 'Tiếp quản cuộc trò chuyện' });
    await takeoverDialog.getByRole('textbox', { name: /Lý do/ }).fill('Khách cần nhân viên hỗ trợ trực tiếp.');
    const takeoverRequestWait = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/takeover'));
    const takeoverResponseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/takeover'));
    await takeoverDialog.getByRole('button', { name: 'Tiếp quản', exact: true }).click();
    const takeoverRequest = await takeoverRequestWait;
    expect(JSON.parse(takeoverRequest.postData() || 'null')).toMatchObject({ expectedVersion: 1, reason: 'Khách cần nhân viên hỗ trợ trực tiếp.' });
    expect((await takeoverResponseWait).status()).toBe(202);
    await expect(page.getByText(/Nhân viên đang tiếp quản/)).toBeVisible();

    const reply = 'Nhân viên đã nhận yêu cầu đổi size.';
    await page.getByRole('textbox', { name: 'Nội dung trả lời khách' }).fill(reply);
    const sendRequestWait = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/messages'));
    const sendResponseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/messages'));
    await page.getByRole('button', { name: 'Gửi trả lời', exact: true }).click();
    const sendRequest = await sendRequestWait;
    const sendBody = JSON.parse(sendRequest.postData() || 'null');
    expect(sendBody).toMatchObject({ text: reply, expectedConversationVersion: 2 });
    expect(sendBody.clientMessageId).toBeTruthy();
    expect((await sendResponseWait).status()).toBe(202);
    await expect(page.locator('main').getByText(reply, { exact: true }).last()).toBeVisible();
    await expect(page.getByText(/· Đã gửi$/)).toBeVisible();
});

test('FE016.AC02 internal notes render HTML-like text inert and feedback creates only a review draft', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/inbox/cv2');
    const payload = '<img src=x onerror=alert(1)> khách gửi đường dẫn';
    await page.getByRole('checkbox', { name: 'Ghi chú nội bộ (không gửi khách)' }).check();
    await page.getByRole('textbox', { name: 'Ghi chú cho nhóm' }).fill(payload);
    const noteRequestWait = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/notes'));
    const noteResponseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/notes'));
    await page.getByRole('button', { name: 'Lưu ghi chú', exact: true }).click();
    const noteRequest = await noteRequestWait;
    expect(JSON.parse(noteRequest.postData() || 'null')).toEqual({ text: payload });
    expect((await noteResponseWait).status()).toBe(201);
    await expect(page.getByText(payload, { exact: true })).toBeVisible();
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
    await expect(page.getByText('Ghi chú nội bộ', { exact: true }).last()).toBeVisible();
    await page.getByRole('checkbox', { name: 'Ghi chú nội bộ (không gửi khách)' }).uncheck();
    await expect(page.getByRole('button', { name: 'Đính kèm', exact: true })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Chỉ gửi văn bản.' })).toHaveCount(0);

    const publishedWrites: string[] = [];
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/knowledge')) publishedWrites.push(request.url());
    });
    await page.getByRole('button', { name: /^Đánh giá tin nhắn/ }).first().click();
    const feedbackDialog = page.getByRole('dialog', { name: 'Đánh giá câu trả lời' });
    await feedbackDialog.getByRole('textbox', { name: 'Nội dung đề xuất sửa' }).fill('Cần nhân viên xác minh nội dung trước khi duyệt.');
    const feedbackResponseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/feedback'));
    await feedbackDialog.getByRole('button', { name: 'Lưu phản hồi', exact: true }).click();
    const feedbackResponse = await feedbackResponseWait;
    expect(feedbackResponse.status()).toBe(201);
    expect((await feedbackResponse.json()).data).toMatchObject({ status: 'pending', knowledgeDraftId: null });
    expect(publishedWrites).toHaveLength(0);
});

test('FE016.AC03 unknown send keeps the reply draft, exposes command recovery and never blindly resends', async ({ page }) => {
    const sends: string[] = [];
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/messages')) sends.push(request.postData() || '');
    });
    await gotoDemo(page, '/s/shop-demo/inbox/cv2');
    await setDemoControl(page, 'fault', 'unknown');
    const reply = 'Tôi sẽ kiểm tra tồn kho và phản hồi sau.';
    const textbox = page.getByRole('textbox', { name: 'Nội dung trả lời khách' });
    await textbox.fill(reply);
    const responseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/messages'));
    await page.getByRole('button', { name: 'Gửi trả lời', exact: true }).click();
    const result = await responseWait;
    expect(result.status()).toBe(202);
    expect((await result.json()).data.status).toBe('unknown');
    await expect(page.getByText('Có 1 thao tác chưa xác minh kết quả')).toBeVisible();
    await expect(textbox).toHaveValue(reply);
    await expect(page.getByText(/Mã lệnh cần kiểm tra/)).toBeVisible();
    const sendAgain=page.getByRole('button', { name: 'Gửi trả lời', exact: true });
    await expect(sendAgain).toBeDisabled();
    await sendAgain.evaluate(button=>(button as HTMLButtonElement).click());
    await expect(page.getByRole('alert').filter({ hasText: /chưa xác minh kết quả/ })).toBeVisible();
    expect(sends).toHaveLength(1);
    console.log(`BROWSER=${test.info().project.name} ROLE_STATE=command_unknown ROLE=owner ROUTE=R06 OPERATION=sendMessage RESULT=PASS`);
});

test('FE016.AC04 role without customer/order permissions cannot open those cross-module references', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/inbox/cv2');
    await setDemoControl(page, 'role', 'bot_admin');
    await expect(page.getByRole('button', { name: 'Tiếp quản', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Gửi trả lời', exact: true })).toBeDisabled();
    const drawer = await openCustomerDetails(page);
    await expect(drawer.getByRole('link', { name: 'Hồ sơ khách' })).toHaveCount(0);
    await expect(drawer.getByRole('link', { name: 'Tạo đơn từ hội thoại' })).toHaveCount(0);
    await expect(drawer.getByRole('button', { name: 'Phân công', exact: true })).toHaveCount(0);
    await expect(drawer.getByText('Thông tin khách bị ẩn theo quyền hiện tại.')).toBeVisible();
});

test('FE016.S03 stale takeover preserves reason and reports the version conflict', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    await setDemoControl(page, 'fault', 'conflict');
    await page.getByRole('button', { name: 'Tiếp quản', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Tiếp quản cuộc trò chuyện' });
    const reason = 'Khách cần hỗ trợ đối chiếu đơn.';
    await dialog.getByRole('textbox', { name: /Lý do/ }).fill(reason);
    const responseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/takeover'));
    await dialog.getByRole('button', { name: 'Tiếp quản', exact: true }).click();
    expect((await responseWait).status()).toBe(412);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: /Lý do/ })).toHaveValue(reason);
    await expect(dialog.getByRole('alert').filter({ hasText: /Mô phỏng dữ liệu bị thay đổi/ })).toBeVisible();
    await expect(page.getByText('Trợ lý tự động')).toBeVisible();
});

test('FE016.B05 cross-sell reads effective promotions without changing the conversation or order', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/v2/'))
            writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    const read = page.waitForResponse(response => {
        const request = new URL(response.url());
        return request.pathname.endsWith('/shops/shop-demo/promotions') && request.searchParams.get('effective') === 'yes';
    });
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    const drawer = await openCustomerDetails(page);
    expect((await read).status()).toBe(200);
    await expect(drawer.getByText('Chưa có ưu đãi đang hiệu lực.')).toBeVisible();
    expect(writes).toEqual([]);
});

test('FE016.B08 capability-driven image, voice and document media upload and send by scoped file IDs', async ({ page }) => {
    await page.addInitScript(() => {
        const created: string[] = [];
        const revoked: string[] = [];
        const create = URL.createObjectURL.bind(URL);
        const revoke = URL.revokeObjectURL.bind(URL);
        URL.createObjectURL = blob => { const url = create(blob); created.push(url); return url; };
        URL.revokeObjectURL = url => { revoked.push(url); revoke(url); };
        (window as unknown as { __mediaUrls: { created: string[]; revoked: string[] } }).__mediaUrls = { created, revoked };
    });
    const uploadIds: string[] = [];
    let uploadRequests = 0;
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/uploads')) uploadRequests += 1;
    });
    await gotoDemo(page, '/s/shop-demo/inbox/cv2');
    const attach = page.getByRole('button', { name: 'Đính kèm', exact: true });
    await expect(attach).toBeVisible();
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 844 });
    await expectComposerActionBesideSubmit(attach, 320);
    const enlargedNoteLabel = await page.addStyleTag({
        content: 'form:has([data-testid="inbox-composer-body"]) .MuiFormControlLabel-root .MuiTypography-root { font-size: 20px; }',
    });
    await expectComposerActionBesideSubmit(attach, 320);
    await enlargedNoteLabel.evaluate(style => style.remove());
    await page.setViewportSize(viewport);
    await attach.focus();
    await expect(attach).toBeFocused();
    const fileInput = page.getByTestId('inbox-attachment-input');
    const files = [
        { name: 'khach-gui.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/H1sAAAAASUVORK5CYII=', 'base64') },
        { name: 'tin-thoai.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00') },
        { name: 'hoa-don.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF') },
    ];
    for (let index = 0; index < files.length; index += 1) {
        const responseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/uploads'));
        await fileInput.setInputFiles(files[index]);
        const response = await responseWait;
        expect(response.status()).toBe(201);
        uploadIds.push((await response.json()).data.id);
        await expect(page.getByText('Sẵn sàng gửi · kiểm tra mô phỏng đạt').nth(index)).toBeVisible();
    }
    const fourthUpload = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/uploads'), { timeout: 500 }).catch(() => null);
    await fileInput.setInputFiles({ name: 'anh-thu-tu.png', mimeType: 'image/png', buffer: files[0].buffer });
    await expect(page.getByRole('alert').filter({ hasText: /tối đa 3 tệp/i })).toBeVisible();
    expect(await fourthUpload).toBeNull();
    expect(uploadRequests).toBe(3);

    const readWaiters = uploadIds.map(fileId => page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith(`/uploads/${fileId}`)));
    const sendRequestWait = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/messages'));
    const sendResponseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/messages'));
    const reply = 'Đã nhận ảnh và tệp, tôi sẽ kiểm tra giúp mình.';
    await page.getByRole('textbox', { name: 'Nội dung trả lời khách' }).fill(reply);
    const drawer = await openCustomerDetails(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await drawer.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('textbox', { name: 'Nội dung trả lời khách' })).toHaveValue(reply);
    await expect(page.getByText('Sẵn sàng gửi · kiểm tra mô phỏng đạt')).toHaveCount(3);
    await page.getByRole('button', { name: 'Gửi trả lời', exact: true }).click();
    const sendRequest = await sendRequestWait;
    expect(JSON.parse(sendRequest.postData() || '{}')).toMatchObject({ text: reply, fileIds: uploadIds });
    expect(JSON.parse(sendRequest.postData() || '{}')).not.toHaveProperty('mediaUrl');
    expect((await sendResponseWait).status()).toBe(202);
    const readResponses = await Promise.all(readWaiters);
    for (const response of readResponses) {
        const file = (await response.json()).data;
        expect(file.readUrl).toMatch(/^blob:/);
    }
    // The list response is contract-validated by MSW; assert the read model through
    // the rendered message, avoiding a response-body read after the app refreshes.
    await expect(page.getByTestId('inbox-message-groups').getByText(reply, { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'khach-gui.png', exact: true })).toBeVisible();
    await expect(page.locator('audio[aria-label="Phát tin-thoai.mp3"]')).toBeVisible();
    await expect(page.getByRole('link', { name: 'hoa-don.pdf · tải tệp', exact: true })).toBeVisible();
    const urls = await page.evaluate(() => (window as unknown as { __mediaUrls: { created: string[]; revoked: string[] } }).__mediaUrls);
    expect(urls.created.length).toBeGreaterThanOrEqual(6);
    expect(urls.revoked).toEqual(expect.arrayContaining(urls.created.slice(0, 3)));
    const noteWait = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/notes'));
    await page.getByRole('button', { name: 'Duyệt bản chép lời', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Duyệt bản chép lời' });
    const transcript = 'Khách đã nhờ xác nhận lại thời gian giao.';
    await dialog.getByRole('textbox', { name: 'Bản chép lời đã đối chiếu' }).fill(transcript);
    await dialog.getByRole('button', { name: 'Lưu bản chép lời nội bộ' }).click();
    expect((await noteWait).postDataJSON()).toMatchObject({
        text: transcript, transcriptSource: { messageId: expect.any(String), fileId: uploadIds[1] },
    });
    await expect(page.getByTestId('inbox-message-groups').getByText(transcript, { exact: true })).toBeVisible();
});

test('FE016.B09 pending media send preserves newer text and blocks blind retry after unknown outcome', async ({ page }) => {
    const sends: string[] = [];
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/messages')) sends.push(request.postData() || '');
    });
    await gotoDemo(page, '/s/shop-demo/inbox/cv2');
    const image = { name: 'anh-cho-doi.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/H1sAAAAASUVORK5CYII=', 'base64') };
    const uploadResponseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/uploads'));
    await page.getByTestId('inbox-attachment-input').setInputFiles(image);
    const submittedUpload = await uploadResponseWait;
    expect(submittedUpload.status()).toBe(201);
    const submittedFileId = (await submittedUpload.json()).data.id as string;
    await expect(page.getByText('Sẵn sàng gửi · kiểm tra mô phỏng đạt')).toBeVisible();
    const textbox = page.getByRole('textbox', { name: 'Nội dung trả lời khách' });
    await textbox.fill('Tin ban đầu đang được gửi.');
    await page.evaluate(async () => (await import('/src/mocks/service.ts')).setOperationDelay('sendMessage', 2500));
    await setDemoControl(page, 'fault', 'unknown');
    const requestWait = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/messages'));
    const responseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/messages'));
    await page.getByRole('button', { name: 'Gửi trả lời', exact: true }).click();
    try {
        await requestWait;
        await textbox.fill('Nội dung mới cần được giữ lại.');
        const newerUploadWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/uploads'));
        await page.getByTestId('inbox-attachment-input').setInputFiles({ name: 'anh-moi-trong-khi-gui.png', mimeType: 'image/png', buffer: image.buffer });
        const newerUpload = await newerUploadWait;
        expect(newerUpload.status()).toBe(201);
        const newerFileId = (await newerUpload.json()).data.id as string;
        expect(JSON.parse(sends[0]).fileIds).toEqual([submittedFileId]);
        expect(JSON.parse(sends[0]).fileIds).not.toContain(newerFileId);
        expect((await responseWait).status()).toBe(202);
    } finally {
        await page.evaluate(async () => (await import('/src/mocks/service.ts')).setOperationDelay('sendMessage', null)).catch(() => undefined);
    }
    await expect(page.getByText('Có 1 thao tác chưa xác minh kết quả')).toBeVisible();
    await expect(textbox).toHaveValue('Nội dung mới cần được giữ lại.');
    await expect(page.getByText('Sẵn sàng gửi · kiểm tra mô phỏng đạt')).toHaveCount(2);
    await expect(page.getByText('anh-moi-trong-khi-gui.png')).toBeVisible();
    const sendAgain = page.getByRole('button', { name: 'Gửi trả lời', exact: true });
    await expect(sendAgain).toBeDisabled();
    await sendAgain.evaluate(button => (button as HTMLButtonElement).click());
    expect(sends).toHaveLength(1);
});

test('FE016.B10 a channel without an explicit media policy keeps text composer and denies attachments', async ({ page }) => {
    let uploads = 0;
    page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/uploads')) uploads += 1;
    });
    await gotoDemo(page, '/s/shop-second/inbox/b-cv2');
    await expect(page.getByRole('textbox', { name: 'Nội dung trả lời khách' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Đính kèm', exact: true })).toHaveCount(0);
    await expect(page.getByRole('alert').filter({ hasText: 'Chỉ gửi văn bản.' })).toBeVisible();
    const thread = page.getByTestId('inbox-thread');
    const note = thread.locator('label').filter({ has: page.getByRole('checkbox', { name: /Ghi chú nội bộ/ }) });
    for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await expectComposerActionBesideSubmit(note, width);
    }
    expect(uploads).toBe(0);
});

test('FE027.B01 industry sales script preview asks for missing facts and stays a local draft', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/v2/')) writes.push(request.method());
    });
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    const drawer = await openSalesPreview(page);
    const preview = drawer.getByRole('tabpanel', { name: 'Kịch bản tư vấn mẫu' });
    await expect(preview).toContainText('Bạn đang tìm kiểu dáng và dịp sử dụng nào?');
    await expect(preview).toContainText(/thiếu thông tin thì hỏi lại hoặc chuyển nhân viên/i);
    await preview.getByRole('combobox', { name: 'Ngành hàng mẫu' }).click();
    await page.getByRole('option', { name: 'Mỹ phẩm', exact: true }).click();
    await expect(preview).toContainText('Bạn có dị ứng hoặc thành phần cần tránh không?');
    await expect(page.getByText(/không gọi AI và không gửi tin cho khách/)).toBeVisible();
    expect(writes).toEqual([]);
});

test('FE027.B02 inbox price and available stock preview uses current canonical mock reads', async ({ page }) => {
    const productWait = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/products'));
    const stockWait = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/inventory'));
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    await openSalesPreview(page);
    const [productResponse, stockResponse] = await Promise.all([productWait, stockWait]);
    expect(productResponse.status()).toBe(200);
    expect(stockResponse.status()).toBe(200);
    const products = (await productResponse.json()).data as Array<{ id: string; name: string; status: string; variants: Array<{ id: string; sku: string; active: boolean; price: { amount: string } | null }> }>;
    const snapshots = (await stockResponse.json()).data as Array<{ variantId: string; available: number; asOf: string }>;
    const source = products.filter(product => product.status === 'active').flatMap(product => product.variants.filter(variant => variant.active && variant.price).map(variant => ({ product, variant, snapshot: snapshots.find(item => item.variantId === variant.id) }))).find(item => item.variant.price && item.snapshot);
    expect(source).toBeTruthy();
    if (!source?.snapshot) throw new Error('Synthetic inbox catalog source is missing its inventory snapshot.');
    await page.getByRole('tab', { name: 'Giá & tồn' }).click();
    await expect(page.getByText('Dữ liệu chỉ là mock; cần truy vấn lại trước khi xác nhận đơn.', { exact: false })).toBeVisible();
    const table = page.getByRole('table', { name: 'Nguồn giá và tồn trong hộp thư' });
    await expect(table).toBeVisible();
    await expect(table).toContainText(source.product.name);
    await expect(table).toContainText(source.variant.sku);
    await expect(table).toContainText(String(source.snapshot.available));
});

test('FE027.B03 order capture links the active customer and conversation into the manual order form', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    await openSalesPreview(page);
    await page.getByRole('tab', { name: 'Tạo đơn' }).click();
    const orderLink = page.getByRole('link', { name: 'Mở biểu mẫu tạo đơn từ hội thoại', exact: true });
    await expect(orderLink).toHaveAttribute('href', '/s/shop-demo/orders/new?customerId=c1&conversationId=cv1');
    await orderLink.click();
    await expect(page).toHaveURL(/\/s\/shop-demo\/orders\/new\?customerId=c1&conversationId=cv1$/);
    await expect(page.getByRole('heading', { name: 'Tạo đơn hàng', exact: true })).toBeVisible();
});

test('FE027.B04 automatic order confirmation stays unavailable until policy and customer evidence exist', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/v2/')) writes.push(request.method());
    });
    await gotoDemo(page, '/s/shop-demo/inbox/cv1');
    await openSalesPreview(page);
    await page.getByRole('tab', { name: 'Xác nhận' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Điều kiện xác nhận đơn' })).toContainText('Bằng chứng xác nhận của khách');
    await expect(page.getByRole('button', { name: 'Tự động xác nhận đơn chưa được hỗ trợ' })).toBeDisabled();
    expect(writes).toEqual([]);
});
