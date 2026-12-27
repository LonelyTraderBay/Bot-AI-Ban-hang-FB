import { useListReturn } from '@/shared/model/list-return';
import { ActionGroup, FormFields, PageSections, SectionGrid } from '../../shared/ui/composition';
import { useEffect, useState } from 'react';
import { visualSx } from '@/shared/ui/visual';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import type { OrderQuote, CustomerConfirmationRequest, CustomerConfirmation } from '@botsales/contracts';
import { schemaCatalog } from '@botsales/contracts';
import { ApiError } from '@/shared/api/errors';
import { useApi, useCommand } from '@/shared/api/hooks';
import { referenceLabel } from '@/shared/api/reference-label';
import { useScope, useCan } from '@/shared/model/scope';
import { currentSearchParams, useListQuery } from '@/shared/model/filters';
import { labels } from '@/shared/model/labels';
import { codePointLength, dateTime, productNameWithoutSku } from '@/shared/model/format';
import { PageHeader, Panel, DataTable, QueryState, Toolbar, Pager, Status, Amount, MutationButton, EditDialog, ErrorNotice, ConfirmDialog, RouteLink, DetailLine, CopyableCode } from '@/shared/ui/components';
import { layoutSx } from '@/shared/ui/layout';
import { DraftForm } from './draft-form';
import { ReturnsPage as ReturnsView } from './returns';

export function loadConversationDraftPanel() {
    return import('./conversation-draft-panel').then(module => ({ default: module.ConversationDraftPanel }));
}

function requiresFreshQuote(error: unknown): error is ApiError {
    return error instanceof ApiError && error.status === 409 &&
        (error.code === 'PRICE_CHANGED' || error.code === 'QUOTE_EXPIRED');
}

function OrderCustomerName({ customerId }: { customerId: string }) {
    const customer = useApi('getCustomer', { path: { customerId } });
    return <>{customer.data?.data.displayName || `Mã khách hàng: ${customerId}`}</>;
}

function OrderWarehouseName({ warehouseId }: { warehouseId: string }) {
    const warehouse = useApi('getWarehouse', { path: { warehouseId } });
    const record = warehouse.data?.data;
    return referenceLabel('kho', warehouse, record && (record.name + ' · ' + record.code));
}

