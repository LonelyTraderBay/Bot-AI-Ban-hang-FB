import { chooseOption, createGotoDemo, setDemoControl } from './session/demo-controls';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { startDemoServer } from './session/demo-server.mjs';
import { expectCompactTableEmpty } from './session/assert-empty-table';

let server: Awaited<ReturnType<typeof startDemoServer>>;
test.beforeAll(async () => { server = await startDemoServer({ runtime: 'dev' }); });
test.afterAll(async () => server?.close());

const gotoDemo = createGotoDemo(() => server.url);

async function gotoApprovalsWithList(page: Page, state: 'empty' | 'populated') {
    if (state === 'empty') {
        await gotoDemo(page, '/s/shop-demo/overview');
        await setDemoControl(page, 'fault', 'empty_persistent');
    }
    const [response] = await Promise.all([
        page.waitForResponse(response => {
            const url = new URL(response.url());
            return response.request().method() === 'GET' && url.pathname === '/api/v2/shops/shop-demo/approvals'
                && url.searchParams.get('limit') === '20';
        }),
        state === 'empty' ? page.evaluate(() => {
            window.history.pushState({}, '', '/s/shop-demo/approvals');
            window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
        }) : gotoDemo(page, '/s/shop-demo/approvals'),
    ]);
    expect(response.status()).toBe(200);
    const { data } = await response.json() as { data: unknown[] };
    if (state === 'empty') expect(data).toEqual([]);
    else expect(data.length).toBeGreaterThan(0);

    // The delegation button sits below this list and moves when the list renders.
    const approvals = page.getByRole('table', { name: 'Yêu cầu phê duyệt', exact: true });
    await expect(approvals).toBeVisible();
    await expect(approvals.getByRole('row')).toHaveCount(data.length + 1);
    if (state === 'empty') {
        await expect(page.getByRole('status').filter({ hasText: /^Chưa có dữ liệu phù hợp\.$/ })).toBeVisible();
    }
}

async function expectApprovalBatchGeometry(button: Locator) {
    await expect(button).toBeVisible();
    const { gap, width, height } = await button.evaluate(control => {
        const panel = control.closest('[data-ui-density]')!;
        const row = control.closest('[data-ui-composition="action-group"]')!;
        const panelEdge = panel.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(panel).borderTopWidth);
        const { width, height } = control.getBoundingClientRect();
        return { gap: row.getBoundingClientRect().top - panelEdge, width, height };
    });
    expect(gap).toBe(0);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
}

test('R38 enabled approval selection meets the 44 px target at both layouts', async ({ page }) => {
    await page.addInitScript(() => {
        const fetcher = window.fetch;
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
            const response = await fetcher(input, init);
            if (!response.ok || method !== 'GET' || url.origin !== location.origin || !url.pathname.endsWith('/approvals'))
                return response;
            const body = await response.json();
            return Response.json({ ...body, data: body.data.map((entry: { status: string }, index: number) =>
                index === 0 ? { ...entry, status: 'pending' } : entry) });
        };
    });
    await gotoDemo(page, '/s/shop-demo/approvals');
    for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const checkbox = page.getByRole('checkbox', { name: /Chọn phê duyệt/ }).and(page.locator(':enabled')).first();
        await expect(checkbox).toBeVisible();
        const target = await checkbox.boundingBox();
        expect(Math.min(target!.width, target!.height), `R38 at ${width}px`).toBeGreaterThanOrEqual(44);
        await checkbox.check();
        await expect(page.getByRole('button', { name: 'Duyệt mục đã chọn (1)' })).toBeEnabled();
        await checkbox.uncheck();
    }
});

test('R38 empty approval list keeps the batch button at the Panel start and at least 44 px', async ({ page }) => {
    await gotoApprovalsWithList(page, 'empty');
    const batch = page.getByRole('button', { name: 'Duyệt mục đã chọn (0)', exact: true });
    await expect(batch).toBeDisabled();
    for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectApprovalBatchGeometry(batch);
    }
});

test('R38 two empty purchase delegation tables stay compact and the create button keeps its hit target', async ({ page }, info) => {
    const reads = ['purchase-delegations', 'purchase-delegation-reservations'].map(endpoint =>
        page.waitForResponse(response => response.request().method() === 'GET'
            && new URL(response.url()).pathname === `/api/v2/shops/shop-demo/${endpoint}`));
    await gotoApprovalsWithList(page, 'populated');
    for (const response of await Promise.all(reads)) {
        expect(response.status()).toBe(200);
        expect((await response.json()).data).toEqual([]);
    }

    const panel = page.locator('[data-ui-density]').filter({ has: page.getByRole('heading', { name: 'Ủy quyền gửi đơn mua', exact: true }) });
    const statuses = panel.getByRole('status').filter({ hasText: /Chưa có/ });
    const create = panel.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true });
    const measurements = [];
    for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(statuses).toHaveCount(2);
        for (const status of await statuses.all()) {
            await expectCompactTableEmpty(status, `R38 ${width}px`);
            await expect(status).toBeVisible();
        }
        await expect(statuses).toHaveText(['Chưa có ủy quyền gửi đơn mua.', 'Chưa có lịch sử hạn mức mua tự động.']);
        const geometry = await statuses.evaluateAll(nodes => nodes.map(node => {
            const block = node.getBoundingClientRect();
            const text = node.querySelector('p')!.getBoundingClientRect();
            return { height: block.height, textHeight: text.height, topInset: text.top - block.top, bottomInset: block.bottom - text.bottom };
        }));
        for (const { topInset, bottomInset } of geometry) {
            expect(topInset, `R38 ${width}px: space above empty text`).toBeCloseTo(12, 1);
            expect(bottomInset, `R38 ${width}px: space below empty text`).toBeCloseTo(12, 1);
        }
        await expect(create).toBeEnabled();
        const { width: targetWidth, height: targetHeight } = (await create.boundingBox())!;
        expect(Math.min(targetWidth, targetHeight)).toBeGreaterThanOrEqual(44);
        measurements.push({ width, geometry, targetWidth, targetHeight });
    }
    await info.attach('delegation-empty-geometry', { body: JSON.stringify(measurements), contentType: 'application/json' });
    await create.click();
    await expect(page.getByRole('dialog', { name: 'Tạo ủy quyền mua hàng' })).toBeVisible();
});

