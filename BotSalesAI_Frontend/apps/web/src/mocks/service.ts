import operationIndex from '../../../../packages/contracts/src/operations.json';
import { sha256Text } from '../shared/api/sha256';
import { isShopTransition, permitsClosedShopWrite } from '../shared/model/shop-lifecycle';
import collections from './collections.json';
import { command, db, all, first, find, insert, resetDb, restoreDb, ensure, str, num, record, rows, strings, id, now, future, grantedPermissions, audit, MockFailure } from './database';
import type { Row, Input } from './database';
import { catalog } from './catalog';
import { orders } from './orders';
import { fulfillment } from './fulfillment';
import { markDelegatedPurchasesUnknown, procurement } from './procurement';
import { allTimeReportWindow, finance, cashflow, profitLoss } from './finance';
import { clearFileState, files, upload } from './files';
import { masters, visibleOrderAddress } from './masters';
import { shippingPolicyOperations } from './shipping-policy';
import { promotionCurrent, promotionDate, promotionOperations } from './promotions';
import type { EventEnvelope } from '@botsales/contracts';
export { MockFailure };
export const CSRF = 'botsales-demo-csrf-not-a-real-secret';
let loggedIn = true;
let permissionVersion = 1;
let role = 'owner';
const seen = new Map<string, {
    body: string;
    response: unknown;
}>();
export type Fault = 'none' | 'slow' | 'error' | 'error_persistent' | 'error_persistent_all' | 'empty' | 'empty_persistent' | 'stale' | 'unknown' | 'forbidden' | 'budget_exceeded' | 'tool_denied';
let fault: Fault = 'none';
type OperationFailure = { status: number; code: string; message: string };
const operationFailures = new Map<string, OperationFailure>();
const operationDelays = new Map<string, number | Promise<void>>();
type ChangeEvent = EventEnvelope;
let eventSequence = 0;
const listeners = new Set<(event: ChangeEvent) => void>();
export function subscribeChanges(listener: (event: ChangeEvent) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
const masterChanges: Record<string, {collection:string;resourceType:string;type:EventEnvelope['type']}> = {
    createOpeningBalance:{collection:'openingBalances',resourceType:'opening_balance',type:'opening_balance.updated'}, updateOpeningBalance:{collection:'openingBalances',resourceType:'opening_balance',type:'opening_balance.updated'}, postOpeningBalance:{collection:'openingBalances',resourceType:'opening_balance',type:'opening_balance.updated'},
    createJournal:{collection:'journals',resourceType:'journal',type:'journal.updated'}, postJournal:{collection:'journals',resourceType:'journal',type:'journal.updated'}, reverseJournal:{collection:'journals',resourceType:'journal',type:'journal.updated'},
    createAccountingPeriod:{collection:'periods',resourceType:'accounting_period',type:'accounting_period.updated'}, closeAccountingPeriod:{collection:'periods',resourceType:'accounting_period',type:'accounting_period.updated'}, reopenAccountingPeriod:{collection:'periods',resourceType:'accounting_period',type:'accounting_period.updated'},
    createWarehouse:{collection:'warehouses',resourceType:'warehouse',type:'warehouse.updated'}, updateWarehouse:{collection:'warehouses',resourceType:'warehouse',type:'warehouse.updated'}, archiveWarehouse:{collection:'warehouses',resourceType:'warehouse',type:'warehouse.updated'},
    createCustomerAddress:{collection:'addresses',resourceType:'customer_address',type:'customer_address.updated'}, updateCustomerAddress:{collection:'addresses',resourceType:'customer_address',type:'customer_address.updated'}, archiveCustomerAddress:{collection:'addresses',resourceType:'customer_address',type:'customer_address.updated'},
    createAccount:{collection:'accounts',resourceType:'account',type:'account.updated'}, updateAccount:{collection:'accounts',resourceType:'account',type:'account.updated'}, archiveAccount:{collection:'accounts',resourceType:'account',type:'account.updated'},
    createCustomerConsentChallenge:{collection:'consentChallenges',resourceType:'consent_challenge',type:'consent_challenge.updated'},
    exchangeConsentChallenge:{collection:'consentChallenges',resourceType:'consent_challenge',type:'consent_challenge.updated'},
    confirmConsentChallenge:{collection:'consentChallenges',resourceType:'consent_challenge',type:'consent_challenge.updated'},
    recordCustomerConsent:{collection:'consents',resourceType:'customer_consent',type:'customer_consent.updated'},
    createPurchaseDelegation:{collection:'purchaseDelegations',resourceType:'purchase_delegation',type:'purchase_delegation.updated'},
    updatePurchaseDelegation:{collection:'purchaseDelegations',resourceType:'purchase_delegation',type:'purchase_delegation.updated'},
    evaluatePurchaseSuggestion:{collection:'suggestions',resourceType:'purchase_suggestion',type:'purchase_suggestion.updated'},
    evaluatePurchaseOrder:{collection:'purchases',resourceType:'purchase_order',type:'purchase.updated'},
    evaluatePurchaseReservation:{collection:'purchaseDelegationReservations',resourceType:'purchase_reservation',type:'purchase_reservation.updated'},
};
function notify(shopId: string, op: string, resourceId: string) {
    const change=masterChanges[op], resource=change ? all(change.collection,shopId).find(row=>row.id===resourceId) : undefined;
    const sequence = ++eventSequence; const event: ChangeEvent = {
    eventId: `mock-${sequence}`, type: resource && change ? change.type : 'resync.required', schemaVersion: 2, shopId, resourceType: resource && change ? change.resourceType : 'shop', resourceId: resource ? str(resource.id) : shopId, resourceVersion: resource ? num(resource.version) : 0, occurredAt: now(), sequence
}; for (const listener of listeners)
    listener(event); }
export function setFault(value: Fault) { fault = value; }
export function setRole(value: string) { ensure(grantedPermissions(value).length > 0, 'Vai trò không có trong catalog.', 422); role = value; permissionVersion++; seen.clear(); }
export function resetService() { resetDb(); clearFileState(); seen.clear(); operationFailures.clear(); operationDelays.clear(); role = 'owner'; permissionVersion++; fault = 'none'; loggedIn = true; }
/** DEV/TEST ONLY. Injects a deterministic failure for one mock API operation. */
export function setOperationFailure(op: string, failure: OperationFailure | null) {
    if (failure)
        operationFailures.set(op, failure);
    else
        operationFailures.delete(op);
}
/** DEV/TEST ONLY. Delays one mock response for a duration or until the test releases it. */
export function setOperationDelay(op: string, delay: number | Promise<void> | null) {
    if (delay && (typeof delay !== 'number' || delay > 0))
        operationDelays.set(op, delay);
    else
        operationDelays.delete(op);
}
export function currentSession(): Row {
    ensure(loggedIn, 'Phiên đăng nhập đã kết thúc.', 401, 'UNAUTHENTICATED');
    return {
        user: { id: 'user-demo', displayName: 'Jokertrader · tài khoản mẫu', email: 'owner@example.test' }, csrfToken: CSRF, expiresAt: '2030-12-31T23:59:59Z', memberships: (db.members || []).filter(m => m.userId === 'user-demo').map(m => ({ ...m, roles: [role], permissions: grantedPermissions(role), permissionVersion }))
    };
}
const opMap: Record<string, {
    method: string;
    path: string;
    permission: string | null;
    requestSchema: string | null;
    responseSchema: string | null;
    status: number;
    headers: {
        name: string;
        required: boolean;
    }[];
}> = operationIndex;
const schemaToCollection = Object.fromEntries(Object.entries(collections).map(([collection, schema]) => [schema, collection]));
export type MockRequest = {
    op: string;
    path: Record<string, string>;
    query?: URLSearchParams;
    body?: unknown;
    headers?: Record<string, string>;
    origin?: string;
    form?: FormData;
};
export type MockResult = {
    status: number;
    data: unknown;
    commandId?: string;
    dropResponse?: boolean;
    cursorScope?: string;
};
async function read(op: string, input: Input): Promise<unknown> {
    const { shopId } = input;
    if (op === 'getFile')
        return files(op, input);
    if (op === 'getBotConfig')
        return { ...first('bots', shopId), providerPolicy: { failover: 'disabled', channelTokenBudget: null } };
    if (op === 'getPrivacyPolicy')
        return first('privacyPolicies', shopId);
    if (op === 'getNotificationPolicy')
        return first('notificationPolicies', shopId);
    if (op === 'getBotRevision') {
        const revision = all('botRevisions', shopId).find(r => String(r.revision) === input.path.revisionId || r.id === input.path.revisionId);
        ensure(revision, 'Không có phiên bản cấu hình.', 404);
        return revision;
    }
    if (op === 'listBotRevisions')
        return all('botRevisions', shopId);
    if (op === 'getDashboard') {
        const permissions = grantedPermissions(role);
        const summary = (states: string[]) => all('orders', shopId).filter(row => states.includes(str(row.orderState)))
            .sort((a, b) => str(b.updatedAt).localeCompare(str(a.updatedAt))).slice(0, 3)
            .map(({ id, fulfillmentState, total, updatedAt, customerId }) => ({ id, fulfillmentState, total, updatedAt,
                customerName: permissions.includes('customers.read') ? all('customers', shopId).find(row => row.id === customerId)?.displayName ?? null : null }));
        const stock = all('stock', shopId).sort((a, b) => num(a.available) - num(b.available) || str(a.sku).localeCompare(str(b.sku))).slice(0, 3)
            .map(({ id, sku, onHand, reserved, available }) => ({ id, sku, onHand, reserved, available }));
        return {
            shopId, asOf: now(), openConversations: all('conversations', shopId).filter(c => c.status === 'open').length, pendingOrders: all('orders', shopId).filter(o => ['draft', 'confirmed'].includes(str(o.orderState))).length, lowStockVariants: all('stock', shopId).filter(s => num(s.available) <= num(s.lowStockThreshold)).length, botStatus: first('bots', shopId).status, recognizedRevenue: permissions.includes('finance.read') ? profitLoss(shopId, allTimeReportWindow(shopId)).netSales : null, cashReceived: permissions.includes('finance.read') ? cashflow(shopId, allTimeReportWindow(shopId)).receipts : null, warnings: [],
            ...(permissions.includes('orders.read') && { pendingOrderRows: summary(['draft', 'confirmed']), completedOrderRows: summary(['completed']) }),
            ...(permissions.includes('inventory.read') && { availableStockRows: stock }),
        };
    }
    if (op === 'getOperationsSummary')
        return {
            asOf: now(), queuedTasks: all('workItems', shopId).filter(t => t.state === 'queued').length, overdueTasks: all('workItems', shopId).filter(t => t.dueAt && Date.parse(str(t.dueAt)) < Date.parse(now()) && !['completed', 'cancelled'].includes(str(t.state))).length, pendingApprovals: all('approvals', shopId).filter(a => a.status === 'pending').length, unknownCommands: all('commands', shopId).filter(c => c.status === 'unknown').length, roles: all('agentRoles', shopId), health: [['Meta', 'messenger'], ['AI provider', 'ai'], ['Worker', 'worker'], ['Thông báo điện thoại', 'notifications']].map(([component, runbook]) => ({ component, runbook, status: 'unknown', checkedAt: null, expiresAt: null, reason: 'Chưa có backend và kiểm tra tích hợp thật.' }))
        };
    if (op === 'getMarketingSummary') {
        const { marketingSummary } = await import('./marketing-report');
        return marketingSummary(input);
    }
    if (op === 'listPaymentReviews') {
        const { paymentReviews } = await import('./payment-reviews');
        return paymentReviews(input);
    }
    if (op === 'getReportSummary')
        return {
            shopId, asOf: now(), availableReports: ['inventory', 'orders', 'cashflow', 'profit_loss'].filter(type => grantedPermissions(role).includes(({ inventory: 'inventory.read', orders: 'orders.read', cashflow: 'finance.read', profit_loss: 'finance.read' } as Record<string, string>)[type] || '')),
            warnings: ['Dữ liệu trong CSV được chụp khi hệ thống xử lý yêu cầu xuất. Hệ thống chưa hỗ trợ xuất theo mốc xem báo cáo.'],
        };
    // This simulator has one actor (user-demo). Fail closed for command kinds whose
    // originating mutation permission cannot be established from the canonical contract.
    // A real server must additionally enforce actor/object and field-level ownership.
    const canReadCommand = (command: Row) => {
        const origin = opMap[str(command.kind)];
        return Boolean(origin && origin.method !== 'GET' && origin.permission && input.permissions?.includes(origin.permission));
    };
    if (op === 'getCommand') {
        const command = find('commands', input.id, shopId);
        ensure(canReadCommand(command), 'Bạn không có quyền xem nguồn của thao tác này.', 403, 'FORBIDDEN');
        return command;
    }
    const kind = input.query.get('kind') ?? '';
    const lookup = input.query.get('q');
    if (op === 'listCommands' && isShopTransition(kind) && lookup && /^[a-f0-9]{64}$/.test(lookup)) {
        const receipt = all('shopLifecycleReceipts', shopId).find(row => row.actorId === input.userId && row.kind === kind && row.digest === lookup);
        return all('commands', shopId).filter(row => row.id === receipt?.commandId && canReadCommand(row));
    }
    const responseSchema = opMap[op]?.responseSchema;
    const schema = responseSchema?.replace(/ListResponse$|Response$/, '');
    const collection = schema ? schemaToCollection[schema] : undefined;
    if (!collection)
        return undefined;
    if (responseSchema?.endsWith('ListResponse')) {
        let data = all(collection, shopId);
        if (op === 'listPromotions' && input.query.get('effective') === 'yes') {
            const date = promotionDate(shopId);
            data = data.filter(row => promotionCurrent(row, date));
        }
        if (op === 'listCommands') data = data.filter(canReadCommand);
        if (op === 'listPrepJobs') {
            const assignee = input.query.get('assignee');
            const tasks = new Map(all('workItems', shopId).map(task => [task.id, task]));
            data = data.map(prep => {
                const task = tasks.get(str(prep.workItemId));
                const dueAt = task?.dueAt ?? null;
                const elapsed = dueAt ? Date.parse(now()) - Date.parse(str(dueAt)) : 0;
                const overdueMinutes = elapsed > 0 && !['completed', 'cancelled'].includes(str(task?.state))
                    ? Math.ceil(elapsed / 60_000) : null;
                return { ...prep, dueAt, overdueMinutes };
            });
            if (assignee === 'me') data = data.filter(prep => prep.assigneeUserId === input.userId);
            if (assignee === 'unassigned') data = data.filter(prep => !prep.assigneeUserId);
        }
        if (op === 'listWorkItems') {
            const assignee = input.query.get('assignee');
            const due = input.query.get('due');
            const asOf = Date.parse(now());
            const overdue = (task: Row) => Boolean(task.dueAt) && Date.parse(str(task.dueAt)) <= asOf;
            if (assignee === 'me') data = data.filter(task => task.assigneeUserId === input.userId);
            if (assignee === 'unassigned') data = data.filter(task => !task.assigneeUserId);
            if (due === 'overdue') data = data.filter(overdue);
            if (due === 'unscheduled') data = data.filter(task => !task.dueAt);
            if (input.query.get('exception') === 'active') {
                data = data.filter(task => !['completed', 'cancelled'].includes(str(task.state))
                    && (task.state === 'blocked' || (task.state === 'queued' && !task.assigneeUserId)
                        || overdue(task)
                        || ['payment_mismatch', 'late_shipment', 'recovery'].includes(str(task.kind))));
            }
        }
        if (input.path.conversationId)
            data = data.filter(r => r.conversationId === input.path.conversationId);
        if (input.path.knowledgeId)
            data = data.filter(r => r.documentId === input.path.knowledgeId);
        for (const filter of ['status', 'state', 'orderId', 'customerId', 'variantId', 'warehouseId', 'supplierId', 'purchaseOrderId', 'kind', 'mode', 'channelId', 'assignedUserId']) {
            const value = input.query.get(filter);
            if (filter === 'customerId' && value !== null && (op === 'listShipments' || op === 'listServiceCases')) {
                ensure(/^[A-Za-z0-9_-]{1,128}$/.test(value) && input.query.getAll(filter).length === 1, 'Mã khách hàng không hợp lệ.', 400, 'INVALID_REQUEST');
                if (op === 'listShipments') {
                    ensure(input.permissions?.includes('customers.read') && input.permissions.includes('orders.read'),
                        'Bạn không có quyền xem vận đơn theo khách hàng.', 403, 'FORBIDDEN');
                    const orders = new Set(all('orders', shopId).filter(order => order.customerId === value).map(order => order.id));
                    data = data.filter(row => orders.has(row.orderId));
                    continue;
                }
            }
            if (value)
                data = data.filter(r => (r[filter] ?? r.orderState) === value);
        }
        if (op === 'listProducts' && input.query.has('categoryId'))
            data = data.filter(r => r.categoryId === input.query.get('categoryId'));
        if (op === 'listOrders') {
            for (const filter of ['fulfillmentState', 'paymentState'] as const) {
                const value = input.query.get(filter);
                if (value) data = data.filter(order => order[filter] === value);
            }
        }
        const search = input.query.get('q')?.toLocaleLowerCase('vi');
        if (search)
            data = data.filter(r => JSON.stringify(r).toLocaleLowerCase('vi').includes(search));
        if (collection === 'stock' && !grantedPermissions(role).includes('finance.read'))
            data = data.map(s => ({ ...s, unitCost: null, carryingValue: null }));
        if (collection === 'consentChallenges') {
            const { safeConsentChallenge } = await import('./privacy');
            data = data.map(safeConsentChallenge);
        }
        if (op === 'listStockMovements') {
            const products = input.permissions?.includes('catalog.read') ? all('products', shopId) : [];
            const variants = new Map(products.flatMap(product => rows(product.variants)
                .filter(variant => variant.shopId === shopId && !variant.archivedAt)
                .map(variant => [variant.id, { name: product.name + ' · ' + variant.name, sku: variant.sku }] as const)));
            const warehouses = new Map(all('warehouses', shopId).map(row => [row.id, row.code + ' · ' + row.name]));
            const members = input.permissions?.includes('conversations.read') ? all('members', shopId) : [];
            const actors = new Map(members.filter(member => member.status === 'active'
                && strings(member.roles).some(role => grantedPermissions(role).includes('conversations.reply')))
                .map(member => [member.userId, member.userId === input.userId ? record(currentSession().user).displayName : member.userId]));
            return data.map(row => {
                const variant = variants.get(row.variantId);
                const actorName = actors.get(row.actorId) ?? null;
                return {
                    ...row, variantName: variant?.name ?? null, variantSku: variant?.sku ?? null,
                    warehouseLabel: warehouses.get(row.warehouseId) ?? null, actorName,
                    redactedFields: [...(variant ? [] : ['variantName', 'variantSku']), ...(actorName === null ? ['actorName'] : [])],
                };
            });
        }
        if (op !== 'listOrders') return data;
        const customers = new Map(all('customers', shopId).map(customer => [customer.id, customer]));
        const canRead = input.permissions?.includes('customers.read');
        return data.map(order => {
            const customer = customers.get(order.customerId);
            const canSeeCustomer = canRead && customer && !customer.privacyErasedAt;
            const visible = visibleOrderAddress(order, shopId, canSeeCustomer ? customer : { redactedFields: ['addresses'] });
            const redactedFields = strings(visible.redactedFields);
            if (!canSeeCustomer && !redactedFields.includes('shippingAddressSnapshot')) redactedFields.push('shippingAddressSnapshot');
            if (redactedFields.includes('customerName')) return { ...visible, customerName: null, redactedFields };
            if (!canSeeCustomer || strings(customer.redactedFields).includes('displayName'))
                return { ...visible, customerName: null, redactedFields: [...redactedFields, 'customerName'] };
            return { ...visible, customerName: str(customer.displayName) };
        });
    }
    const found = find(collection, input.id, shopId);
    return collection === 'orders' ? visibleOrderAddress(found,shopId) : found;
}
let serial: Promise<unknown> = Promise.resolve();
/** Serialize mutation scenarios so the mock itself cannot double-commit concurrent commands. */
export function handle(request: MockRequest): Promise<MockResult> {
    const run = serial.then(() => execute(request));
    serial = run.catch(() => undefined);
    const delay = operationDelays.get(request.op);
    if (delay === undefined)
        return run;
    return run.then(async result => {
        await (typeof delay === 'number' ? new Promise<void>(resolve => setTimeout(resolve, delay)) : delay);
        return result;
    });
}
async function execute(request: MockRequest): Promise<MockResult> {
    const meta = opMap[request.op];
    ensure(meta, 'Thao tác không có trong hợp đồng.', 404);
    const headers = Object.fromEntries(Object.entries(request.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const body = record(request.body);
    const shopId = request.path.shopId || '';
    const key = Object.entries(request.path).filter(([k]) => k !== 'shopId').at(-1)?.[1] || shopId;
    const input: Input = {
        shopId, id: key, path: request.path, query: request.query || new URLSearchParams(), body, version: headers['if-match'] ? Number(headers['if-match'].replaceAll('"', '')) : undefined, userId: 'user-demo', permissions: grantedPermissions(role)
    };
    const mutating = meta.method !== 'GET';
    if (request.op === 'getCsrfToken')
        return { status: 200, data: { csrfToken: CSRF } };
    if (request.op === 'getSession')
        return { status: 200, data: currentSession() };
    if (mutating)
        ensure(headers['x-csrf-token'] === CSRF, 'Mã CSRF không hợp lệ.', 403, 'CSRF_INVALID');
    if (request.op === 'beginLogin') {
        loggedIn = true;
        return { status: 200, data: { authorizationUrl: `${request.origin || 'http://localhost:5173'}/workspaces`, expiresAt: future() } };
    }
    if (request.op === 'logout') {
        loggedIn = false;
        seen.clear();
        clearFileState();
        return { status: 204, data: undefined };
    }
    if (!['exchangeConsentChallenge', 'confirmConsentChallenge'].includes(request.op))
        currentSession();
    if (request.op === 'listShops') {
        const status = input.query.get('status') ?? 'active';
        ensure(['active', 'closed'].includes(status), 'Trạng thái cửa hàng không hợp lệ.', 422);
        const visible = new Set((db.members || []).filter(m => m.userId === input.userId && m.status === 'active').map(m => m.shopId));
        const keyword = input.query.get('q')?.trim().toLocaleLowerCase('vi') || '';
        return { status: 200, data: (db.shops || []).filter(shop => visible.has(shop.id) && shop.status === status && str(shop.name).toLocaleLowerCase('vi').includes(keyword)) };
    }
    if (request.op === 'createShop') {
        const created = insert('shops', 'Shop', '', { ...body, status: 'active', closedAt: null, id: id('shop'), defaultWarehouseId: id('warehouse'), policyVersion: 'unconfigured' });
        const newShop = str(created.id);
        insert('warehouses','Warehouse',newShop,{id:created.defaultWarehouseId,code:'MAIN',name:'Kho chính',addressLine:'Chưa thiết lập địa điểm kho',status:'active'});
        for (const account of all('accounts','shop-demo'))
            insert('accounts','Account',newShop,{code:account.code,name:account.name,group:account.group,status:'active',used:false});
        insert('members', 'Membership', newShop, { userId: input.userId, roles: ['owner'], permissions: grantedPermissions('owner'), permissionVersion: 1, status: 'active' });
        for (const [collection, schema] of [['bots', 'BotConfig'], ['privacyPolicies', 'PrivacyPolicy'], ['notificationPolicies', 'NotificationPolicy']] as const) {
            const example = (db[collection] || [])[0];
            if (example)
                insert(collection, schema, newShop, {
                    ...structuredClone(example), id: id(collection), shopId: newShop, ...(collection === 'bots' ? {
                        status: 'paused', connectionId: null, liveRevision: null, knowledgeRevisionIds: [], instructions: 'Chưa thiết lập', dailyBudget: null
                    } : collection === 'notificationPolicies' ? {
                        enabled: false, primaryUserIds: [], fallbackUserIds: [], fallbackChannel: 'none', quietHours: null, remindAfterMinutes: null, maxReminders: 0, urgentMayBypassQuietHours: false
                    } : { status: 'draft' })
                });
        }
        return { status: 201, data: created };
    }
    const currentShop = shopId ? find('shops', shopId, shopId) : undefined;
    const member = (db.members || []).find(m => m.shopId === shopId && m.userId === input.userId && m.status === 'active');
    if (shopId && !member) {
        if (['getShop', 'closeShop', 'reopenShop'].includes(request.op))
            throw new MockFailure(404, 'NOT_FOUND', 'Không tìm thấy cửa hàng.');
        throw new MockFailure(403, 'FORBIDDEN', 'Bạn không thuộc cửa hàng.');
    }
    if (meta.permission)
        ensure(grantedPermissions(role).includes(meta.permission), 'Bạn không có quyền thực hiện thao tác này.', 403, 'FORBIDDEN');
    const transition = isShopTransition(request.op);
    if (transition) {
        ensure(role === 'owner' && Array.isArray(member?.roles) && member.roles.includes('owner'), 'Chỉ chủ cửa hàng được thay đổi trạng thái.', 403, 'FORBIDDEN');
        ensure(headers['idempotency-key'], 'Thiếu khóa chống gửi lặp.', 400, 'REQUIRED_HEADER');
        ensure(request.body === undefined, 'Thao tác này không nhận nội dung.', 422);
    }
    if (request.op === 'getFile') {
        const file = find('files', request.path.fileId || '', shopId);
        const purpose = str(file.purpose);
        const readPermission: Record<string, string> = {
            product_image: 'catalog.read', product_import: 'catalog.import', knowledge_source: 'knowledge.read',
            bank_statement: 'finance.read', cod_statement: 'finance.read', conversation_media: 'conversations.read',
            preparation_issue_image: 'fulfillment.read', payment_evidence_image: 'finance.reconcile'
        };
        const permission = readPermission[purpose];
        if (purpose === 'preparation_issue_image') {
            const sheet = find('prepJobs', str(file.resourceId), shopId);
            ensure(permission && grantedPermissions(role).includes(permission) && rows(sheet.lines).some(line => line.issueEvidenceFileId === file.id),
                'Tệp chứng cứ không thuộc phiếu có quyền đọc.', 404);
        }
        ensure(permission && grantedPermissions(role).includes(permission), 'Bạn không có quyền đọc tệp theo mục đích gốc.', 403, 'FILE_READ_FORBIDDEN');
        if (purpose === 'payment_evidence_image') {
            ensure(file.resourceId && file.status === 'ready' && grantedPermissions(role).includes('finance.read') &&
                grantedPermissions(role).includes('finance.reconcile'), 'Tệp không có trong phạm vi đối soát.', 404);
            find('orders', str(file.resourceId), shopId);
        }
        if (purpose === 'conversation_media') {
            ensure(file.resourceId, 'Tệp media thiếu phạm vi hội thoại.', 403, 'FILE_SCOPE_MISMATCH');
            find('conversations', str(file.resourceId), shopId);
        }
    }
    const operationFailure = operationFailures.get(request.op);
    if (operationFailure)
        throw new MockFailure(operationFailure.status, operationFailure.code, operationFailure.message);
    if (request.op === 'createExport') {
        const sourcePermission = ({ inventory: 'inventory.read', orders: 'orders.read', cashflow: 'finance.read', profit_loss: 'finance.read' } as Record<string, string>)[str(body.reportType)];
        ensure(sourcePermission && grantedPermissions(role).includes(sourcePermission), 'Bạn không có quyền đọc nguồn dữ liệu của báo cáo này.', 403, 'SOURCE_PERMISSION_REQUIRED');
    }
    if (fault === 'budget_exceeded' && request.op === 'runPlayground') {
        fault = 'none';
        throw new MockFailure(429, 'BUDGET_EXCEEDED', 'Hạn mức AI mô phỏng đã đạt giới hạn; yêu cầu thử không tạo kết quả.');
    }
    if (fault === 'tool_denied' && request.op === 'runPlayground') {
        fault = 'none';
        throw new MockFailure(403, 'TOOL_NOT_ALLOWED', 'Công cụ yêu cầu không thuộc allowedToolIds; không thực thi thao tác.');
    }
    if (request.op === 'uploadFile') {
        const purpose = request.form?.get('purpose');
        ensure(typeof purpose === 'string', 'Cần chỉ định mục đích tải tệp.', 422, 'UPLOAD_PURPOSE_REQUIRED');
        const requiredPermission: Record<string, string> = {
            product_image: 'catalog.write', product_import: 'catalog.import', knowledge_source: 'knowledge.write',
            bank_statement: 'finance.reconcile', cod_statement: 'finance.reconcile', conversation_media: 'conversations.reply',
            preparation_issue_image: 'fulfillment.write', payment_evidence_image: 'finance.reconcile'
        };
        const permission = requiredPermission[purpose];
        ensure(permission, 'Mục đích tải tệp không được hỗ trợ.', 422);
        ensure(grantedPermissions(role).includes(permission), 'Bạn không có quyền tải loại tệp này.', 403, 'FORBIDDEN');
    }
    if (fault === 'slow') {
        fault = 'none';
        await new Promise(resolve => setTimeout(resolve, 1500));
    }
    if (fault === 'forbidden') {
        fault = 'none';
        throw new MockFailure(403, 'FORBIDDEN', 'Mô phỏng mất quyền của truy vấn này.');
    }
    if (fault === 'error') {
        fault = 'none';
        throw new MockFailure(503, 'SIMULATED_FAILURE', 'Lỗi dịch vụ mô phỏng. Đổi “Thử trạng thái” về bình thường để tiếp tục.');
    }
    if (fault === 'error_persistent_all')
        throw new MockFailure(503, 'SIMULATED_FAILURE', 'API mô phỏng đang lỗi liên tục.');
    if (fault === 'error_persistent' && request.op === 'listDevices')
        throw new MockFailure(503, 'SIMULATED_FAILURE', 'Danh sách thiết bị đang lỗi mô phỏng. Đổi “Thử trạng thái” về bình thường rồi thử tải lại.');
    if (request.op === 'estimateOrderDraft') {
        ensure(currentShop?.status !== 'closed', 'Cửa hàng đã đóng.', 409, 'SHOP_CLOSED');
        return { status: meta.status, data: await orders(request.op, input) };
    }
    if (fault === 'stale' && mutating) {
        fault = 'none';
        throw new MockFailure(412, 'STALE_VERSION', 'Mô phỏng dữ liệu bị thay đổi bởi người khác.');
    }
    const dedupeKey = [input.userId, shopId, request.op, headers['idempotency-key'] || ''].join('|');
    const formEntries: Array<[string, string | { name: string; type: string; size: number; sha256: string }]> = [];
    for (const [name, value] of request.form?.entries() || []) {
        if (value instanceof File) {
            const digest = await crypto.subtle.digest('SHA-256', await value.arrayBuffer());
            formEntries.push([name, {
                name: value.name, type: value.type, size: value.size,
                sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
            }]);
        }
        else formEntries.push([name, value]);
    }
    const canonicalBody = JSON.stringify({ path: request.path, body: request.body, form: formEntries, ...(transition ? { version: input.version } : {}) });
    const bodyHash = await sha256Text(canonicalBody);
    if (mutating && headers['idempotency-key']) {
        const previous = seen.get(dedupeKey);
        if (previous) {
            ensure(previous.body === bodyHash, 'Cùng khóa nhưng nội dung khác.', 409, 'IDEMPOTENCY_CONFLICT');
            return previous.response as MockResult;
        }
    }
    if (mutating && currentShop?.status === 'closed' && !permitsClosedShopWrite(request.op))
        throw new MockFailure(409, 'SHOP_CLOSED', 'Cửa hàng đã đóng. Chỉ có thể xem dữ liệu nghiệp vụ.');
    const previousShopStatus = currentShop?.status;
    const snapshot = structuredClone(db);
    try {
        let data: unknown = masters(request.op,input);
        if (data === undefined) data = shippingPolicyOperations(request.op, input);
        if (data === undefined) data = promotionOperations(request.op, input);
        if (data === undefined && /Stocktake$/.test(request.op) && meta.method !== 'GET') {
            const { stocktakeOperations } = await import('./stocktakes');
            data = stocktakeOperations(request.op, input);
        }
        if (data === undefined && /StockTransfer$/.test(request.op) && meta.method !== 'GET') {
            const { stockTransferOperations } = await import('./stock-transfers');
            data = stockTransferOperations(request.op, input);
        }
        if (data === undefined && /ConversationOrderDrafts?$/.test(request.op)) {
            const { conversationDraftOperations } = await import('./conversation-drafts');
            data = await conversationDraftOperations(request.op, input);
        }
        if (request.op === 'uploadFile') {
            ensure(request.form, 'Thiếu file.', 422);
            data = await upload(input, request.form);
        }
        else if (data === undefined && meta.method === 'GET')
            data = await read(request.op, input);
        if (data === undefined)
            data = catalog(request.op, input);
        if (data === undefined)
            data = await orders(request.op, input);
        if (data === undefined)
            data = fulfillment(request.op, input);
        if (data === undefined)
            data = await procurement(request.op, input);
        if (data === undefined)
            data = finance(request.op, input);
        if (data === undefined) {
            const { auxiliary } = await import('./auxiliary');
            data = await auxiliary(request.op, input);
        }
        if (data === undefined) {
            const { privacy } = await import('./privacy');
            data = await privacy(request.op, input);
        }
        if (data === undefined)
            data = files(request.op, input);
        if (meta.method === 'GET' && meta.responseSchema?.endsWith('ListResponse') && Array.isArray(data)
            && (fault === 'empty' || fault === 'empty_persistent')) {
            if (fault === 'empty') fault = 'none';
            data = [];
        }
        if (data === undefined)
            throw new MockFailure(501, 'NOT_SIMULATED', `Thao tác ${request.op} chưa được mô phỏng. Giao diện không ghi nhận thành công giả.`);
        const reorderEvents = request.op === 'evaluateReorder' ? {
            suggestionIds: (Array.isArray(record(record(data).result).suggestionIds) ? record(record(data).result).suggestionIds as unknown[] : []).map(str),
            purchaseOrderIds: (Array.isArray(record(record(data).result).purchaseOrderIds) ? record(record(data).result).purchaseOrderIds as unknown[] : []).map(str),
            reservationIds: (Array.isArray(record(record(data).result).reservationIds) ? record(record(data).result).reservationIds as unknown[] : []).map(str),
        } : null;
        if (mutating && (!transition || currentShop?.status !== previousShopStatus) && !['exchangeConsentChallenge', 'confirmConsentChallenge'].includes(request.op))
            audit(input, request.op, record(data).id ? { type: meta.responseSchema || 'command', id: record(data).id } : null);
        if (meta.responseSchema === 'OrderResponse') data = visibleOrderAddress(record(data),shopId);
        if (meta.responseSchema === 'OrderQuoteResponse') {
            const quote=record(data),order=find('orders',str(quote.orderId),shopId);
            data={...quote,shippingAddressSnapshot:visibleOrderAddress({customerId:order.customerId,shippingAddressSnapshot:quote.shippingAddressSnapshot},shopId).shippingAddressSnapshot};
        }
        if (transition) {
            const receipt = command(shopId, request.op, { type: 'shop', id: shopId });
            (db.shopLifecycleReceipts ??= []).push({ shopId, actorId: input.userId, kind: request.op, commandId: receipt.id,
                digest: await sha256Text(headers['idempotency-key']!) });
        }
        const result: MockResult = { status: meta.status, data: meta.status === 204 ? undefined : data };
        if ((request.op === 'listShipments' || request.op === 'listServiceCases') && input.query.has('customerId')) {
            result.cursorScope = [request.op, shopId, input.userId, permissionVersion, input.query.get('customerId')].join(':') + ':';
        }
        if (fault === 'unknown' && mutating && meta.responseSchema === 'CommandResponse') {
            fault = 'none';
            record(data).status = 'unknown';
            if (request.op === 'evaluateReorder') markDelegatedPurchasesUnknown(shopId, record(data));
            result.commandId = str(record(data).id);
        }
        if (mutating) {
            const resultData = record(data);
            const challengeId = str(resultData.challengeId) || str(resultData.id);
            const eventShopId = shopId || str(resultData.shopId) || str(db.consentChallenges?.find(row => row.id === challengeId)?.shopId) || str(db.consents?.find(row => row.id === resultData.consentRecordId)?.shopId);
            if (eventShopId) {
                notify(eventShopId,request.op,meta.responseSchema === 'CommandResponse' ? input.id : challengeId || str(resultData.id));
                if (request.op === 'evaluateReorder') {
                    for (const suggestionId of reorderEvents?.suggestionIds || []) notify(eventShopId, 'evaluatePurchaseSuggestion', suggestionId);
                    for (const purchaseId of reorderEvents?.purchaseOrderIds || []) notify(eventShopId, 'evaluatePurchaseOrder', purchaseId);
                    for (const reservationId of reorderEvents?.reservationIds || []) notify(eventShopId, 'evaluatePurchaseReservation', reservationId);
                }
                if (request.op === 'createPurchaseDelegation' || request.op === 'updatePurchaseDelegation')
                    notify(eventShopId, request.op, str(resultData.id));
                if (request.op === 'confirmConsentChallenge' && resultData.consentRecordId)
                    notify(eventShopId,'recordCustomerConsent',str(resultData.consentRecordId));
            }
        }
        // A batch evaluation can affect many resources; the public Command contract
        // only carries one ResourceRef, so keep its internal event IDs out of the API.
        if (request.op === 'evaluateReorder') record(data).result = null;
        if (mutating && headers['idempotency-key'])
            seen.set(dedupeKey, { body: bodyHash, response: structuredClone(result) });
        if (transition && fault === 'unknown') {
            fault = 'none';
            return { ...result, dropResponse: true };
        }
        return result;
    }
    catch (error) {
        restoreDb(snapshot);
        throw error;
    }
}
export function mockCustomerConfirmation(shopId: string, quoteId: string) {
    const quote = find('quotes', quoteId, shopId), order = find('orders', str(quote.orderId), shopId), customer = find('customers', str(order.customerId), shopId);
    ensure(order.conversationId && customer.externalIdentity, 'Cần đơn gắn với một hội thoại mẫu.');
    const message = insert('messages', 'Message', shopId, {
        conversationId: order.conversationId, direction: 'inbound', senderKind: 'customer', text: `[CONFIRM:${quoteId}] Khách mẫu xác nhận đúng bản báo giá này.`, status: 'delivered', clientMessageId: null, sourceEvidence: []
    });
    return {
        quoteId, quoteHash: quote.quoteHash, quoteVersion: quote.orderVersion, customerIdentityId: customer.externalIdentity, sourceMessageId: message.id
    };
}
