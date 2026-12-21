import { label as businessLabel } from '@/shared/model/labels';
import { PageSections } from '../../shared/ui/composition';
import { ActionGroup, FormFields } from '../../shared/ui/composition';
import { useState } from 'react';
import { visualSx } from '@/shared/ui/visual';
import { Alert, Button, Checkbox, MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { Approval, BudgetPolicy, PurchaseDelegation, PurchaseDelegationReservation } from '@botsales/contracts';
import { ApiError, errorMessage } from '@/shared/api/errors';
import { useApi, usePagedApi, useCommand } from '@/shared/api/hooks';
import { useScope, useCan, useCanWrite } from '@/shared/model/scope';
import { useListQuery } from '@/shared/model/filters';
import { codePointLength, dateTime } from '@/shared/model/format';
import { LocalDateTimeField } from '@/shared/ui/local-date-time-field';
import { PageHeader, Panel, DataTable, QueryState, Pager, Status, MutationButton, EditDialog, ErrorNotice, Amount, DetailLine, ConfirmDialog, LookupLoadMore } from '@/shared/ui/components';
import { roleNames } from './role-labels';
import { ApprovalBatchDialog } from './approval-batch';

export function ApprovalsPage() {
    const { shop, session, membership } = useScope();
    return <ApprovalQueue key={JSON.stringify([shop.id, session.user.id, membership.permissionVersion])} />;
}

function ApprovalQueue() {
    const { shop } = useScope();
    const canDecide = useCanWrite('approvals.decide');
    const list = useApi('listApprovals', { query: useListQuery('listApprovals') });
    const [approvalId, setApprovalId] = useState<string | null>(null);
    const detail = useApi('getApproval', { path: { resourceId: approvalId || '' } }, Boolean(approvalId));
    const decide = useCommand('decideApproval', ['getApproval', 'listApprovals', 'getPurchaseOrder', 'listPurchaseOrders', 'getOperationsSummary']);
    const [decision, setDecision] = useState<'approve' | 'reject'>('approve');
    const [reason, setReason] = useState('');
    const [selected, setSelected] = useState<Approval[]>([]);
    const [batch, setBatch] = useState<readonly Approval[] | null>(null);
    const approval = detail.data?.data;
    const simulatedNow = detail.data?.meta.asOf;
    const expiryVerified = Boolean(simulatedNow);
    const expired = approval ? !simulatedNow || Date.parse(approval.expiresAt) <= Date.parse(simulatedNow) : true;
    const selectedOnPage = selected.filter(entry => list.data?.data.some(current => current.id === entry.id));
    const openBatch = () => {
        decide.clearError();
        setBatch(selectedOnPage);
    };

    return <>
        <PageHeader title="Cần phê duyệt" subtitle="Quyết định gắn với đúng nội dung, phiên bản và hạn hiệu lực — không phải một nút đồng ý chung." />
        <PageSections>
            <Panel>
            <QueryState query={list} pendingProfile="section">
                {list.data && <>
                    {canDecide && <ActionGroup>
                        <MutationButton permission="approvals.decide" disabled={!selectedOnPage.length || decide.unresolved || decide.pending} onClick={openBatch}>
                            Duyệt mục đã chọn ({selectedOnPage.length})
                        </MutationButton>
                    </ActionGroup>}
                    <DataTable mobile={{ layout: 'cards', titleKey: 'action', summaryKeys: ['selection', 'amount', 'state'], actionKey: 'actions' }} label="Yêu cầu phê duyệt" rows={list.data.data} rowKey={entry => entry.id} columns={[
                        ...(canDecide ? [{
                            key: 'selection', label: 'Chọn', render: (entry: Approval) => {
                                const checked = selected.some(current => current.id === entry.id);
                                return <Checkbox checked={checked} disabled={!checked && entry.status !== 'pending'}
                                    slotProps={{ input: { 'aria-label': 'Chọn phê duyệt ' + entry.resource.id } }}
                                    onChange={(_, checked) => setSelected(current => checked
                                        ? [...current.filter(item => item.id !== entry.id), entry]
                                        : current.filter(item => item.id !== entry.id))} />;
                            },
                        }] : []),
                        { key: 'action', label: 'Nội dung', render: entry => <Stack><Typography fontWeight={visualSx.typography.fontWeight.strong}>{businessLabel(entry.action)}</Typography><Typography variant="caption">{businessLabel(entry.resource.type)} · {entry.action} · Mã đối tượng: {entry.resource.id}</Typography></Stack> },
                        { key: 'amount', label: 'Số tiền', render: entry => <Amount value={entry.amount} /> },
                        { key: 'state', label: 'Trạng thái', render: entry => <Status value={entry.status} /> },
                        { key: 'due', label: 'Hết hạn', render: entry => dateTime(entry.expiresAt, shop.timezone) },
                        {
                            key: 'actions', label: 'Thao tác', render: entry => <MutationButton permission="approvals.decide" disabled={entry.status !== 'pending'} onClick={() => {
                                setApprovalId(entry.id);
                                setReason('');
                                setDecision('approve');
                                decide.clearError();
                            }}>Xem & quyết định</MutationButton>,
                        },
                    ]} />
                    <Pager page={list.data.page} />
                </>}
            </QueryState>
            </Panel>
            <PurchaseDelegationsPanel />
        </PageSections>
        {batch && <ApprovalBatchDialog items={batch} onClose={() => setBatch(null)} onComplete={() => setSelected([])}
            execute={(entry, reason) => decide.execute({ path: { resourceId: entry.id }, body: {
                expectedVersion: entry.version, intentHash: entry.intentHash, decision: 'approve', reason,
            } })} />}
        <EditDialog open={Boolean(approvalId)} title="Xem xét phê duyệt" onClose={() => setApprovalId(null)} busy={decide.pending} actions={<MutationButton permission="approvals.decide" variant="contained" busy={decide.pending} disabled={!approval || detail.isPending || approval.status !== 'pending' || expired || codePointLength(reason.trim()) < 5} onClick={async () => {
            if (!approval || approval.status !== 'pending' || expired) return;
            try {
                await decide.execute({ path: { resourceId: approval.id }, body: { expectedVersion: approval.version, intentHash: approval.intentHash, decision, reason } });
                setApprovalId(null);
            }
            catch { /* keep reason and current approval details visible */ }
        }}>{decision === 'approve' ? 'Duyệt đúng nội dung này' : 'Từ chối'}</MutationButton>}>
            <ErrorNotice error={decide.error} />
            <QueryState query={detail}>
                {approval && <FormFields >
                    <Alert severity="warning">Thay đổi giá, số lượng, đối tượng hoặc quyền có thể làm phê duyệt hết hiệu lực. Im lặng không được coi là đồng ý.</Alert>
                    {!expiryVerified && <Alert severity="error">Không xác minh được thời điểm hiện tại từ API; không thể gửi quyết định an toàn.</Alert>}
                    {expired && <Alert severity="error">Phê duyệt đã hết hạn; cần xin phê duyệt mới trước khi tiếp tục.</Alert>}
                    {approval.status !== 'pending' && <Alert severity="info">Phê duyệt hiện ở trạng thái “{businessLabel(approval.status)}”; không thể quyết định lại.</Alert>}
                    <DetailLine label="Hành động">{businessLabel(approval.action)}</DetailLine>
                    <DetailLine label="Đối tượng">{approval.resource.type} · Mã đối tượng: {approval.resource.id} · phiên bản {approval.resourceVersion}</DetailLine>
                    <DetailLine label="Chính sách">{approval.policyVersion}</DetailLine>
                    <DetailLine label="Người yêu cầu">Mã nhân sự: {approval.requestedBy}</DetailLine>
                    <DetailLine label="Giá trị"><Amount wrap value={approval.amount} /></DetailLine>
                    <DetailLine label="Hạn hiệu lực">{dateTime(approval.expiresAt, shop.timezone)}</DetailLine>
                    {approval.decidedBy && <DetailLine label="Người quyết định">Mã nhân sự: {approval.decidedBy}</DetailLine>}
                    {approval.decisionReason && <DetailLine label="Lý do đã ghi nhận">{approval.decisionReason}</DetailLine>}
                    <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>Hash nội dung: {approval.intentHash}</Typography>
                    <TextField label="Quyết định" select value={decision} onChange={event => setDecision(event.target.value as typeof decision)} disabled={approval.status !== 'pending' || expired}>
                        <MenuItem value="approve">Duyệt</MenuItem>
                        <MenuItem value="reject">Từ chối</MenuItem>
                    </TextField>
                    <TextField label="Lý do quyết định" multiline minRows={3} value={reason} onChange={event => setReason(event.target.value)} disabled={approval.status !== 'pending' || expired} />
                </FormFields>}
            </QueryState>
        </EditDialog>
    </>;
}

const delegationLabels = {
    agent: 'Vai trò mua hàng chịu trách nhiệm',
    supplier: 'Nhà cung cấp đã duyệt',
    warehouse: 'Kho đang hoạt động',
    offers: 'Báo giá nằm trong phạm vi',
    budget: 'Ngân sách mua hàng đã bật và được duyệt',
};

function DelegationFieldStatus({ label, pending, error, children }: {
    label: string;
    pending?: boolean;
    error?: Error | null;
    children: string;
}) {
    const message = error ? errorMessage(error) : pending ? 'Đang tải…' : children;
    return <Typography variant="body2" color={error ? 'error' : 'text.secondary'} role="status">
        <strong>{label}</strong>{' · '}{message}
    </Typography>;
}

function DelegationLookupActions({ label, lookup }: {
    label: string;
    lookup: Pick<ReturnType<typeof usePagedApi>,
        'error' | 'hasMore' | 'isFetching' | 'isFetchNextPageError' | 'isPaused' | 'loadedCount' | 'loadMore' | 'refetch'>;
}) {
    if (lookup.error) {
        if (lookup.error instanceof ApiError && [403, 404].includes(lookup.error.status)) return null;
        return <ActionGroup><Button size="small" disabled={lookup.isFetching || lookup.isPaused} onClick={() => {
            void (lookup.isFetchNextPageError ? lookup.loadMore() : lookup.refetch());
        }}>Thử lại {label}</Button></ActionGroup>;
    }
    if (!lookup.hasMore) return null;
    return <LookupLoadMore label={label} loadedCount={lookup.loadedCount} hasMore busy={lookup.isFetching || lookup.isPaused} onLoadMore={lookup.loadMore} />;
}

function PurchaseDelegationsPanel() {
    const { shop, session } = useScope();
    const canRead = useCan('procurement.read');
    const canManage = useCan('procurement.delegation.manage');
    const grants = useApi('listPurchaseDelegations', { query: { limit: 20 } }, canRead);
    const reservations = useApi('listPurchaseDelegationReservations', { query: { limit: 20 } }, canManage);
    const agents = usePagedApi('listAgentRoles', {}, canManage);
    const suppliers = usePagedApi('listSuppliers', {}, canManage);
    const warehouses = usePagedApi('listWarehouses', { query: { status: 'active' } }, canManage);
    const create = useCommand('createPurchaseDelegation', ['listPurchaseDelegations']);
    const update = useCommand('updatePurchaseDelegation', ['listPurchaseDelegations', 'listPurchaseDelegationReservations', 'listReorderRules', 'listPurchaseSuggestions']);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [agentId, setAgentId] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [warehouseId, setWarehouseId] = useState('');
    const [offerIds, setOfferIds] = useState<string[]>([]);
    const [budgetId, setBudgetId] = useState<string | null>(null);
    const [maxPerOrder, setMaxPerOrder] = useState('');
    const [expiresAt, setExpiresAt] = useState(() => localDateTimeInput(Date.now() + 7 * 24 * 60 * 60 * 1000));
    const [actionGrant, setActionGrant] = useState<PurchaseDelegation | null>(null);
    const [actionStatus, setActionStatus] = useState<'active' | 'paused' | 'revoked'>('paused');
    const readyAgents = agents.data?.data.filter(agent => agent.kind === 'warehouse_buyer' && agent.humanOwnerId === session.user.id) || [];
    const approvedSuppliers = suppliers.data?.data.filter(supplier => supplier.status === 'approved') || [];
    const activeWarehouses = warehouses.data?.data || [];
    const selectedAgent = readyAgents.find(agent => agent.id === agentId);
    const selectedSupplier = approvedSuppliers.find(supplier => supplier.id === supplierId);
    const selectedWarehouse = activeWarehouses.find(warehouse => warehouse.id === warehouseId);
    const lookupEnabled = canManage && dialogOpen;
    const offers = usePagedApi('listSupplierOffers', {}, lookupEnabled && !!selectedSupplier);
    const budgets = usePagedApi('listBudgetPolicies', {}, lookupEnabled);
    const budgetApprovals = usePagedApi('listApprovals', { query: { limit: 100 } }, lookupEnabled);
    const offerPending = offers.isPending || offers.isRefetching || offers.isPaused;
    const eligibleOffers = offerPending || offers.isRefetchError ? [] : offers.data?.data.filter(offer => offer.supplierId === selectedSupplier?.id) || [];
    const selectedOfferIds = offerIds.filter(id => eligibleOffers.some(offer => offer.id === id));
    const procurementBudgets = budgets.data?.data.filter((budget: BudgetPolicy) => budget.kind === 'procurement' && budget.enabled && !!budget.limitAmount && !!budget.approvalId && !!budgetApprovals.data?.meta.asOf && budgetApprovals.data.data.some(approval => approval.id === budget.approvalId && approval.status === 'approved' && approval.resource.type === 'budget_policy' && approval.resource.id === budget.id && approval.resourceVersion === budget.version && Date.parse(approval.expiresAt) > Date.parse(budgetApprovals.data?.meta.asOf || '')) ) || [];
    const budgetPending = [budgets, budgetApprovals].some(lookup => lookup.isPending || lookup.isRefetching || lookup.isPaused);
    const budgetError = budgets.error || budgetApprovals.error;
    const availableBudgets = budgetPending || budgetError ? [] : procurementBudgets;
    // Only choose a default once, after enabling the queries exposes any pending refresh.
    if (dialogOpen && budgetId === null) setBudgetId(availableBudgets[0]?.id || '');
    const selectedBudget = availableBudgets.find(budget => budget.id === budgetId);
    const validAmount = /^\d+$/.test(maxPerOrder) && Number(maxPerOrder) > 0 && !!selectedBudget?.limitAmount && Number(maxPerOrder) <= Number(selectedBudget.limitAmount.amount);
    const expiryValid = Number.isFinite(Date.parse(expiresAt)) && Date.parse(expiresAt) > Date.now();
    const canCreate = !!selectedAgent && !!selectedSupplier && !!selectedWarehouse && selectedOfferIds.length > 0
        && selectedOfferIds.length === offerIds.length && !!selectedBudget && validAmount && expiryValid && !create.pending;
    const openCreate = () => {
        setAgentId(readyAgents[0]?.id || '');
        setSupplierId('');
        setWarehouseId(activeWarehouses[0]?.id || '');
        setOfferIds([]);
        setBudgetId(null);
        setMaxPerOrder('300000');
        setExpiresAt(localDateTimeInput(Date.now() + 7 * 24 * 60 * 60 * 1000));
        create.clearError();
        setDialogOpen(true);
    };
    const saveGrant = async () => {
        if (!canCreate || !selectedBudget) return;
        try {
            await create.execute({ body: {
                agentId, supplierId, warehouseId, offerIds,
                maxPerOrder: { amount: maxPerOrder, currency: shop.currency },
                budgetPolicyId: selectedBudget.id, expiresAt: new Date(expiresAt).toISOString(),
            } });
            setDialogOpen(false);
        }
        catch { /* giữ biểu mẫu và lỗi tại chỗ để người dùng sửa hoặc thử lại */ }
    };
    const grantLabel = (grant: PurchaseDelegation) => {
        const agent = agents.data?.data.find(row => row.id === grant.agentId);
        const supplier = suppliers.data?.data.find(row => row.id === grant.supplierId);
        const warehouse = warehouses.data?.data.find(row => row.id === grant.warehouseId);
        return `${agent?.kind ? roleNames[agent.kind] : `Mã vai trò: ${grant.agentId}`} · ${supplier?.name || `Mã nhà cung cấp: ${grant.supplierId}`} · ${warehouse?.name || `Mã kho: ${grant.warehouseId}`}`;
    };

    if (!canRead) return null;
    return <Panel title="Ủy quyền gửi đơn mua" subtitle="Chỉ owner cấp quyền; mỗi ủy quyền giới hạn theo người phụ trách, nhà cung cấp, kho, báo giá, ngân sách, hạn mức và thời hạn."
        collectionActions={{
            notice: __MOCK__ && <Alert severity="info">Đây là worker MSW local xác định. Không gọi AI, nhà cung cấp hoặc thanh toán; trạng thái “đã gửi” chỉ là kết quả mô phỏng.</Alert>,
            controls: canManage && <MutationButton permission="procurement.delegation.manage" onClick={openCreate}>Tạo ủy quyền có giới hạn</MutationButton>,
        }}>
        <QueryState query={grants} pendingProfile="section">{grants.data && <DataTable mobile={{ layout: 'cards', titleKey: 'scope', summaryKeys: ['state', 'reason'], actionKey: 'actions' }} label="Ủy quyền gửi đơn mua" empty="Chưa có ủy quyền gửi đơn mua." rows={grants.data.data} rowKey={grant => grant.id} columns={[
            { key: 'scope', label: 'Phạm vi', render: grant => <Stack><Typography fontWeight={visualSx.typography.fontWeight.strong}>{grantLabel(grant)}</Typography><Typography variant="caption">{grant.offerSnapshots.length} báo giá · tối đa {grant.maxPerOrder.amount} {grant.maxPerOrder.currency} / đơn</Typography><Typography variant="caption">Ngân sách · mã chính sách {grant.budgetPolicyId} · {grant.budgetPeriod} · đến {dateTime(grant.expiresAt, shop.timezone)}</Typography></Stack> },
            { key: 'state', label: 'Trạng thái', render: grant => <Status value={Date.parse(grant.expiresAt) <= Date.now() && grant.status === 'active' ? 'expired' : grant.status}/> },
            { key: 'reason', label: 'Lý do gần nhất', render: grant => grant.lastReason || '—' },
            { key: 'actions', label: 'Thao tác', render: grant => <ActionGroup direction="row">
                {grant.status !== 'revoked' && Date.parse(grant.expiresAt) > Date.now() && <MutationButton permission="procurement.delegation.manage" disabled={update.pending} onClick={() => { setActionGrant(grant); setActionStatus(grant.status === 'active' ? 'paused' : 'active'); }}>{grant.status === 'active' ? 'Tạm dừng' : 'Kích hoạt'}</MutationButton>}
                {grant.status !== 'revoked' && <MutationButton permission="procurement.delegation.manage" color="error" disabled={update.pending} onClick={() => { setActionGrant(grant); setActionStatus('revoked'); }}>Thu hồi</MutationButton>}
            </ActionGroup> },
        ]}/>}</QueryState>
        <QueryState query={reservations} pendingProfile="section">{reservations.data && <DataTable mobile={{ layout: 'cards', titleKey: 'purchase', summaryKeys: ['amount', 'period', 'status'] }} label="Lịch sử hạn mức mua tự động" empty="Chưa có lịch sử hạn mức mua tự động." rows={reservations.data.data as PurchaseDelegationReservation[]} rowKey={row => row.id} columns={[
            { key: 'purchase', label: 'Đơn mua', render: row => row.purchaseOrderId },
            { key: 'amount', label: 'Số tiền', render: row => <Amount value={row.amount}/> },
            { key: 'period', label: 'Kỳ ngân sách', render: row => row.periodKey },
            { key: 'status', label: 'Đối chiếu', render: row => <Status value={row.status}/> },
        ]}/>}</QueryState>
        <ErrorNotice error={create.error || update.error}/>
        <EditDialog open={dialogOpen} title="Tạo ủy quyền mua hàng" description="Ủy quyền tạo ở trạng thái tạm dừng. Kích hoạt chỉ khả dụng sau khi vai trò, báo giá và ngân sách được kiểm tra lại." onClose={() => setDialogOpen(false)} busy={create.pending} actions={<Button variant="contained" disabled={!canCreate} onClick={() => void saveGrant()}>Tạo ở trạng thái tạm dừng</Button>}>
            <ErrorNotice error={create.error}/>
            <FormFields density="compact">
                {readyAgents.length > 0 ? <TextField select size="small" label={delegationLabels.agent} value={selectedAgent?.id ?? ''} slotProps={{ select: { displayEmpty: true } }}
                    onChange={event => setAgentId(event.target.value)}>
                    <MenuItem value="" disabled>Chọn vai trò mua hàng</MenuItem>
                    {readyAgents.map(agent => <MenuItem key={agent.id} value={agent.id}>{roleNames[agent.kind]} · {agent.id} · {agent.status === 'paused' ? 'đang tạm dừng' : agent.status}</MenuItem>)}
                </TextField> : <DelegationFieldStatus label={delegationLabels.agent} pending={agents.isPending} error={agents.error}>
                    {agents.hasMore ? 'Chưa thấy vai trò mua hàng của bạn trong phần đã tải.' : 'Chưa có vai trò mua hàng do bạn phụ trách.'}
                </DelegationFieldStatus>}
                <DelegationLookupActions label="vai trò mua hàng" lookup={agents} />
                {approvedSuppliers.length > 0 ? <TextField select size="small" label={delegationLabels.supplier} value={selectedSupplier?.id ?? ''} slotProps={{ select: { displayEmpty: true } }}
                    onChange={event => { setSupplierId(event.target.value); setOfferIds([]); }}>
                    <MenuItem value="" disabled>Chọn nhà cung cấp</MenuItem>
                    {approvedSuppliers.map(supplier => <MenuItem key={supplier.id} value={supplier.id}>{supplier.name}</MenuItem>)}
                </TextField> : <DelegationFieldStatus label={delegationLabels.supplier} pending={suppliers.isPending} error={suppliers.error}>
                    {suppliers.hasMore ? 'Chưa thấy nhà cung cấp đã duyệt trong phần đã tải.' : 'Chưa có nhà cung cấp đã duyệt.'}
                </DelegationFieldStatus>}
                <DelegationLookupActions label="nhà cung cấp" lookup={suppliers} />
                {activeWarehouses.length > 0 ? <TextField select size="small" label={delegationLabels.warehouse} value={selectedWarehouse?.id ?? ''} slotProps={{ select: { displayEmpty: true } }}
                    onChange={event => setWarehouseId(event.target.value)}>
                    <MenuItem value="" disabled>Chọn kho</MenuItem>
                    {activeWarehouses.map(warehouse => <MenuItem key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</MenuItem>)}
                </TextField> : <DelegationFieldStatus label={delegationLabels.warehouse} pending={warehouses.isPending} error={warehouses.error}>
                    {warehouses.hasMore ? 'Chưa thấy kho đang hoạt động trong phần đã tải.' : 'Chưa có kho đang hoạt động.'}
                </DelegationFieldStatus>}
                <DelegationLookupActions label="kho đang hoạt động" lookup={warehouses} />
                {eligibleOffers.length > 0 ? <TextField select size="small" label={delegationLabels.offers} value={selectedOfferIds}
                    slotProps={{ select: { multiple: true, displayEmpty: true, renderValue: selectedOfferIds.length === 0 ? () => 'Chọn báo giá' : undefined } }}
                    onChange={event => setOfferIds(typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value)}
                    helperText={selectedOfferIds.length === offerIds.length ? undefined : 'Một số báo giá đã thay đổi. Chọn lại báo giá.'}>
                    {eligibleOffers.map(offer => <MenuItem key={offer.id} value={offer.id}>{offer.id} · Mã biến thể: {offer.variantId} · {offer.unitCost.amount} {offer.unitCost.currency} · MOQ {offer.minimumQuantity}/{offer.packSize}</MenuItem>)}
                </TextField> : <DelegationFieldStatus label={delegationLabels.offers} pending={!!selectedSupplier && offerPending} error={selectedSupplier ? offers.error : null}>
                    {!selectedSupplier ? 'Chọn nhà cung cấp để xem báo giá.' : offers.hasMore
                        ? 'Chưa thấy báo giá phù hợp trong phần đã tải.' : 'Nhà cung cấp này chưa có báo giá phù hợp.'}
                </DelegationFieldStatus>}
                {selectedSupplier && <DelegationLookupActions label="báo giá" lookup={offers} />}
                {availableBudgets.length > 0 ? <TextField select size="small" label={delegationLabels.budget} value={selectedBudget?.id ?? ''} slotProps={{ select: { displayEmpty: true } }}
                    onChange={event => setBudgetId(event.target.value)}>
                    <MenuItem value="" disabled>Chọn ngân sách</MenuItem>
                    {availableBudgets.map(budget => <MenuItem key={budget.id} value={budget.id}>{budget.id} · {budget.limitAmount?.amount} {budget.limitAmount?.currency} · {budget.period}</MenuItem>)}
                </TextField> : <DelegationFieldStatus label={delegationLabels.budget} pending={budgetPending} error={budgetError}>
                    {budgets.hasMore || budgetApprovals.hasMore ? 'Chưa thấy ngân sách hợp lệ trong phần đã tải.' : 'Chưa có ngân sách mua hàng hợp lệ.'}
                </DelegationFieldStatus>}
                <DelegationLookupActions label="ngân sách" lookup={budgets} />
                <DelegationLookupActions label="phê duyệt ngân sách" lookup={budgetApprovals} />
                {selectedBudget && <TextField size="small" label="Hạn mức mỗi đơn" type="number" value={maxPerOrder} onChange={event => setMaxPerOrder(event.target.value)}
                    inputProps={{ min: 1, step: 1 }} error={maxPerOrder !== '' && !validAmount} helperText={`Không vượt ${selectedBudget.limitAmount?.amount} ${shop.currency}.`}/>}
                <LocalDateTimeField label="Hết hạn vào" value={expiresAt} onChange={setExpiresAt}
                    error={expiresAt !== '' && !expiryValid}
                    helperText={expiresAt !== '' && !expiryValid ? 'Nhập ngày giờ hết hạn trong tương lai.' : undefined} />
                <Typography variant="caption">Bản ghi lưu snapshot giá/MOQ/quy cách và phiên bản ngân sách. Mọi thay đổi trong scope sẽ chặn lần gửi tiếp theo.</Typography>
            </FormFields>
        </EditDialog>
        <ConfirmDialog open={!!actionGrant} title={actionStatus === 'revoked' ? 'Thu hồi ủy quyền gửi đơn' : actionStatus === 'active' ? 'Kích hoạt ủy quyền gửi đơn' : 'Tạm dừng ủy quyền gửi đơn'} description={`${actionGrant ? grantLabel(actionGrant) : ''}. Hạn mức ${actionGrant?.maxPerOrder.amount || ''} ${actionGrant?.maxPerOrder.currency || ''}/đơn; hành động áp dụng cho ${actionGrant?.toolId || 'purchase.send'}. Lệnh đã được tiếp nhận không thể bị thu hồi.`} confirmLabel={actionStatus === 'revoked' ? 'Thu hồi ủy quyền' : actionStatus === 'active' ? 'Kích hoạt ủy quyền' : 'Tạm dừng ủy quyền'} requireReason busy={update.pending} error={update.error} onClose={() => setActionGrant(null)} onConfirm={async reason => {
            if (!actionGrant) return;
            try { await update.execute({ path: { resourceId: actionGrant.id }, body: { expectedVersion: actionGrant.version, status: actionStatus, reason } }); setActionGrant(null); }
            catch { /* giữ quyết định và lý do để đối chiếu lỗi/version */ }
        }}/>
    </Panel>;
}

function localDateTimeInput(timestamp: number) {
    const local = new Date(timestamp - new Date(timestamp).getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
}