async function createPendingPurchaseApproval(page: import('@playwright/test').Page) {
    await gotoDemo(page, '/s/shop-demo/purchases');
    await page.getByRole('button', { name: 'Tạo đơn mua', exact: true }).click();
    const draft = page.getByRole('dialog', { name: 'Đơn mua mới' });
    await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu');
    await chooseOption(page, 'Báo giá dòng 1', /v-p1/);
    const createdResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v2/shops/shop-demo/purchase-orders');
    await draft.getByRole('button', { name: 'Lưu đơn nháp', exact: true }).click();
    const created = await (await createdResponse).json();
    const purchaseId = created.data.id as string;
    const purchaseDialog = page.getByRole('dialog', { name: `Đơn mua ${purchaseId}` });
    const approvalResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith(`/purchase-orders/${purchaseId}/request-approval`));
    await purchaseDialog.getByRole('button', { name: 'Xin phê duyệt', exact: true }).click();
    const approvalEnvelope = await (await approvalResponse).json();
    return { purchaseId, approval: approvalEnvelope.data as { id: string; version: number; resourceVersion: number; intentHash: string } };
}

test('FE020.AC01 approval detail is fetched and a changed source resource rejects the stale decision', async ({ page }) => {
    const { purchaseId, approval } = await createPendingPurchaseApproval(page);
    await page.getByRole('link', { name: /Xem phê duyệt/ }).click();
    const row = page.getByRole('row').filter({ hasText: purchaseId });
    await expect(row).toBeVisible();

    const detailWait = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith(`/approvals/${approval.id}`));
    await row.getByRole('button', { name: 'Xem & quyết định' }).click();
    const detailResponse = await detailWait;
    expect(detailResponse.status()).toBe(200);
    const detail = (await detailResponse.json()).data;
    expect(detail).toMatchObject({ id: approval.id, status: 'pending', intentHash: approval.intentHash, resourceVersion: approval.resourceVersion });
    const dialog = page.getByRole('dialog', { name: 'Xem xét phê duyệt' });
    await expect(dialog.getByText('synthetic-policy-1', { exact: true })).toBeVisible();
    await expect(dialog.getByText(new RegExp(`phiên bản ${approval.resourceVersion}`, 'i'))).toBeVisible();

    const mutations = await page.evaluate(async ({ purchaseId, approvalId, approvalVersion, expectedVersion }) => {
        const csrfEnvelope = await fetch('/api/v2/auth/csrf').then(response => response.json());
        const wrongIntent = await fetch(`/api/v2/shops/shop-demo/approvals/${approvalId}/decision`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfEnvelope.data.csrfToken, 'Idempotency-Key': 'fe020-wrong-approval-intent' },
            body: JSON.stringify({ expectedVersion: approvalVersion, intentHash: '0'.repeat(64), decision: 'approve', reason: 'Thử duyệt payload không khớp.' }),
        });
        const wrongIntentProblem = await wrongIntent.json();
        const response = await fetch(`/api/v2/shops/shop-demo/purchase-orders/${purchaseId}/cancel`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfEnvelope.data.csrfToken, 'Idempotency-Key': 'fe020-stale-source-cancel' },
            body: JSON.stringify({ expectedVersion, reason: 'Nguồn đổi sau khi xin phê duyệt' }),
        });
        return { wrongIntentStatus: wrongIntent.status, wrongIntentProblem, cancelStatus: response.status };
    }, { purchaseId, approvalId: approval.id, approvalVersion: approval.version, expectedVersion: approval.resourceVersion });
    expect(mutations.wrongIntentStatus).toBe(409);
    expect(mutations.wrongIntentProblem.detail).toBe('Nội dung phê duyệt đã đổi.');
    expect(mutations.cancelStatus).toBe(202);

    await dialog.getByRole('textbox', { name: 'Lý do quyết định' }).fill('Không duyệt vì nguồn đã thay đổi sau khi xin duyệt.');
    const decisionRequest = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith(`/approvals/${approval.id}/decision`));
    const decisionResponse = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith(`/approvals/${approval.id}/decision`));
    await dialog.getByRole('button', { name: 'Duyệt đúng nội dung này' }).click();
    const body = (await decisionRequest).postDataJSON();
    expect(body).toMatchObject({ expectedVersion: approval.version, intentHash: approval.intentHash, decision: 'approve' });
    expect((await decisionResponse).status()).toBe(409);
    await expect(dialog.getByRole('alert').filter({ hasText: 'Đơn mua đã thay đổi sau khi xin duyệt.' })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Lý do quyết định' })).toHaveValue('Không duyệt vì nguồn đã thay đổi sau khi xin duyệt.');
});