export function OrdersPage() {
    const { shop } = useScope();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const canReadCustomers = useCan('customers.read');
    const canReadDrafts = useCan('conversations.read');
    const [params, setParams] = useSearchParams();
    const active = canReadDrafts && params.get('tab') === 'drafts';
    const customerScoped = !active && Boolean(params.get('customerId'));
    const list = useApi('listOrders', { query: useListQuery('listOrders') }, !active);
    const drafts = useApi('listConversationOrderDrafts', { query: useListQuery('listConversationOrderDrafts', 'draftCursor') }, active);
    return <>
        <PageHeader title="Đơn hàng" subtitle={customerScoped ? 'Đang lọc theo khách hàng.' : undefined}
            primaryAction={<MutationButton permission="orders.write" variant="contained" appearance="compactFace" onClick={() => navigate(`/s/${shop.id}/orders/new`)}>Tạo đơn hàng</MutationButton>}
            actions={customerScoped ? <Button size="small" onClick={() => setParams(current => {
                const next = new URLSearchParams(current);
                next.delete('customerId');
                next.delete('cursor');
                return next;
            })}>Bỏ lọc khách</Button> : undefined} />
        {canReadDrafts && <Tabs aria-label="Nhóm đơn hàng" value={active ? 'drafts' : 'orders'} onChange={(_, value: string) => {
            const next = currentSearchParams(params, pathname);
            if (value === 'drafts') next.set('tab', value);
            else next.delete('tab');
            setParams(next);
        }}>
            <Tab value="orders" label="Đơn hàng" /><Tab value="drafts" label="Đang nhập" />
        </Tabs>}
        {active ? <Panel>
            <Toolbar operation="listConversationOrderDrafts" cursorParam="draftCursor" placeholder="Tìm khách hoặc mã hội thoại…" />
            <QueryState query={drafts} pendingProfile="section">{drafts.data && <>
                <DataTable mobile={{ layout: 'cards', titleKey: 'customer', summaryKeys: ['updated'], actionKey: 'action' }} label="Đơn đang nhập"
                    rows={drafts.data.data} rowKey={row => row.id} empty="Chưa có đơn đang nhập." columns={[
                        { key: 'customer', label: 'Khách', render: row => row.customerName ?? row.conversationId },
                        { key: 'updated', label: 'Lần lưu gần nhất', render: row => dateTime(row.savedAt, shop.timezone) },
                        { key: 'action', label: 'Hội thoại', render: row => <RouteLink to={`/s/${shop.id}/inbox/${encodeURIComponent(row.conversationId)}?view=order-draft`}>Mở hội thoại</RouteLink> },
                    ]} />
                <Pager page={drafts.data.page} cursorParam="draftCursor" siblingCursorParams={['cursor']} />
            </>}</QueryState>
        </Panel> : <Panel>
            <Toolbar operation="listOrders" placeholder="Tìm mã đơn hoặc khách hàng…" filterGroup={{ label: 'Bộ lọc đơn hàng', presentation: 'dialog', filters: [
                { name: 'status', label: 'Trạng thái đơn', pinned: true, options: [
                    { value: 'draft', label: 'Bản nháp' }, { value: 'confirmed', label: 'Chờ xử lý' },
                    { value: 'completed', label: 'Hoàn tất' }, { value: 'cancelled', label: 'Đã hủy' },
                ] },
                { name: 'fulfillmentState', label: 'Giao hàng', options: schemaCatalog.components.schemas.Order.properties.fulfillmentState.enum.map(value => ({ value, label: labels[value] ?? value })) },
                { name: 'paymentState', label: 'Thanh toán', options: schemaCatalog.components.schemas.Order.properties.paymentState.enum.map(value => ({ value, label: labels[value] ?? value })) },
                { name: 'sort', label: 'Thứ tự', options: [{ value: 'createdAt:asc', label: 'Cũ nhất trước' }] },
            ] }} />
            <QueryState query={list} pendingProfile="section">{list.data && <>
                <DataTable density="compact" label="Danh sách đơn hàng" rows={list.data.data} rowKey={order => order.id}
                    mobile={{ layout: 'cards', titleKey: 'id', statusKey: 'order', summaryKeys: ['shipping', 'payment', 'total'], actionKey: 'action' }} columns={[
                        { key: 'id', label: 'Mã đơn', render: order => <Stack sx={{ overflowWrap: 'anywhere' }}>
                            <Typography fontWeight={visualSx.typography.fontWeight.strong}>{order.id}</Typography>
                            <Typography variant="caption" color="text.secondary">{dateTime(order.createdAt, shop.timezone)}</Typography>
                        </Stack> },
                        { key: 'customer', label: 'Khách', render: order => {
                            const fallback = `Mã khách hàng: ${order.customerId}`;
                            if (!canReadCustomers) return fallback;
                            const name = order.redactedFields.includes('customerName') ? null : order.customerName;
                            return <RouteLink to={`/s/${shop.id}/customers/${encodeURIComponent(order.customerId)}`}>
                                {name === undefined ? <OrderCustomerName customerId={order.customerId}/> : name || fallback}
                            </RouteLink>;
                        } },
                        { key: 'order', label: 'Trạng thái đơn', render: order => <Status value={order.orderState}/> },
                        { key: 'shipping', label: 'Giao hàng', render: order => <Status value={order.fulfillmentState}/> },
                        { key: 'payment', label: 'Thanh toán', render: order => <Status value={order.paymentState}/> },
                        { key: 'total', label: 'Tổng tiền', align: 'right', render: order => <Amount value={order.total}/> },
                        { key: 'action', label: 'Thao tác', render: order => <RouteLink to={`/s/${shop.id}/orders/${encodeURIComponent(order.id)}`}>Xem đơn</RouteLink> },
                    ]} />
                <Pager page={list.data.page} siblingCursorParams={['draftCursor']} />
            </>}</QueryState>
        </Panel>}
    </>;
}
export function NewOrderPage() {
    const { shop } = useScope();
    const navigate = useNavigate();
    return <>
        <PageHeader title="Tạo đơn hàng" subtitle="Lưu nháp trước, sau đó báo giá và xác nhận khách."
            primaryAction={<RouteLink to={`/s/${shop.id}/orders`}>Danh sách đơn</RouteLink>} />
        <DraftForm onSaved={order => navigate(`/s/${shop.id}/orders/${encodeURIComponent(order.id)}`)} />
    </>;
}
export function OrderDetailPage({ simulateCustomerConfirmation }: {
    simulateCustomerConfirmation?: (shopId: string, quoteId: string) => Promise<CustomerConfirmationRequest>;
}) {
    const { orderId = '' } = useParams();
    const { shop } = useScope();
    const listHref=useListReturn(`/s/${shop.id}/orders`);
    const get = useApi('getOrder', { path: { orderId } });
    const order = get.data?.data;
    const canReadConversations = useCan('conversations.read');
    const canReadCustomers = useCan('customers.read');
    const canReadInventory = useCan('inventory.read');
    const canReadFulfillment = useCan('fulfillment.read');
    const [revealedOrderId, setRevealedOrderId] = useState<string | null>(null);
    const fullOrderId = order?.id ?? orderId;
    const revealOrderId = fullOrderId.length > 24;
    const quoteOp = useCommand('quoteOrder', ['getOrder']);
    const record = useCommand('recordCustomerConfirmation', []);
    const confirm = useCommand('confirmOrder', ['getOrder', 'listOrders', 'listStockSnapshots', 'getDashboard', 'listWorkItems', 'listNotifications', 'listPrepJobs', 'getMarketingSummary', 'listPaymentReviews']);
    const cancel = useCommand('cancelOrder', ['getOrder', 'listOrders', 'listPaymentReviews', 'getMarketingSummary', 'listStockSnapshots', 'listStockMovements', 'getDashboard', 'listWorkItems', 'listPrepJobs']);
    const pay = useCommand('payOrder', ['getOrder', 'listOrders', 'getCashflow', 'listFinanceEntries', 'listDebtItems', 'listJournals', 'getLedger', 'getTrialBalance', 'getBalanceSheet', 'getDashboard', 'listPaymentReviews']);
    const refund = useCommand('refundOrder', ['getOrder', 'listOrders', 'getCashflow', 'listFinanceEntries', 'listJournals', 'getLedger', 'getTrialBalance', 'getBalanceSheet', 'getDashboard', 'listPaymentReviews']);
    const [quote, setQuote] = useState<OrderQuote | null>(null), [confirmation, setConfirmation] = useState<CustomerConfirmation | null>(null), [editing, setEditing] = useState(false), [action, setAction] = useState<'cancel' | 'pay' | 'refund' | 'evidence' | null>(null), [error, setError] = useState<Error | null>(null);
    const [editBusy, setEditBusy] = useState(false);
    const [hash, setHash] = useState(''), [identity, setIdentity] = useState(''), [messageId, setMessage] = useState(''), [amount, setAmount] = useState(''), [reference, setReference] = useState(''), [evidenceRef, setEvidence] = useState(''), [reason, setReason] = useState('');
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [serverOffsetMs, setServerOffsetMs] = useState(0);
    const synchronizeApiTime = (asOf: string) => {
        const apiTime = Date.parse(asOf);
        if (Number.isFinite(apiTime)) {
            const receivedAt = Date.now();
            setNowMs(receivedAt);
            setServerOffsetMs(apiTime - receivedAt);
        }
    };
    useEffect(() => {
        if (!quote)
            return;
        const timer = window.setInterval(() => setNowMs(Date.now()), 1_000);
        return () => window.clearInterval(timer);
    }, [quote]);
    const effectiveNowMs = nowMs + serverOffsetMs;
    const quoteExpired = !!quote && Date.parse(quote.expiresAt) <= effectiveNowMs;
    const confirmationExpired = !!confirmation && (confirmation.status !== 'valid' || Date.parse(confirmation.expiresAt) <= effectiveNowMs);
    const discardRejectedQuote = (failure: unknown) => {
        if (!requiresFreshQuote(failure))
            return;
        setQuote(null);
        setConfirmation(null);
        setHash('');
        setIdentity('');
        setMessage('');
        setAction(null);
        setError(failure);
    };
    useEffect(() => { if (order && quote && order.version !== quote.orderVersion) {
        setQuote(null);
        setConfirmation(null);
    } }, [order, quote]);
    const collect = async () => { if (!quote)
        return; try {
        const r = await record.execute({ path: { orderId }, body: { quoteId: quote.id, quoteHash: hash, quoteVersion: quote.orderVersion, customerIdentityId: identity, sourceMessageId: messageId } });
        synchronizeApiTime(r.meta.asOf);
        setConfirmation(r.data);
        setAction(null);
    }
    catch (failure) { discardRejectedQuote(failure); } };
    const mockConfirm = async () => { if (!quote || !simulateCustomerConfirmation)
        return; try {
        const evidence = await simulateCustomerConfirmation(shop.id, quote.id);
        setHash(evidence.quoteHash);
        setIdentity(evidence.customerIdentityId);
        setMessage(evidence.sourceMessageId);
        const r = await record.execute({ path: { orderId }, body: evidence });
        synchronizeApiTime(r.meta.asOf);
        setConfirmation(r.data);
    }
    catch (e) {
        setError(e instanceof Error ? e : new Error('Không tạo được bằng chứng mẫu'));
    } };
    return <>
        <PageHeader title={revealOrderId ? 'Chi tiết đơn hàng' : `Đơn ${fullOrderId}`}
            primaryAction={canReadConversations && order?.conversationId
                ? <RouteLink to={`/s/${shop.id}/inbox/${encodeURIComponent(order.conversationId)}`}>Mở hội thoại</RouteLink>
                : undefined}
            actions={<>
                {order && revealOrderId && <Button onClick={() => setRevealedOrderId(order.id)}>Xem mã đơn hàng</Button>}
                <RouteLink to={listHref}>Danh sách đơn</RouteLink>
            </>} />
        <QueryState query={get} pendingProfile="section">{order && <>
 <ErrorNotice error={error || quoteOp.error || (requiresFreshQuote(record.error) ? null : record.error) || (requiresFreshQuote(confirm.error) ? null : confirm.error)}/>{editing ? <EditDialog width="wide" allowEditsWhileBusy open title="Sửa đơn nháp" busy={editBusy} onClose={() => setEditing(false)} actions={({ requestClose, busy }) => <Button disabled={busy} onClick={requestClose}>Đóng chỉnh sửa</Button>}><DraftForm initial={order} onBusyChange={setEditBusy} onSaved={() => { setEditBusy(false); setEditing(false); setQuote(null); setConfirmation(null); }}/></EditDialog> : <>
  <PageSections>
    <Panel bodyMode="inset">
        <SectionGrid role="region" aria-label="Trạng thái đơn hàng" columns="repeat(auto-fit, minmax(min(100%, 6.5em), 1fr))" rhythm="content" shrinkChildren>
            {[
                { label: 'Đơn hàng', value: order.orderState },
                { label: 'Giao hàng', value: order.fulfillmentState },
                { label: 'Thanh toán', value: order.paymentState },
            ].map(status => <Box key={status.label}>
                <Typography component="div" variant="caption" color="text.secondary">{status.label}</Typography>
                <Status value={status.value}/>
            </Box>)}
        </SectionGrid>
    </Panel>
    <SectionGrid alignItems="start" columns={{ xs: 'minmax(0, 1fr)', md: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
        <Panel title="Khách và giao hàng" bodyMode="inset" action={canReadCustomers &&
            <ActionGroup justifyContent={{ xs: 'flex-start', sm: 'flex-end' }}>
                <RouteLink to={`/s/${shop.id}/customers/${encodeURIComponent(order.customerId)}`}>
                    <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere', textAlign: 'start' }}>
                        <OrderCustomerName customerId={order.customerId}/>
                    </Box>
                </RouteLink>
            </ActionGroup>}>
            {!canReadCustomers && <DetailLine label="Khách">{`Mã khách hàng: ${order.customerId}`}</DetailLine>}
            <DetailLine label="Địa chỉ">{order.shippingAddressSnapshot
                ? [order.shippingAddressSnapshot.label, order.shippingAddressSnapshot.recipient, order.shippingAddressSnapshot.line1, order.shippingAddressSnapshot.province].filter(Boolean).join(' · ')
                : (order.shippingAddressId ? `Mã địa chỉ: ${order.shippingAddressId}` : 'Chưa có địa chỉ được xác minh')}</DetailLine>
            <DetailLine label="Kho xuất">{canReadInventory
                ? <OrderWarehouseName warehouseId={order.warehouseId}/>
                : 'Không có quyền xem kho'}</DetailLine>
            <DetailLine label="Phương thức thanh toán">{order.paymentMethod === 'cod' ? 'COD' : 'Trả trước'}</DetailLine>
            <ActionGroup alignItems="center" beforeGap="detail" flexWrap="wrap">
                <Typography variant="caption">Phiên bản {order.version}</Typography>
                {canReadFulfillment && order.orderState !== 'cancelled' && order.prepTaskId &&
                    <RouteLink to={`/s/${shop.id}/fulfillment`}>Chuẩn bị đơn</RouteLink>}
            </ActionGroup>
        </Panel>
        <Panel title="Giá trị đơn hàng" bodyMode="inset">
            <DetailLine label="Tổng tiền"><Typography component="div" variant="h4"><Amount wrap value={order.total}/></Typography></DetailLine>
            {order.shippingRate && <DetailLine label="Phí giao đã báo"><Amount wrap value={order.shippingRate.fee} /> · {order.shippingRate.serviceName}</DetailLine>}
            {order.promotion && <DetailLine label="Ưu đãi trên đơn">{order.promotion.name} · giảm <Amount wrap value={order.promotion.discount} /></DetailLine>}
        </Panel>
    </SectionGrid>
    <Panel title="Sản phẩm trong đơn">
        <DataTable mobile={{ layout: 'cards', titleKey: 'name', summaryKeys: ['qty', 'price', 'total'] }} label="Sản phẩm trong đơn" rows={order.lines} rowKey={line => line.id} columns={[
            { key: 'name', label: 'Sản phẩm / SKU', render: line => {
                const sku = line.sku.trim();
                const name = productNameWithoutSku(line.name, sku);
                return <Stack>
                    <Typography fontWeight={visualSx.typography.fontWeight.strong}>{name || sku}</Typography>
                    {name && sku && <Typography variant="caption">{sku}</Typography>}
                </Stack>;
            } },
            { key: 'qty', label: 'Số lượng', align: 'right', render: line => line.quantity },
            { key: 'price', label: 'Đơn giá', align: 'right', render: line => <Amount value={line.unitPrice}/> },
            { key: 'total', label: 'Thành tiền', align: 'right', render: line => <Amount value={line.lineTotal}/> },
        ]} />
    </Panel>
  </PageSections>
 <ActionGroup direction="row" beforeGap="form"><MutationButton permission="orders.write" allowedActions={order.allowedActions} action="edit" onClick={() => setEditing(true)}>Sửa đơn nháp</MutationButton><MutationButton permission="orders.write" allowedActions={order.allowedActions} action="quote" variant="contained" busy={quoteOp.pending} disabled={record.pending || confirm.pending} onClick={async () => { try {
                const r = await quoteOp.execute({ path: { orderId }, version: order.version });
                synchronizeApiTime(r.meta.asOf);
                setQuote(r.data);
                setConfirmation(r.data.customerConfirmation ?? null);
                setError(null);
                setHash(typeof r.data.quoteHash === 'string' ? r.data.quoteHash : '');
            }
            catch { /* errors visible */ } }}>Lấy báo giá hiện tại</MutationButton><MutationButton permission="orders.write" allowedActions={order.allowedActions} action="cancel" color="error" onClick={() => setAction('cancel')}>Hủy đơn</MutationButton><MutationButton permission="finance.post" allowedActions={order.allowedActions} action="record_payment" onClick={() => { setAmount(order.total?.amount || ''); setReason(''); setReference(''); setEvidence(''); setAction('pay'); }}>Ghi nhận tiền đã thu</MutationButton><MutationButton permission="finance.refund" allowedActions={order.allowedActions} action="request_refund" onClick={() => { setAmount(''); setReason(''); setReference(''); setEvidence(''); setAction('refund'); }}>Ghi nhận khoản đã hoàn</MutationButton>{order.allowedActions.includes('request_return') && <RouteLink to={`/s/${shop.id}/returns?orderId=${order.id}`}>Tạo yêu cầu trả hàng</RouteLink>}</ActionGroup>
 {quote && <Panel title="Báo giá và xác nhận khách" subtitle={`Bản đơn ${quote.orderVersion} · Hết hạn ${dateTime(quote.expiresAt, shop.timezone)}`} bodyMode="inset" beforeGap="section"><Stack sx={layoutSx.query.stateGap}><DetailLine label="Tiền hàng"><Amount wrap value={quote.total} /></DetailLine>
                {quote.shippingRate ? <DetailLine label="Phí giao dự kiến"><Amount wrap value={quote.shippingRate.fee} /> · {quote.shippingRate.serviceName}</DetailLine> : <Typography color="text.secondary">Phí giao cần được xác minh riêng.</Typography>}{quote.promotion && <DetailLine label="Ưu đãi trên báo giá">{quote.promotion.name} · giảm <Amount wrap value={quote.promotion.discount} /></DetailLine>}{quote.warnings.map((w, i) => <Alert key={i} severity="info">{w}</Alert>)}<Typography variant="body2">Mã báo giá: {quote.id}</Typography><Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>Hash do server cung cấp: {hash || 'Chưa có. Backend phải cung cấp hash và bằng chứng khách trước khi chốt.'}</Typography>{quoteExpired && <Alert severity="warning">Báo giá đã hết hạn. Lấy báo giá mới và xác nhận lại với khách trước khi chốt.</Alert>}{confirmation ? <Alert severity={confirmationExpired ? 'warning' : 'success'}>{confirmationExpired ? 'Bằng chứng khách đã hết hạn hoặc bị thay thế. Cần ghi nhận xác nhận cho báo giá hiện tại.' : `Đã ghi nhận bằng chứng ${confirmation.id}. Xác nhận lại giá/tồn khi chốt đơn.`}</Alert> : <ActionGroup direction="row" ><Button onClick={() => setAction('evidence')}>Nhập bằng chứng xác nhận khách</Button>{simulateCustomerConfirmation && <Button variant="outlined" disabled={record.pending} onClick={() => void mockConfirm()}>Mô phỏng khách đồng ý báo giá</Button>}</ActionGroup>}<MutationButton permission="orders.confirm" allowedActions={order.allowedActions} action="confirm" variant="contained" disabled={!confirmation || quoteExpired || confirmationExpired || quoteOp.pending} busy={confirm.pending} onClick={async () => { if (!confirmation || quoteExpired || confirmationExpired)
                return; try {
                await confirm.execute({
                    path: { orderId }, version: order.version, body: { expectedVersion: order.version, quoteId: quote.id, customerConfirmationId: confirmation.id }
                });
                setQuote(null);
                setConfirmation(null);
            }
            catch (failure) { discardRejectedQuote(failure); } }}>Xác nhận đơn & giữ hàng</MutationButton></Stack></Panel>}
 </>}</>}</QueryState>
  {order && <EditDialog open={revealedOrderId === order.id} title="Mã đơn hàng" width="compact" onClose={() => setRevealedOrderId(null)} cancelLabel="Đóng" actions={null}>
      <CopyableCode value={order.id} label="mã đơn hàng" />
  </EditDialog>}
 <ConfirmDialog open={action === 'cancel'} title="Hủy đơn hàng" confirmLabel="Hủy đơn hàng" description={`Đơn ${orderId}: hủy xử lý mới và giải phóng lượng hàng giữ khi đủ điều kiện. Nếu đã lấy hoặc đóng gói, kiểm hàng và đưa hàng về vị trí bán được trước khi xác nhận hủy.`} requireReason onClose={() => setAction(null)} busy={cancel.pending} error={cancel.error} onConfirm={reason => cancel.execute({ path: { orderId }, version: order?.version, body: { expectedVersion: order?.version || 1, reason } })}/>
 <EditDialog open={action === 'evidence'} title="Bằng chứng xác nhận từ khách" onClose={() => setAction(null)} busy={record.pending} actions={<Button variant="contained" disabled={!/^[a-f0-9]{64}$/.test(hash) || !identity || !messageId || record.pending} onClick={() => void collect()}>Ghi nhận bằng chứng</Button>}><ErrorNotice error={record.error}/><FormFields ><Alert severity="warning">Không dùng lời AI “khách đã đồng ý” để xác nhận. Cần định danh và tin nhắn khách thực sự xác nhận đúng báo giá.</Alert><TextField label="Hash báo giá từ backend" value={hash} onChange={e => setHash(e.target.value)}/><TextField label="Định danh khách" value={identity} onChange={e => setIdentity(e.target.value)}/><TextField label="Mã tin nhắn xác nhận" value={messageId} onChange={e => setMessage(e.target.value)}/></FormFields></EditDialog>
 <EditDialog open={action === 'pay' || action === 'refund'} title={action === 'pay' ? 'Ghi nhận tiền đã thu' : 'Ghi nhận tiền đã hoàn'} onClose={() => setAction(null)} busy={pay.pending || refund.pending} actions={<Button variant="contained" disabled={!/^\d+(\.\d{1,4})?$/.test(amount) || !evidenceRef || !reference || codePointLength(reason.trim()) < 5 || pay.pending || refund.pending} onClick={async () => { if (!order)
        return; try {
        if (action === 'pay')
            await pay.execute({
                path: { orderId }, version: order.version, body: {
                    expectedVersion: order.version, amount: { amount, currency: shop.currency }, method: 'bank_transfer', reference, reason, evidenceRef
                }
            });
        else
            await refund.execute({
                path: { orderId }, version: order.version, body: { expectedVersion: order.version, amount: { amount, currency: shop.currency }, reason, paymentReference: reference, evidenceRef }
            });
        setAction(null);
    }
    catch { /* visible */ } }}>Ghi nhận chứng từ</Button>}><ErrorNotice error={pay.error || refund.error}/><FormFields ><Alert severity="warning">Chỉ ghi khoản đã được xác minh. Nút này không chuyển tiền. Ảnh chuyển khoản chưa xác thực không là bằng chứng thanh toán.</Alert><TextField label={`Số tiền (${shop.currency})`} value={amount} onChange={e => setAmount(e.target.value)}/><TextField label="Mã tham chiếu giao dịch" value={reference} onChange={e => setReference(e.target.value)}/><TextField label="Mã chứng từ đã xác minh" value={evidenceRef} onChange={e => setEvidence(e.target.value)}/><TextField label="Lý do" value={reason} onChange={e => setReason(e.target.value)} multiline minRows={2}/></FormFields></EditDialog></>;
}
export function ReturnsPage() { return <ReturnsView />; }