async function createSecondPurchaseApproval(page: import('@playwright/test').Page) {
    return page.evaluate(async () => {
        const { data } = await fetch('/api/v2/auth/csrf').then(response => response.json());
        const post = (path: string, body: object) => fetch('/api/v2/shops/shop-demo' + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': data.csrfToken, 'Idempotency-Key': crypto.randomUUID() },
            body: JSON.stringify(body),
        });
        const created = await post('/purchase-orders', {
            supplierId: 'supplier-01', warehouseId: 'warehouse-01', suggestionId: null,
            lines: [{ variantId: 'v-p1', supplierOfferId: 'offer-p1', quantity: 10 }],
        });
        if (created.status !== 201) throw new Error('Cannot create second approval source');
        const { data: purchase } = await created.json();
        const requested = await post('/purchase-orders/' + purchase.id + '/request-approval', { expectedVersion: purchase.version });
        if (requested.status !== 200) throw new Error('Cannot request second approval (HTTP ' + requested.status + ')');
        return { purchaseId: purchase.id, approval: (await requested.json()).data };
    });
}

test('F04 batch records each decision and excludes a changed source while approving the valid row', async ({ page }) => {
    const stale = await createPendingPurchaseApproval(page);
    const valid = await createSecondPurchaseApproval(page);
    await page.getByRole('link', { name: /Xem phê duyệt/ }).click();
    for (const item of [stale, valid]) {
        await page.getByRole('checkbox', { name: 'Chọn phê duyệt ' + item.purchaseId, exact: true }).check();
    }
    const batch = page.getByRole('button', { name: 'Duyệt mục đã chọn (2)', exact: true });
    await expectApprovalBatchGeometry(batch);
    await batch.click();
    const dialog = page.getByRole('dialog', { name: 'Duyệt các hồ sơ đã chọn' });
    const confirm = dialog.getByRole('button', { name: 'Xác nhận duyệt 2 hồ sơ' });
    await expect(confirm).toBeDisabled();
    const cancelled = await page.evaluate(async ({ id, version }) => {
        const { data } = await fetch('/api/v2/auth/csrf').then(response => response.json());
        const response = await fetch('/api/v2/shops/shop-demo/purchase-orders/' + id + '/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': data.csrfToken, 'Idempotency-Key': crypto.randomUUID() },
            body: JSON.stringify({ expectedVersion: version, reason: 'Nguồn đổi sau khi chọn duyệt theo lô.' }),
        });
        return response.status;
    }, { id: stale.purchaseId, version: stale.approval.resourceVersion });
    expect(cancelled).toBe(202);
    const decisions: string[] = [];
    page.on('request', request => {
        if (request.method() === 'POST' && /\/approvals\/[^/]+\/decision$/.test(new URL(request.url()).pathname)) {
            decisions.push(request.url().split('/').at(-2)!);
        }
    });
    await dialog.getByRole('textbox', { name: 'Lý do duyệt' }).fill('Đã đối chiếu nội dung hai hồ sơ.');
    await confirm.click();
    await expect(dialog.getByRole('row').filter({ hasText: stale.purchaseId })).toContainText('Đã loại');
    await expect(dialog.getByRole('row').filter({ hasText: valid.purchaseId })).toContainText('Đã duyệt');
    expect(decisions).toEqual([stale.approval.id, valid.approval.id]);
    await expect(confirm).toHaveCount(0);
});

test('F04 batch pauses after an unknown decision and does not submit the next row', async ({ page }) => {
    const first = await createPendingPurchaseApproval(page);
    const next = await createSecondPurchaseApproval(page);
    await page.getByRole('link', { name: /Xem phê duyệt/ }).click();
    for (const item of [first, next]) {
        await page.getByRole('checkbox', { name: 'Chọn phê duyệt ' + item.purchaseId, exact: true }).check();
    }
    await page.evaluate(async () => (await import('/src/mocks/service.ts')).setOperationFailure('decideApproval', {
        status: 503, code: 'FIXTURE_DECISION_UNKNOWN', message: 'Chưa nhận được kết quả',
    }));
    const decisions: string[] = [];
    page.on('request', request => {
        if (request.method() === 'POST' && /\/approvals\/[^/]+\/decision$/.test(new URL(request.url()).pathname)) {
            decisions.push(request.url().split('/').at(-2)!);
        }
    });
    await page.getByRole('button', { name: 'Duyệt mục đã chọn (2)', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Duyệt các hồ sơ đã chọn' });
    await dialog.getByRole('textbox', { name: 'Lý do duyệt' }).fill('Xác minh trường hợp mất phản hồi.');
    await dialog.getByRole('button', { name: 'Xác nhận duyệt 2 hồ sơ' }).click();
    await expect(dialog.getByRole('row').filter({ hasText: first.purchaseId })).toContainText('Chưa rõ kết quả');
    await expect(dialog.getByRole('row').filter({ hasText: next.purchaseId })).toContainText('Chưa gửi');
    expect(decisions).toEqual([first.approval.id]);
});

test('FE020.AC02/03 work-item actions follow allowedActions and operations health stays explicitly synthetic', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/operations');
    await expect(page.getByText('Dữ liệu vận hành và trạng thái dịch vụ đang được mô phỏng', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cập nhật', exact: true })).toHaveCount(0);
    await expect(page.getByText('Được phép: Không có hành động', { exact: true }).first()).toBeVisible();

    const attempt = await page.evaluate(async () => {
        const csrfEnvelope = await fetch('/api/v2/auth/csrf').then(response => response.json());
        const response = await fetch('/api/v2/shops/shop-demo/work-items/seed-workitem-10009/actions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfEnvelope.data.csrfToken, 'Idempotency-Key': 'fe020-forbidden-work-action' },
            body: JSON.stringify({ expectedVersion: 3, action: 'complete', reason: 'Thử hành động không được cấp' }),
        });
        const claim = await fetch('/api/v2/shops/shop-demo/work-items/seed-workitem-10009/claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfEnvelope.data.csrfToken, 'Idempotency-Key': 'fe020-forbidden-claim' },
            body: JSON.stringify({ expectedVersion: 3 }),
        });
        return { status: response.status, problem: await response.json(), claimStatus: claim.status, claimProblem: await claim.json() };
    });
    expect(attempt.status).toBe(409);
    expect(attempt.problem.code).toBe('CAPABILITY_UNAVAILABLE');
    expect(attempt.claimStatus).toBe(409);
    expect(attempt.claimProblem.code).toBe('CAPABILITY_UNAVAILABLE');

    await gotoDemo(page, '/s/shop-demo/operations/digests');
    await expect(page.getByText('Bản tin mẫu', { exact: false })).toBeVisible();
    await expect(page.getByText('Đây là dữ liệu mô phỏng.', { exact: false })).toBeVisible();
    await expect(page.getByText('digest-01 · phiên bản 1', { exact: true })).toBeVisible();
    await expect(page.getByText('1 công việc đã hoàn tất', { exact: true })).toBeVisible();
    await expect(page.getByText(/Chưa có API tạo\/sửa lịch bản tin/)).toBeVisible();
    await expect(page.getByText('Chưa kiểm tra thực tế', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Tạo lịch bản tin|Lưu lịch bản tin/ })).toHaveCount(0);
    await setDemoControl(page, 'role', 'viewer');
    await expect(page.getByRole('button', { name: 'Tạm dừng vai trò' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Kiểm tra điều kiện tiếp tục' })).toHaveCount(0);
    const denied = await page.evaluate(async () => {
        const csrfEnvelope = await fetch('/api/v2/auth/csrf').then(response => response.json());
        const response = await fetch('/api/v2/shops/shop-demo/automation-control', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfEnvelope.data.csrfToken, 'Idempotency-Key': 'fe020-viewer-control-denied' },
            body: JSON.stringify({ expectedVersion: 1, scope: 'role', resourceId: 'agent-0', action: 'pause', reason: 'Kiểm thử role không có quyền điều khiển.' }),
        });
        return { status: response.status, problem: await response.json() };
    });
    expect(denied.status).toBe(403);
    expect(denied.problem.code).toBe('FORBIDDEN');
});

test('FE020.AC03 role pause control uses the canonical versioned mock and never claims readiness', async ({ page }) => {
    await gotoDemo(page, '/s/shop-demo/operations/digests');
    await page.getByRole('button', { name: 'Kiểm tra điều kiện tiếp tục' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Kiểm tra điều kiện tiếp tục' });
    await dialog.getByRole('textbox', { name: 'Lý do (ít nhất 5 ký tự)' }).fill('Kiểm tra mô phỏng policy và version hiện tại.');
    const requestWait = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/automation-control'));
    const responseWait = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/automation-control'));
    await dialog.getByRole('button', { name: 'Kiểm tra để tiếp tục', exact: true }).click();
    const body = (await requestWait).postDataJSON();
    expect(body).toMatchObject({ expectedVersion: 1, scope: 'role', action: 'resume', reason: 'Kiểm tra mô phỏng policy và version hiện tại.' });
    expect(body.resourceId).toBeTruthy();
    expect((await responseWait).status()).toBe(202);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/Thế hệ 2 · Chưa cấu hình/).first()).toBeVisible();
    await expect(page.getByText(/healthy|Đã sẵn sàng/)).toHaveCount(0);
});

test('FE020.F03 operations exception filter groups overdue, blocked, and unclaimed synthetic work', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET') writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    await gotoDemo(page, '/s/shop-demo/operations');
    const panel = page.getByTestId('operation-exceptions');
    const filter = panel.getByRole('button', { name: /Chỉ xem ngoại lệ|Hiện mọi công việc/ });
    const table = page.getByRole('table', { name: 'Công việc vận hành', exact: true });
    await expect(panel).toContainText('quá hạn hoặc sai lệch thanh toán trong trang hiện tại');
    await expect(page.getByText('Chưa có người nhận', { exact: true })).toBeVisible();
    await expect(filter).toHaveAccessibleName('Chỉ xem ngoại lệ (3)');
    await expect(filter).toHaveAttribute('aria-pressed', 'false');
    await expect(table).toBeVisible();
    await expect(table.getByRole('row')).toHaveCount(5);
    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(filter).toHaveAccessibleName('Hiện mọi công việc (4)');
    for (const sourceRef of ['DEMO-SHIPMENT-LATE', 'DEMO-BANK-MISMATCH', 'DEMO-ORDER-UNCLAIMED'])
        await expect(table.getByRole('row').filter({ hasText: sourceRef })).toBeVisible();
    await expect(table.getByRole('row').filter({ hasText: 'DH-DEMO-PAID-01' })).toHaveCount(0);
    await expect(table.getByRole('row')).toHaveCount(4);

    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'false');
    await expect(filter).toHaveAccessibleName('Chỉ xem ngoại lệ (3)');
    await expect(table.getByRole('row').filter({ hasText: 'DH-DEMO-PAID-01' })).toBeVisible();
    await expect(table.getByRole('row')).toHaveCount(5);
    expect(writes).toEqual([]);
});

async function expectCompactDelegationDialog(dialog: Locator, inputCount: number) {
    const form = dialog.getByRole('region', { name: 'Tạo ủy quyền mua hàng' })
        .locator(':scope > [data-ui-composition="form-fields"]');
    await expect(form).toHaveCSS('row-gap', '12px');
    await expect(form.locator('.MuiInputBase-root')).toHaveCount(inputCount);
    const expiry = form.getByRole('group', { name: 'Hết hạn vào' });
    await expect(expiry.getByLabel('Ngày', { exact: true })).toBeVisible();
    await expect(expiry.getByLabel('Giờ', { exact: true })).toBeVisible();
    const targets = dialog.locator('.MuiInputBase-root, .MuiDialogTitle-root button, .MuiDialogActions-root button');
    await expect(targets).toHaveCount(inputCount + 3);
    await expect.poll(() => targets.evaluateAll(nodes => Math.min(...nodes.map(node => {
        const { width, height } = node.getBoundingClientRect();
        return Math.round(Math.min(width, height) * 1000);
    })))).toBeGreaterThanOrEqual(44_000);
}

test('R38 delegation dialog keeps missing prerequisites compact with no empty select or early amount error', async ({ page }) => {
    await gotoApprovalsWithList(page, 'empty');
    await page.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Tạo ủy quyền mua hàng' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Chưa có nhà cung cấp đã duyệt.', { exact: false })).toBeVisible();
    await expect(dialog.getByText('Chọn nhà cung cấp để xem báo giá.', { exact: false })).toBeVisible();
    await expect(dialog.getByText('Chưa có ngân sách mua hàng hợp lệ.', { exact: false })).toBeVisible();
    await expect(dialog.getByRole('combobox')).toHaveCount(0);
    await expect(dialog.getByRole('spinbutton', { name: 'Hạn mức mỗi đơn' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Tạo ở trạng thái tạm dừng', exact: true })).toBeDisabled();
    for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await expectCompactDelegationDialog(dialog, 2);
    }
    await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(dialog).toHaveCount(0);
});

test('R38 defers delegation lookups until needed and reuses a valid budget on reopen', async ({ page }) => {
    const reads: string[] = [];
    page.on('request', request => {
        const url = new URL(request.url());
        const resource = url.pathname.split('/').at(-1);
        if (request.method() === 'GET' && (resource === 'supplier-offers' || resource === 'budget-policies'
            || (resource === 'approvals' && url.searchParams.get('limit') === '100'))) reads.push(resource);
    });
    await gotoApprovalsWithList(page, 'populated');
    const create = page.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true });
    await expect(create).toBeEnabled();
    expect(reads).toEqual([]);

    await create.click();
    const dialog = page.getByRole('dialog', { name: 'Tạo ủy quyền mua hàng' });
    const budget = dialog.getByRole('combobox', { name: 'Ngân sách mua hàng đã bật và được duyệt' });
    await expect(budget).toHaveText('Chọn ngân sách');
    expect([...reads].sort()).toEqual(['approvals', 'budget-policies']);
    await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await create.click();
    await expect(budget).toContainText('budget-2');
    await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu');
    await expect(dialog.getByRole('combobox', { name: 'Báo giá nằm trong phạm vi' })).toHaveText('Chọn báo giá');
    expect(reads.filter(resource => resource === 'supplier-offers')).toHaveLength(1);
});

test('R38 revalidates cached delegation choices after reconnect before allowing a grant', async ({ page }) => {
    await page.addInitScript(() => {
        const Original = window.EventSource;
        window.EventSource = class extends Original {
            constructor(url: string | URL, options?: EventSourceInit) {
                super(url, options);
                window.addEventListener('r38-reconnect', () => this.dispatchEvent(new Event('open')));
            }
        };
    });
    await gotoApprovalsWithList(page, 'populated');
    const create = page.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Tạo ủy quyền mua hàng' });
    const budget = dialog.getByRole('combobox', { name: 'Ngân sách mua hàng đã bật và được duyệt' });
    const offers = dialog.getByRole('combobox', { name: 'Báo giá nằm trong phạm vi' });
    const submit = dialog.getByRole('button', { name: 'Tạo ở trạng thái tạm dừng', exact: true });
    await create.click();
    await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu');
    await expect(offers).toBeVisible();
    await expect(budget).toBeVisible();
    await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await page.getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await page.evaluate(() => {
        const hold = new Promise<void>(resolve => window.addEventListener('r38-release', () => resolve(), { once: true }));
        const fetcher = window.fetch;
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            if (url.pathname.endsWith('/budget-policies') || url.pathname.endsWith('/supplier-offers')) {
                await hold;
            }
            return fetcher(input, init);
        };
        window.dispatchEvent(new Event('r38-reconnect'));
    });
    await create.click();
    await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu');
    await expect(dialog.getByRole('status').filter({ hasText: 'Đang tải…' })).toHaveCount(2);
    await expect(budget).toHaveCount(0);
    await expect(offers).toHaveCount(0);
    await expect(submit).toBeDisabled();
    await page.evaluate(() => window.dispatchEvent(new Event('r38-release')));
    await expect(budget).toHaveText('Chọn ngân sách');
    await expect(offers).toHaveText('Chọn báo giá');
    await chooseOption(page, 'Ngân sách mua hàng đã bật và được duyệt', /budget-2/);
    await chooseOption(page, 'Báo giá nằm trong phạm vi', /offer-p1/);
    await page.keyboard.press('Escape');
    await expect(submit).toBeEnabled();

    const amount = dialog.getByRole('spinbutton', { name: 'Hạn mức mỗi đơn' });
    await amount.fill('200000');
    await page.evaluate(() => {
        window.dispatchEvent(new Event('offline'));
        window.dispatchEvent(new Event('r38-reconnect'));
    });
    await expect(submit).toBeDisabled();
    await expect(budget).toHaveCount(0);
    await expect(offers).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(budget).toContainText('budget-2');
    await expect(offers).toContainText('offer-p1');
    await expect(amount).toHaveValue('200000');
    await expect(submit).toBeEnabled();
});

test('R38 delegation fields prompt for a choice when lookups finish after opening', async ({ page }) => {
    await page.addInitScript(() => {
        const fetcher = window.fetch;
        const releaseLookups = new Promise<void>(resolve => {
            window.addEventListener('r38-release-lookups', () => resolve(), { once: true });
        });
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            if (url.origin === location.origin && /\/(agent-roles|warehouses|budget-policies)$/.test(url.pathname)) {
                await releaseLookups;
            }
            return fetcher(input, init);
        };
    });

    await gotoApprovalsWithList(page, 'populated');
    await page.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Tạo ủy quyền mua hàng' });
    await expect(dialog.getByRole('combobox', { name: 'Nhà cung cấp đã duyệt' })).toHaveText('Chọn nhà cung cấp');
    await expect(dialog.getByRole('status').filter({ hasText: 'Đang tải…' })).toHaveCount(3);
    await page.evaluate(() => { window.dispatchEvent(new Event('r38-release-lookups')); });

    await expect.soft(dialog.getByRole('combobox', { name: 'Vai trò mua hàng chịu trách nhiệm' })).toHaveText('Chọn vai trò mua hàng');
    await expect.soft(dialog.getByRole('combobox', { name: 'Kho đang hoạt động' })).toHaveText('Chọn kho');
    await expect.soft(dialog.getByRole('combobox', { name: 'Ngân sách mua hàng đã bật và được duyệt' })).toHaveText('Chọn ngân sách');
    await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu');
    const offers = dialog.getByRole('combobox', { name: 'Báo giá nằm trong phạm vi' });
    await expect.soft(offers).toHaveText('Chọn báo giá');
    await chooseOption(page, 'Báo giá nằm trong phạm vi', /offer-p1/);
    await page.keyboard.press('Escape');
    await expect(offers).toContainText('offer-p1');
    await expect(dialog.getByRole('button', { name: 'Tạo ở trạng thái tạm dừng', exact: true })).toBeDisabled();
});

test('R38 delegation can find an offer after the first lookup page', async ({ page }) => {
    await page.addInitScript(() => {
        const fetcher = window.fetch;
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            if (url.origin !== location.origin || !url.pathname.endsWith('/supplier-offers')) return fetcher(input, init);
            const cursor = url.searchParams.get('cursor');
            url.searchParams.delete('cursor');
            const response = await fetcher(url.href, init);
            if (!response.ok) return response;
            const body = await response.json();
            if (cursor) return Response.json({ ...body, page: { ...body.page, hasMore: false, nextCursor: null } });
            const [offer] = body.data;
            return Response.json({
                ...body,
                data: [{ ...offer, id: 'r38-other-offer', supplierId: 'r38-other-supplier' }],
                page: { ...body.page, hasMore: true, nextCursor: 'r38-offer-second-page' },
            });
        };
    });
    await gotoApprovalsWithList(page, 'populated');
    await page.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Tạo ủy quyền mua hàng' });
    await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu');
    await expect(dialog.getByText('Chưa thấy báo giá phù hợp trong phần đã tải.', { exact: false })).toBeVisible();
    await dialog.getByRole('button', { name: 'Tải thêm báo giá', exact: true }).click();
    await expect(dialog.getByRole('combobox', { name: 'Báo giá nằm trong phạm vi' })).toBeVisible();
    await chooseOption(page, 'Báo giá nằm trong phạm vi', /offer-p1/);
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('combobox', { name: 'Báo giá nằm trong phạm vi' })).toContainText('offer-p1');
});

test('FE020.F05 purchase delegation is bounded, saved paused, and requires a separate activation decision', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET' && new URL(request.url()).pathname.endsWith('/purchase-delegations'))
            writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    await gotoApprovalsWithList(page, 'populated');
    const panel = page.getByRole('heading', { name: 'Ủy quyền gửi đơn mua', exact: true });
    await expect(panel).toBeVisible();
    await page.getByRole('button', { name: 'Tạo ủy quyền có giới hạn', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Tạo ủy quyền mua hàng' });
    await expect(dialog).toContainText('Ủy quyền tạo ở trạng thái tạm dừng');
    await expect(dialog.getByRole('combobox', { name: 'Báo giá nằm trong phạm vi' })).toHaveCount(0);
    await chooseOption(page, 'Vai trò mua hàng chịu trách nhiệm', /agent-2/);
    await chooseOption(page, 'Nhà cung cấp đã duyệt', 'Xưởng hàng mẫu');
    await chooseOption(page, 'Kho đang hoạt động', /warehouse-01|MAIN/);
    await chooseOption(page, 'Báo giá nằm trong phạm vi', /offer-p1/);
    await page.keyboard.press('Escape');
    await chooseOption(page, 'Ngân sách mua hàng đã bật và được duyệt', /budget-2/);
    const amount = dialog.getByRole('spinbutton', { name: 'Hạn mức mỗi đơn' });
    await amount.fill('300000');
    await expect(amount).toHaveAccessibleDescription(/Không vượt/);
    const expiry = await page.evaluate(() => {
        const local = new Date();
        local.setDate(local.getDate() + 2);
        local.setHours(14, 35, 0, 0);
        const localDate = new Date(local.getTime() - local.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
        return { localDate, iso: local.toISOString() };
    });
    const expiryFields = dialog.getByRole('group', { name: 'Hết hạn vào' });
    await expiryFields.getByLabel('Ngày', { exact: true }).fill(expiry.localDate);
    await expiryFields.getByLabel('Giờ', { exact: true }).fill('14:35');
    await expect(dialog.getByRole('button', { name: 'Tạo ở trạng thái tạm dừng', exact: true })).toBeEnabled();
    for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectCompactDelegationDialog(dialog, 8);
    }
    expect(writes).toEqual([]);

    const response = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/purchase-delegations'));
    await dialog.getByRole('button', { name: 'Tạo ở trạng thái tạm dừng', exact: true }).click();
    const created = await response;
    expect(created.status(), await created.text()).toBe(201);
    expect(created.request().postDataJSON()).toMatchObject({ expiresAt: expiry.iso });
    expect((await created.json()).data).toMatchObject({ status: 'paused', toolId: 'purchase.send', agentId: 'agent-2', supplierId: 'supplier-01', warehouseId: 'warehouse-01', budgetPolicyId: 'budget-2', maxPerOrder: { amount: '300000', currency: 'VND' } });
    await expect(page.getByRole('table', { name: 'Ủy quyền gửi đơn mua' }).getByRole('row').filter({ hasText: 'Xưởng hàng mẫu' })).toContainText('Tạm dừng');
    expect(writes).toEqual(['POST /api/v2/shops/shop-demo/purchase-delegations']);
});

test('FE020.F06/H01 digest and dependency health panels show synthetic history without claiming workers are ready', async ({ page }) => {
    const writes: string[] = [];
    page.on('request', request => {
        if (request.method() !== 'GET' && new URL(request.url()).pathname.includes('/shops/')) writes.push(request.method());
    });
    const digestsWait = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.includes('/api/v2/') && new URL(response.url()).pathname.endsWith('/digests'));
    const healthWait = page.waitForResponse(response => response.request().method() === 'GET' && new URL(response.url()).pathname.includes('/api/v2/') && new URL(response.url()).pathname.endsWith('/operations-summary'));
    await gotoDemo(page, '/s/shop-demo/operations/digests');
    const [digestsResponse, healthResponse] = await Promise.all([digestsWait, healthWait]);
    expect(digestsResponse.status()).toBe(200);
    expect(healthResponse.status()).toBe(200);
    const digests = (await digestsResponse.json()).data as Array<{ id: string; text: string; status: string }>;
    const summary = (await healthResponse.json()).data as { health: Array<{ component: string; status: string; checkedAt: string | null; reason: string }> };

    await expect(page.getByRole('heading', { name: 'Bản tin & sức khỏe', exact: true })).toBeVisible();
    await expect(page.getByText('Đây là dữ liệu mô phỏng.', { exact: false })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bản tin & sức khỏe', exact: true })).toBeVisible();
    for (const digest of digests) {
        await expect(page.getByText(digest.id, { exact: false })).toBeVisible();
        await expect(page.getByText(digest.text, { exact: true })).toBeVisible();
        expect(digest.status).toBe('draft');
    }
    for (const check of summary.health) {
        expect(check.status).toBe('unknown');
        expect(check.checkedAt).toBeNull();
        await expect(page.getByText(check.component, { exact: true })).toBeVisible();
        await expect(page.getByText(check.reason, { exact: true })).toHaveCount(summary.health.filter(candidate => candidate.reason === check.reason).length);
    }
    await expect(page.getByText('Chưa kiểm tra thực tế', { exact: true })).toHaveCount(summary.health.length);
    await expect(page.getByText(/Chưa có API tạo\/sửa lịch bản tin/)).toBeVisible();
    expect(writes).toEqual([]);
});

test('FE020.F06/F07 links historical source work and shows the runbook on both operations routes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoDemo(page, '/s/shop-demo/operations/digests');
    await expect(page.getByRole('heading', { name: 'Bản tin & sức khỏe' })).toBeVisible();
    if (process.env.BOTSALES_OPERATIONS_BASELINE_DIR) {
        await expect(page.getByText('Meta', { exact: true })).toBeVisible();
        await page.screenshot({ path: process.env.BOTSALES_OPERATIONS_BASELINE_DIR + '/' + test.info().project.name + '-r52-before.png', fullPage: true });
    }
    await page.getByText('1 công việc đã hoàn tất', { exact: true }).click();
    await page.getByRole('link', { name: 'seed-workitem-10009' }).click();
    await expect(page).toHaveURL(/\/operations\?q=seed-workitem-10009$/);
    await expect(page.getByRole('region', { name: 'Công việc vận hành' }).getByRole('listitem')).toHaveCount(1);
    const checks = page.getByRole('region', { name: 'Trạng thái phụ thuộc' });
    await expect(checks.getByText('Meta', { exact: true })).toBeVisible();
    await checks.getByRole('link', { name: 'Hướng dẫn xử lý Meta' }).click();
    await expect(page).toHaveURL(/\/operations\/digests#runbook-messenger$/);
    await expect(page.getByRole('heading', { name: 'Messenger' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await gotoDemo(page, '/s/shop-second/operations/digests');
    await expect(page.getByText('b-digest-01 · phiên bản 1', { exact: true })).toBeVisible();
    await expect(page.getByText('Không có mục công việc được tham chiếu', { exact: true })).toBeVisible();
});
test('FE027.H08 restore and release readiness stay unknown without a verified rehearsal or deployment gate', async ({ page }) => {
    const readinessCalls: string[] = [];
    const writes: string[] = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (/\/readiness|\/restore-status/.test(path)) readinessCalls.push(`${request.method()} ${path}`);
        if (request.method() !== 'GET' && path.startsWith('/api/v2/')) writes.push(`${request.method()} ${path}`);
    });
    await gotoDemo(page, '/s/shop-demo/operations/digests');
    const preview = page.getByTestId('readiness-preview');
    await expect(preview).toContainText('Diễn tập khôi phục bản sao lưu');
    await expect(preview).toContainText('Kiểm tra freshness của artifact và revision');
    await expect(preview).toContainText('Gates triển khai và kết quả CI');
    await expect(preview).toContainText('Môi trường/provider sau khi khôi phục');
    await expect(preview.getByText('Chưa xác minh', { exact: true })).toHaveCount(4);
    await expect(preview).toContainText('không thể cấp tín hiệu cho phép phát hành');
    expect(readinessCalls).toEqual([]);
    expect(writes).toEqual([]);
});

for (const route of ['operations', 'operations/digests'] as const) {
    test(`FE020.F07 health refreshes fresh observations while ${route} stays open`, async ({ page }) => {
        await page.addInitScript(() => {
            const fetchThrough = window.fetch.bind(window);
            window.fetch = async (input, init) => {
                const url = new URL(input instanceof Request ? input.url : input, location.origin);
                if (url.pathname !== '/api/v2/shops/shop-demo/operations-summary') return fetchThrough(input, init);
                const response = await fetchThrough(input, init);
                const body = await response.json();
                const now = Date.now();
                const receivedAt = new Date(now).toISOString();
                body.data.health = [{
                    component: 'postgresql', label: 'PostgreSQL', status: 'healthy', reason: receivedAt,
                    checkedAt: receivedAt, expiresAt: new Date(now + 5000).toISOString(), maxAgeMs: 5000, runbook: 'database',
                }];
                return new Response(JSON.stringify(body), { status: response.status, headers: response.headers });
            };
        });
        await gotoDemo(page, `/s/shop-demo/${route}`);
        const panel = page.getByRole('region', { name: 'Trạng thái phụ thuộc' });
        const checkTime = panel.getByText(/^\d{4}-\d{2}-\d{2}T/);
        await expect(checkTime).toBeVisible();
        const firstReading = await checkTime.textContent();
        await expect(checkTime).not.toHaveText(firstReading ?? '', { timeout: 6500 });
        await expect(panel.getByText('Bình thường', { exact: true })).toBeVisible();
    });
}

test('FE020.F07 health presents distinct problems and can refresh after an expired result', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
        const fetchThrough = window.fetch.bind(window);
        let reads = 0;
        window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : input, location.origin);
            if (url.pathname !== '/api/v2/shops/shop-demo/operations-summary') return fetchThrough(input, init);
            const response = await fetchThrough(input, init);
            const body = await response.json();
            const now = Date.now();
            const checkedAt = new Date(now).toISOString();
            reads++;
            body.data.health = [
                { component: 'postgresql', label: 'PostgreSQL', status: 'healthy', reason: null, checkedAt,
                    expiresAt: new Date(now + (reads === 1 ? 100 : 5000)).toISOString(), runbook: 'database' },
                { component: 'worker', label: 'Worker', status: 'unknown', reason: 'Dấu kiểm đã hết hiệu lực.',
                    reasonCode: 'expired', checkedAt: new Date(now - 50_000).toISOString(), expiresAt: new Date(now - 20_000).toISOString(),
                    lagMs: 1_287_000, runbook: 'worker' },
                { component: 'ai', label: 'Kết nối AI', status: 'unknown', reason: 'Chưa có kết nối được quan sát.',
                    reasonCode: 'not_configured', checkedAt: null, expiresAt: null, runbook: 'ai' },
                { component: 'budget:ai_usage', label: 'Hạn mức AI', status: 'unknown', reason: 'Chưa có hạn mức đã phê duyệt.',
                    reasonCode: 'approval_missing', checkedAt, expiresAt: new Date(now + 5000).toISOString(), runbook: 'budgets' },
            ];
            return new Response(JSON.stringify(body), { status: response.status, headers: response.headers });
        };
    });
    await gotoDemo(page, '/s/shop-demo/operations/digests');
    const panel = page.getByRole('region', { name: 'Trạng thái phụ thuộc' });
    await expect(panel.getByText('Dữ liệu hết hạn', { exact: true })).toBeVisible();
    await expect(panel.getByText('Mất dấu báo sống', { exact: true })).toBeVisible();
    await expect(panel.getByText('Chưa cấu hình', { exact: true })).toBeVisible();
    await expect(panel.getByText('Chưa phê duyệt', { exact: true })).toBeVisible();
    await expect(panel.getByText('Sự kiện cũ nhất chờ 21 phút 27 giây', { exact: true })).toBeVisible();
    await expect(panel.getByRole('listitem').first()).toHaveCSS('border-bottom-width', '1px');
    await page.getByRole('button', { name: 'Kiểm tra lại', exact: true }).click();
    await expect(panel.getByText('Bình thường', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
