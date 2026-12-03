import { useVersionedDraft } from '@/shared/model/versioned-draft';
import { DraftConflict } from '@/shared/ui/draft-conflict';
import { ActionGroup, FieldGroup, FormFields, SectionGrid } from '../../shared/ui/composition';
import { useState } from 'react';
import { visualSx } from '@/shared/ui/visual';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import type { PurchaseDelegation, Supplier, SupplierOffer, ReorderRule, GoodsReceipt } from '@botsales/contracts';
import { useApi, usePagedApi, useCommand } from '@/shared/api/hooks';
import { referenceLabel } from '@/shared/api/reference-label';
import { ApiError, UnknownResultError } from '@/shared/api/errors';
import { useScope, useCan } from '@/shared/model/scope';
import { useListQuery } from '@/shared/model/filters';
import { limitCodePoints, codePointLength, dateTime, productSkuLabel } from '@/shared/model/format';
import { PopupSelect, PageHeader, Panel, DataTable, QueryState, Toolbar, Pager, Status, Amount, MutationButton, EditDialog, ErrorNotice, ConfirmDialog, RouteLink, DetailLine, LookupLoadMore } from '@/shared/ui/components';
import { layoutSx } from '@/shared/ui/layout';

function PurchaseSupplierName({ supplierId }: { supplierId: string }) {
    const canRead = useCan('procurement.read');
    const supplier = useApi('getSupplier', { path: { resourceId: supplierId } }, canRead);
    return canRead ? referenceLabel('nhà cung cấp', supplier, supplier.data?.data.name) : 'Không có quyền xem nhà cung cấp';
}

export function SuppliersPage() {
    const { shop } = useScope();
    const [params] = useSearchParams();
    const list = useApi('listSuppliers', { query: { limit: 20, cursor: params.get('supplierCursor') || undefined } });
    const offers = useApi('listSupplierOffers', { query: { limit: 20, cursor: params.get('offerCursor') || undefined } });
    const products = usePagedApi('listProducts');
    const create = useCommand('createSupplier', ['listSuppliers']);
    const update = useCommand('updateSupplier', ['listSuppliers']);
    const status = useCommand('setSupplierStatus', ['listSuppliers']);
    const addOffer = useCommand('createSupplierOffer', ['listSupplierOffers']);
    const [edit, setEdit] = useState<Supplier | null | undefined>(), [name, setName] = useState(''), [contact, setContact] = useState(''), [lead, setLead] = useState('3'), [terms, setTerms] = useState(''), [method, setMethod] = useState<'manual' | 'approved_adapter'>('manual'), [adapter, setAdapter] = useState('');
    const [statusItem, setStatusItem] = useState<Supplier | null>(null), [statusValue, setStatusValue] = useState<'approved' | 'suspended' | 'archived'>('approved'), [reason, setReason] = useState('');
    const [offerSupplier, setOfferSupplier] = useState<Supplier | null>(null), [variant, setVariant] = useState(''), [cost, setCost] = useState(''), [minimum, setMinimum] = useState('1'), [pack, setPack] = useState('1');
    const supplierDetailId = edit?.id || statusItem?.id || '';
    const supplierDetail = useApi('getSupplier', { path: { resourceId: supplierDetailId } }, !!supplierDetailId);
    const supplierSource = edit?.id && supplierDetail.data?.data.id === edit.id ? supplierDetail.data.data : edit;
    const supplierEditor = useVersionedDraft({
        identity: `${shop.id}:supplier:${edit?.id || 'new'}`,
        source: supplierSource ? supplierSnapshot(supplierSource) : undefined,
        draft: { name, contact, lead, terms, method, adapter },
        apply: values => { setName(values.name); setContact(values.contact); setLead(values.lead); setTerms(values.terms); setMethod(values.method); setAdapter(values.adapter); },
        refresh: () => supplierDetail.refetch({ throwOnError: true }),
    });
    const supplierFormValid = !!name.trim() && codePointLength(name.trim()) <= 160 && !!contact.trim() && codePointLength(contact.trim()) <= 200 && Number.isInteger(Number(lead)) && Number(lead) >= 0 && codePointLength(terms) <= 500 && (method === 'manual' || !!adapter.trim());
    const offerFormValid = !!variant && /^(0|[1-9]\d*)(\.\d{1,4})?$/.test(cost) && Number.isInteger(Number(minimum)) && Number(minimum) >= 1 && Number.isInteger(Number(pack)) && Number(pack) >= 1 && Number.isInteger(Number(lead)) && Number(lead) >= 0;
    const open = (s: Supplier | null) => { setEdit(s); setName(s?.name || ''); setContact(s?.contactLabel || ''); setLead(String(s?.leadTimeDays ?? 3)); setTerms(s?.paymentTerms || ''); setMethod(s?.sendMethod || 'manual'); setAdapter(s?.approvedAdapterId || ''); };
    return <><PageHeader title="Nhà cung cấp" subtitle="Tách biệt với nhà cung cấp AI. Mua hàng chỉ trong điều kiện và quyền đã duyệt." actions={<MutationButton permission="procurement.write" variant="contained" onClick={() => open(null)}>Thêm nhà cung cấp</MutationButton>}/><Panel><QueryState query={list} pendingProfile="section">{list.data && <><DataTable mobile={{ layout: 'cards', titleKey: 'name', summaryKeys: ['lead', 'state'], actionKey: 'actions' }} label="Nhà cung cấp" rows={list.data.data} rowKey={s => s.id} columns={[
        {
            key: 'name', label: 'Nhà cung cấp', render: s => <Stack><Typography fontWeight={visualSx.typography.fontWeight.strong}>{s.name}</Typography><Typography variant="caption">{s.contactLabel}</Typography></Stack>
        },
        { key: 'lead', label: 'Thời gian giao', render: s => `${s.leadTimeDays} ngày` }, { key: 'terms', label: 'Thanh toán', render: s => s.paymentTerms }, { key: 'state', label: 'Trạng thái', render: s => <Status value={s.status}/> },
        {
            key: 'actions', label: 'Thao tác', render: s => <ActionGroup flexWrap="wrap"><MutationButton permission="procurement.write" onClick={() => open(s)}>Sửa</MutationButton><MutationButton permission="procurement.write" onClick={() => { setOfferSupplier(s); setVariant(''); setCost(''); setMinimum('1'); setPack('1'); setLead(String(s.leadTimeDays)); }}>Thêm báo giá</MutationButton><MutationButton permission="procurement.manage" onClick={() => { setStatusItem(s); setReason(''); setStatusValue(s.status === 'approved' ? 'suspended' : 'approved'); }}>Duyệt / tạm dừng</MutationButton></ActionGroup>
        }
    ]}/><Pager page={list.data.page} cursorParam="supplierCursor" siblingCursorParams={['offerCursor']}/></>}</QueryState></Panel>
 <Panel title="Báo giá sản phẩm" subtitle="Giá vốn, lượng tối thiểu, quy cách và hiệu lực được quản lý riêng." beforeGap={"section"}><QueryState query={offers} pendingProfile="section">{offers.data && <><DataTable mobile={{ layout: 'cards', titleKey: 'sku', summaryKeys: ['supplier', 'cost', 'moq'] }} label="Báo giá sản phẩm" rows={offers.data.data} rowKey={o => o.id} columns={[
        { key: 'supplier', label: 'Nhà cung cấp', render: o => list.data?.data.find(s => s.id === o.supplierId)?.name || `Mã nhà cung cấp: ${o.supplierId}` },
        {
            key: 'sku', label: 'Biến thể', render: o => products.data?.data.flatMap(p => p.variants).find(v => v.id === o.variantId)?.sku || `Mã biến thể: ${o.variantId}`
        },
        { key: 'cost', label: 'Đơn giá', render: o => <Amount value={o.unitCost}/> }, { key: 'moq', label: 'Tối thiểu / Quy cách', render: o => `${o.minimumQuantity} / ${o.packSize}` }, { key: 'date', label: 'Hiệu lực tới', render: o => o.validUntil ? dateTime(o.validUntil, shop.timezone) : 'Chưa quy định' }
    ]}/><Pager page={offers.data.page} cursorParam="offerCursor" siblingCursorParams={['supplierCursor']}/></>}</QueryState></Panel>
 <EditDialog allowEditsWhileBusy open={edit !== undefined} title={edit ? 'Cập nhật nhà cung cấp' : 'Nhà cung cấp mới'} onClose={() => setEdit(undefined)} busy={create.pending || update.pending} actions={<Button variant="contained" disabled={!supplierFormValid || create.pending || update.pending || (!!edit?.id && (!supplierDetail.data || supplierDetail.isLoading))} onClick={async () => { try {
        const body = {
            name: name.trim(), contactLabel: contact.trim(), currency: edit?.currency || shop.currency, leadTimeDays: Number(lead), paymentTerms: terms.trim(), sendMethod: method, approvedAdapterId: method === 'approved_adapter' ? adapter.trim() : null
        };
        const submitted = { name, contact, lead, terms, method, adapter };
        let result: Awaited<ReturnType<typeof create.execute>>;
        if (edit) {
            const prepared = supplierEditor.prepare(); if (!prepared) return;
            const changed = prepared.patch;
            result = await update.execute({ path: { resourceId: edit.id }, version: prepared.version, body: {
                expectedVersion: prepared.version,
                ...(changed.name !== undefined ? { name: body.name } : {}),
                ...(changed.contact !== undefined ? { contactLabel: body.contactLabel } : {}),
                ...(changed.lead !== undefined ? { leadTimeDays: body.leadTimeDays } : {}),
                ...(changed.terms !== undefined ? { paymentTerms: body.paymentTerms } : {}),
                ...(changed.method !== undefined ? { sendMethod: body.sendMethod } : {}),
                ...(changed.adapter !== undefined || changed.method !== undefined ? { approvedAdapterId: body.approvedAdapterId } : {}),
            } });
        } else result = await create.execute({ body });
        const clean = supplierEditor.committed(supplierSnapshot(result.data), submitted, `${shop.id}:supplier:${result.data.id}`);
        setEdit(clean ? undefined : result.data);
    }
    catch (error) { supplierEditor.failed(error); } }}>Lưu</Button>}><ErrorNotice error={create.error || update.error || supplierDetail.error}/><DraftConflict editor={supplierEditor} labels={{ name: 'Tên nhà cung cấp', contact: 'Đầu mối liên hệ', lead: 'Thời gian giao', terms: 'Điều kiện thanh toán', method: 'Cách gửi đơn', adapter: 'Adapter' }} busy={create.pending || update.pending}/><FormFields>
                <SectionGrid rhythm="content" columns={{ xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }}>
                    <TextField size="small" label="Tên nhà cung cấp" value={name} onChange={e => setName(limitCodePoints(e.target.value, 160))} />
                    <TextField size="small" label="Đầu mối liên hệ" value={contact} onChange={e => setContact(limitCodePoints(e.target.value, 200))} />
                    <TextField size="small" label="Thời gian giao (ngày)" type="number" value={lead} onChange={e => setLead(e.target.value)} inputProps={{ min: 0, step: 1 }}/>
                    <TextField size="small" label="Cách gửi đơn" select value={method} onChange={e => setMethod(e.target.value as typeof method)}><MenuItem value="manual">Thủ công, có xác nhận</MenuItem><MenuItem value="approved_adapter">Adapter đã được duyệt</MenuItem></TextField>
                </SectionGrid>
                {method === 'approved_adapter' && <TextField size="small" label="Mã adapter đã được duyệt" value={adapter} onChange={e => setAdapter(e.target.value)}/>}
                <TextField label="Điều kiện thanh toán" value={terms} onChange={e => setTerms(limitCodePoints(e.target.value, 500))} multiline />
                <Alert severity="info">Tạo hồ sơ không tự cấp quyền mua hoặc thanh toán.</Alert>
            </FormFields></EditDialog>
 <EditDialog open={!!statusItem} title="Đổi trạng thái nhà cung cấp" onClose={() => setStatusItem(null)} busy={status.pending} actions={<Button variant="contained" disabled={codePointLength(reason.trim()) < 5 || status.pending || !supplierDetail.data || supplierDetail.isLoading} onClick={async () => { const current = supplierDetail.data?.data; if (!current)
        return; try {
        await status.execute({ path: { resourceId: current.id }, version: current.version, body: { expectedVersion: current.version, status: statusValue, reason: reason.trim() } });
        setStatusItem(null);
    }
    catch { /* visible */ } }}>Xác nhận</Button>}><ErrorNotice error={status.error || supplierDetail.error}/><FormFields ><Typography>{supplierDetail.data?.data.name || statusItem?.name}</Typography><TextField label="Trạng thái" select value={statusValue} onChange={e => setStatusValue(e.target.value as typeof statusValue)}><MenuItem value="approved">Duyệt nhà cung cấp</MenuItem><MenuItem value="suspended">Tạm dừng</MenuItem><MenuItem value="archived">Ngừng sử dụng</MenuItem></TextField><TextField label="Lý do" value={reason} onChange={e => setReason(limitCodePoints(e.target.value, 1000))} multiline /></FormFields></EditDialog>
 <EditDialog open={!!offerSupplier} title={`Báo giá — ${offerSupplier?.name || ''}`} onClose={() => setOfferSupplier(null)} busy={addOffer.pending} actions={<Button variant="contained" disabled={!offerFormValid || addOffer.pending} onClick={async () => { if (!offerSupplier)
        return; try {
        await addOffer.execute({ body: {
                supplierId: offerSupplier.id, variantId: variant, unitCost: { amount: cost, currency: offerSupplier.currency }, minimumQuantity: Number(minimum), packSize: Number(pack), leadTimeDays: Number(lead), validUntil: null
            } });
        setOfferSupplier(null);
    }
    catch { /* visible */ } }}>Lưu báo giá mới</Button>}><ErrorNotice error={addOffer.error || products.error}/><FormFields ><PopupSelect label="Biến thể" lookup={products} emptyText="Chưa có biến thể để chọn." value={variant} onChange={e => setVariant(e.target.value)}>{variant && !products.data?.data.some(product => product.variants.some(item => item.id === variant)) && <MenuItem value={variant}>{variant}</MenuItem>}{products.data?.data.flatMap(p => p.variants.map(v => <MenuItem key={v.id} value={v.id}>{productSkuLabel(p.name + ' · ' + v.name, v.sku)}</MenuItem>))}</PopupSelect><LookupLoadMore label="sản phẩm" loadedCount={products.loadedCount} hasMore={products.hasMore} busy={products.isLoadingMore} onLoadMore={products.loadMore}/>{products.isError && <Button size="small" onClick={() => { void (products.isFetchNextPageError ? products.loadMore() : products.refetch()); }}>Thử lại danh sách sản phẩm</Button>}<TextField label="Giá nhập đơn vị" value={cost} onChange={e => setCost(e.target.value)}/><FieldGroup direction="row" ><TextField label="Lượng tối thiểu" type="number" value={minimum} onChange={e => setMinimum(e.target.value)} inputProps={{ min: 1, step: 1 }}/><TextField label="Bội số đóng gói" type="number" value={pack} onChange={e => setPack(e.target.value)} inputProps={{ min: 1, step: 1 }}/></FieldGroup><TextField label="Thời gian giao (ngày)" type="number" value={lead} onChange={e => setLead(e.target.value)} inputProps={{ min: 0, step: 1 }}/></FormFields></EditDialog></>;
}
export function ReplenishmentPage() {
    const { shop } = useScope();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const suggestions = useApi('listPurchaseSuggestions', { query: { limit: 20, cursor: params.get('suggestionCursor') || undefined } });
    const rules = useApi('listReorderRules', { query: { limit: 20, cursor: params.get('ruleCursor') || undefined } });
    const offers = usePagedApi('listSupplierOffers');
    const suppliers = usePagedApi('listSuppliers');
    const warehouses = usePagedApi('listWarehouses', { query: { status: 'active', limit: 20 } });
    const [warehouseId, setWarehouseId] = useState(shop.defaultWarehouseId);
    const canReadBudgetPolicies = useCan('operations.read');
    const evaluate = useCommand('evaluateReorder', ['listPurchaseSuggestions', 'listPurchaseOrders', 'listPurchaseDelegationReservations', 'listBudgetPolicies']);
    const purchase = useCommand('createPurchaseOrder', ['listPurchaseOrders', 'listPurchaseSuggestions']);
    const create = useCommand('createReorderRule', ['listReorderRules']);
    const update = useCommand('updateReorderRule', ['listReorderRules']);
    const [tab, setTab] = useState(0), [edit, setEdit] = useState<ReorderRule | null | undefined>(), [offerId, setOffer] = useState(''), [reorder, setReorder] = useState('5'), [target, setTarget] = useState('20'), [safety, setSafety] = useState('3'), [mode, setMode] = useState<ReorderRule['mode']>('draft_for_approval'), [enabled, setEnabled] = useState(true), [budget, setBudget] = useState(''), [delegationId, setDelegationId] = useState(''), [autoAck, setAutoAck] = useState(false);
    const canReadApprovals = useCan('approvals.read');
    const budgetLookupsEnabled = canReadBudgetPolicies && (!__MOCK__ || canReadApprovals) && edit !== undefined && mode === 'auto_send';
    const budgets = useApi('listBudgetPolicies', {}, budgetLookupsEnabled);
    const budgetApprovals = useApi('listApprovals', { query: { limit: 100 } }, __MOCK__ && budgetLookupsEnabled);
    const delegations = useApi('listPurchaseDelegations', {}, canReadBudgetPolicies && edit !== undefined && mode === 'auto_send');
    const approvedSupplierIds = new Set(suppliers.data?.data.filter(supplier => supplier.status === 'approved').map(supplier => supplier.id) || []);
    const eligibleOffers = offers.data?.data.filter(offer => approvedSupplierIds.has(offer.supplierId) && offerIsCurrent(offer)) || [];
    const selectedOfferFromList = offers.data?.data.find(offer => offer.id === offerId);
    const selectedOfferDetail = useApi('getSupplierOffer', { path: { resourceId: offerId } }, !!offerId && !selectedOfferFromList);
    const selectedOffer = selectedOfferFromList || selectedOfferDetail.data?.data;
    const selectedSupplierFromList = suppliers.data?.data.find(supplier => supplier.id === selectedOffer?.supplierId);
    const selectedSupplierDetail = useApi('getSupplier', { path: { resourceId: selectedOffer?.supplierId || '' } }, !!selectedOffer?.supplierId && !selectedSupplierFromList);
    const selectedSupplier = selectedSupplierFromList || selectedSupplierDetail.data?.data;
    const selectedOfferEligible = !!selectedOffer && selectedSupplier?.status === 'approved' && offerIsCurrent(selectedOffer);
    const approvedBudgets = budgets.data?.data.filter(item => item.kind === 'procurement' && item.enabled && !!item.limitAmount && !!item.approvalId &&
        (!__MOCK__ || (!!budgetApprovals.data?.meta.asOf && budgetApprovals.data.data.some(approval =>
            approval.id === item.approvalId && approval.status === 'approved' && approval.resource.type === 'budget_policy' &&
            approval.resource.id === item.id && approval.resourceVersion === item.version &&
            Date.parse(approval.expiresAt) > Date.parse(budgetApprovals.data?.meta.asOf || ''))))) || [];
    const eligibleDelegations = (delegations.data?.data as PurchaseDelegation[] | undefined)?.filter(grant => grant.status === 'active' && Date.parse(grant.expiresAt) > Date.now() && grant.supplierId === selectedOffer?.supplierId && grant.warehouseId === warehouseId && grant.budgetPolicyId === budget && grant.offerSnapshots.some(snapshot => snapshot.supplierOfferId === offerId && snapshot.offerVersion === selectedOffer?.version && snapshot.unitCost.amount === selectedOffer?.unitCost.amount && snapshot.unitCost.currency === selectedOffer?.unitCost.currency && snapshot.minimumQuantity === selectedOffer?.minimumQuantity && snapshot.packSize === selectedOffer?.packSize)) || [];
    const budgetVerified = mode !== 'auto_send' || (budgetLookupsEnabled && !budgets.isPending && !budgets.isError &&
        (!__MOCK__ || (!budgetApprovals.isPending && !budgetApprovals.isError)) && approvedBudgets.some(item => item.id === budget));
    const delegationVerified = mode !== 'auto_send' || (canReadBudgetPolicies && !delegations.isPending && !delegations.isError && eligibleDelegations.some(item => item.id === delegationId));
    const ruleFormValid = selectedOfferEligible && warehouses.data?.data.some(warehouse => warehouse.id === warehouseId) && Number.isInteger(Number(reorder)) && Number(reorder) >= 0 && Number.isInteger(Number(target)) && Number(target) >= Number(reorder) && Number.isInteger(Number(safety)) && Number(safety) >= 0 && (mode !== 'auto_send' || ((__MOCK__ || !!edit) && budgetVerified && delegationVerified && autoAck));
    const open = (r: ReorderRule | null) => { setEdit(r); setWarehouseId(r?.warehouseId || shop.defaultWarehouseId); setOffer(r?.supplierOfferId || ''); setReorder(String(r?.reorderPoint ?? 5)); setTarget(String(r?.targetQuantity ?? 20)); setSafety(String(r?.safetyStock ?? 3)); setMode(r?.mode || 'draft_for_approval'); setEnabled(r?.enabled ?? true); setBudget(r?.budgetPolicyId || ''); setDelegationId(r?.purchaseDelegationId || ''); setAutoAck(false); };
    return <><PageHeader title="Đề nghị nhập" subtitle="Trừ hàng đã đặt trước khi đề xuất mua thêm. Tự gửi đơn chỉ khi được bật và đủ hạn mức." actions={<><MutationButton permission="procurement.manage" onClick={() => open(null)}>Thêm quy tắc</MutationButton><MutationButton permission="procurement.write" variant="contained" busy={evaluate.pending} onClick={() => void evaluate.execute().catch(() => undefined)}>Đánh giá nhu cầu nhập</MutationButton></>}/><ErrorNotice error={evaluate.error || purchase.error}/><Tabs value={tab} onChange={(_, v: number) => setTab(v)} sx={layoutSx.page.sectionAfter}><Tab label="Đề nghị nhập"/><Tab label="Quy tắc theo SKU"/></Tabs>{tab === 0 ? <Panel><FieldGroup bodyMode="toolbar"><FieldGroup direction={{ xs: "column", sm: "row" }} ><LookupLoadMore label="báo giá" loadedCount={offers.loadedCount} hasMore={offers.hasMore} busy={offers.isLoadingMore} onLoadMore={offers.loadMore}/><LookupLoadMore label="nhà cung cấp" loadedCount={suppliers.loadedCount} hasMore={suppliers.hasMore} busy={suppliers.isLoadingMore} onLoadMore={suppliers.loadMore}/></FieldGroup>{(offers.hasMore || suppliers.hasMore) && <Alert severity="info">Đang tải từng phần báo giá/nhà cung cấp. Hãy tải thêm trước khi xác nhận các đề xuất nằm ngoài phần đã tải.</Alert>}{offers.isPending && <Typography role="status">Đang tải danh sách báo giá…</Typography>}{offers.isError && <FieldGroup role="group" aria-label="Trạng thái danh sách báo giá" ><ErrorNotice error={offers.error}/>{canRetryLookup(offers.error) && <Button size="small" onClick={() => { void (offers.isFetchNextPageError ? offers.loadMore() : offers.refetch()); }}>Thử lại danh sách báo giá</Button>}</FieldGroup>}{!offers.isPending && !offers.isError && offers.loadedCount === 0 && <Typography role="status">Chưa có báo giá trong danh sách đã tải.</Typography>}{suppliers.isPending && <Typography role="status">Đang tải danh sách nhà cung cấp…</Typography>}{suppliers.isError && <FieldGroup role="group" aria-label="Trạng thái danh sách nhà cung cấp" ><ErrorNotice error={suppliers.error}/>{canRetryLookup(suppliers.error) && <Button size="small" onClick={() => { void (suppliers.isFetchNextPageError ? suppliers.loadMore() : suppliers.refetch()); }}>Thử lại danh sách nhà cung cấp</Button>}</FieldGroup>}{!suppliers.isPending && !suppliers.isError && suppliers.loadedCount === 0 && <Typography role="status">Chưa có nhà cung cấp trong danh sách đã tải.</Typography>}</FieldGroup><QueryState query={suggestions} pendingProfile="section">{suggestions.data && <><DataTable mobile={{ layout: 'cards', titleKey: 'sku', summaryKeys: ['supplier', 'qty', 'proposed'], actionKey: 'action' }} label="Đề nghị nhập hàng" rows={suggestions.data.data} rowKey={r => r.id} columns={[
        { key: 'sku', label: 'Biến thể', render: r => `Mã biến thể: ${r.variantId}` }, { key: 'supplier', label: 'Nhà cung cấp', render: r => {
            const offer = offers.data?.data.find(item => item.id === r.supplierOfferId);
            if (!offer) return offers.isPending ? 'Đang tải báo giá…' : offers.isError ? 'Không xác minh được báo giá' : offers.hasMore ? 'Tải thêm báo giá để xác minh' : 'Không tìm thấy báo giá trong danh sách đã tải';
            const supplier = suppliers.data?.data.find(item => item.id === offer.supplierId);
            if (!supplier) return suppliers.isPending ? 'Đang tải nhà cung cấp…' : suppliers.isError ? 'Không xác minh được nhà cung cấp' : suppliers.hasMore ? 'Tải thêm nhà cung cấp để xác minh' : 'Không tìm thấy nhà cung cấp trong danh sách đã tải';
            if (supplier.status !== 'approved') return supplier.name + ' · chưa được duyệt';
            return supplier.name;
        } }, { key: 'available', label: 'Có thể bán', align: 'right', render: r => r.available }, { key: 'incoming', label: 'Đang về', align: 'right', render: r => r.confirmedInbound }, { key: 'proposed', label: 'Đã đề xuất', align: 'right', render: r => r.openProposalQuantity },
        {
            key: 'qty', label: 'Nên nhập', align: 'right', render: r => <Typography color="primary.main" fontWeight={visualSx.typography.fontWeight.bold}>{r.suggestedQuantity}</Typography>
        },
        { key: 'reason', label: 'Căn cứ', render: r => <Stack><Typography>{r.reason}</Typography>{r.autoSendStatus && r.autoSendStatus !== 'not_attempted' && <Typography variant="caption">Tự gửi: {r.autoSendStatus}{r.autoSendReason ? ` · ${r.autoSendReason}` : ''}</Typography>}</Stack> },
        {
            key: 'action', label: 'Thao tác', render: r => <MutationButton permission="procurement.write" disabled={!!r.activePurchaseOrderId || r.suggestedQuantity <= 0 || !eligibleOffers.some(offer => offer.id === r.supplierOfferId)} busy={purchase.pending} onClick={async () => { const o = eligibleOffers.find(o => o.id === r.supplierOfferId); if (!o)
                return; try {
                await purchase.execute({ body: {
                        supplierId: o.supplierId, warehouseId: r.warehouseId, suggestionId: r.id, lines: [{ variantId: r.variantId, supplierOfferId: o.id, quantity: r.suggestedQuantity }]
                    } });
                navigate(`/s/${shop.id}/purchases`);
            }
            catch { /* visible */ } }}>Lập đơn nháp</MutationButton>
        }
    ]}/><Pager page={suggestions.data.page} cursorParam="suggestionCursor" siblingCursorParams={['ruleCursor']}/></>}</QueryState></Panel> : <Panel><QueryState query={rules} pendingProfile="section">{rules.data && <><DataTable mobile={{ layout: 'cards', titleKey: 'sku', summaryKeys: ['threshold', 'safety', 'enabled'], actionKey: 'edit' }} label="Chính sách bổ sung hàng" rows={rules.data.data} rowKey={r => r.id} columns={[
        { key: 'sku', label: 'Biến thể', render: r => `Mã biến thể: ${r.variantId}` }, { key: 'threshold', label: 'Ngưỡng / Mục tiêu', render: r => `${r.reorderPoint} / ${r.targetQuantity}` }, { key: 'safety', label: 'Tồn an toàn', render: r => r.safetyStock }, { key: 'mode', label: 'Mức tự động', render: r => <Status value={r.mode}/> }, { key: 'enabled', label: 'Bật', render: r => r.enabled ? 'Có' : 'Chưa bật' },
        {
            key: 'edit', label: 'Thao tác', render: r => <MutationButton permission="procurement.manage" onClick={() => open(r)}>Chỉnh quy tắc</MutationButton>
        }
    ]}/><Pager page={rules.data.page} cursorParam="ruleCursor" siblingCursorParams={['suggestionCursor']}/></>}</QueryState></Panel>}
 <EditDialog allowEditsWhileBusy open={edit !== undefined} title="Quy tắc nhập lại" onClose={() => setEdit(undefined)} busy={create.pending || update.pending} actions={<Button variant="contained" disabled={!ruleFormValid || create.pending || update.pending} onClick={async () => { const o = selectedOfferEligible ? selectedOffer : undefined; if (!o)
        return; const body = {
        variantId: o.variantId, warehouseId, supplierOfferId: offerId, reorderPoint: Number(reorder), targetQuantity: Number(target), safetyStock: Number(safety), mode, enabled, budgetPolicyId: budget || null
    }; try {
        if (edit)
            await update.execute({ path: { resourceId: edit.id }, body: { ...body, expectedVersion: edit.version, purchaseDelegationId: mode === 'auto_send' ? delegationId : null } });
        else
            await create.execute({ body });
        setEdit(undefined);
    }
    catch { /* visible */ } }}>Lưu quy tắc</Button>}><ErrorNotice error={create.error || update.error}/>{offerId && selectedOfferDetail.isPending && !selectedOffer && <Typography role="status">Đang tải báo giá đã chọn…</Typography>}{selectedOfferDetail.isError && <FieldGroup role="group" aria-label="Trạng thái báo giá đã chọn" ><ErrorNotice error={selectedOfferDetail.error}/>{canRetryLookup(selectedOfferDetail.error) && <Button size="small" onClick={() => { void selectedOfferDetail.refetch(); }}>Thử lại báo giá đã chọn</Button>}</FieldGroup>}{selectedOffer?.supplierId && selectedSupplierDetail.isPending && !selectedSupplier && <Typography role="status">Đang tải nhà cung cấp đã chọn…</Typography>}{selectedSupplierDetail.isError && <FieldGroup role="group" aria-label="Trạng thái nhà cung cấp đã chọn" ><ErrorNotice error={selectedSupplierDetail.error}/>{canRetryLookup(selectedSupplierDetail.error) && <Button size="small" onClick={() => { void selectedSupplierDetail.refetch(); }}>Thử lại nhà cung cấp đã chọn</Button>}</FieldGroup>}{offers.isPending && <Typography role="status">Đang tải danh sách báo giá…</Typography>}{offers.isError && <FieldGroup role="group" aria-label="Trạng thái danh sách báo giá trong quy tắc" ><ErrorNotice error={offers.error}/>{canRetryLookup(offers.error) && <Button size="small" onClick={() => { void (offers.isFetchNextPageError ? offers.loadMore() : offers.refetch()); }}>Thử lại danh sách báo giá</Button>}</FieldGroup>}{suppliers.isPending && <Typography role="status">Đang tải danh sách nhà cung cấp…</Typography>}{suppliers.isError && <FieldGroup role="group" aria-label="Trạng thái danh sách nhà cung cấp trong quy tắc" ><ErrorNotice error={suppliers.error}/>{canRetryLookup(suppliers.error) && <Button size="small" onClick={() => { void (suppliers.isFetchNextPageError ? suppliers.loadMore() : suppliers.refetch()); }}>Thử lại danh sách nhà cung cấp</Button>}</FieldGroup>}<FormFields ><PopupSelect lookup={warehouses} emptyText="Chưa có kho đang hoạt động để chọn." label="Kho nhập lại" value={warehouseId} onChange={event => setWarehouseId(event.target.value)} disabled={create.pending || update.pending}>{warehouseId && !warehouses.data?.data.some(warehouse => warehouse.id === warehouseId) && <MenuItem value={warehouseId}>Đang giữ kho {warehouseId}; tải danh mục để kiểm tra</MenuItem>}{warehouses.data?.data.map(warehouse => <MenuItem key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</MenuItem>)}</PopupSelect><LookupLoadMore label="kho nhập lại" loadedCount={warehouses.loadedCount} hasMore={warehouses.hasMore} busy={warehouses.isLoadingMore} onLoadMore={warehouses.loadMore}/><ErrorNotice error={warehouses.error}/><PopupSelect label="Báo giá / SKU" lookup={offers} emptyText="Chưa có báo giá còn hiệu lực từ nhà cung cấp đã duyệt." value={offerId} onChange={e => setOffer(e.target.value)}>{offerId && !offers.data?.data.some(offer => offer.id === offerId) && <MenuItem value={offerId}>{selectedOfferDetail.isPending ? "Đang tải báo giá đã chọn…" : selectedOfferDetail.isError ? "Không thể tải báo giá đã chọn" : selectedOffer?.variantId || selectedOffer?.id || "Không tìm thấy báo giá đã chọn"}</MenuItem>}{eligibleOffers.map(o => <MenuItem key={o.id} value={o.id}>{o.variantId} · {o.supplierId} · {o.unitCost.amount} {o.unitCost.currency} · MOQ {o.minimumQuantity} / quy cách {o.packSize}</MenuItem>)}</PopupSelect><LookupLoadMore label="báo giá" loadedCount={offers.loadedCount} hasMore={offers.hasMore} busy={offers.isLoadingMore} onLoadMore={offers.loadMore}/><FieldGroup direction="row" ><TextField label="Ngưỡng nhập" type="number" value={reorder} onChange={e => setReorder(e.target.value)} inputProps={{ min: 0, step: 1 }}/><TextField label="Nhập tới" type="number" value={target} onChange={e => setTarget(e.target.value)} inputProps={{ min: Math.max(0, Number(reorder) || 0), step: 1 }} error={Number.isFinite(Number(target)) && Number(target) < Number(reorder)}/><TextField label="Tồn an toàn" type="number" value={safety} onChange={e => setSafety(e.target.value)} inputProps={{ min: 0, step: 1 }}/></FieldGroup><TextField label="Mức tự động" select value={mode} onChange={e => { setMode(e.target.value as typeof mode); setDelegationId(''); }}><MenuItem value="notify_only">1 · Chỉ cảnh báo</MenuItem><MenuItem value="draft_for_approval">2 · Lập nháp chờ duyệt</MenuItem><MenuItem value="auto_send" disabled={!__MOCK__ && !edit}>3 · Tự gửi trong hạn mức</MenuItem></TextField>{mode === 'auto_send' && <>{__MOCK__ && <Alert severity="warning">Worker MSW local ghi nhận kết quả xác định; không gọi AI, nhà cung cấp hoặc dịch vụ thanh toán.</Alert>}{!canReadBudgetPolicies && <Alert severity="info">Vai trò hiện tại không có quyền xem ngân sách/ủy quyền; không thể lưu chế độ tự gửi.</Alert>}{canReadBudgetPolicies && budgets.isPending && <Typography role="status">Đang tải chính sách ngân sách mua hàng…</Typography>}{canReadBudgetPolicies && budgets.isError && <FieldGroup role="group" aria-label="Trạng thái chính sách ngân sách mua hàng"><ErrorNotice error={budgets.error}/>{canRetryLookup(budgets.error) && <Button size="small" onClick={() => { void budgets.refetch(); }}>Thử lại chính sách ngân sách</Button>}</FieldGroup>}{canReadBudgetPolicies && !budgets.isPending && !budgets.isError && approvedBudgets.length === 0 && <Typography role="status">Không có chính sách ngân sách mua hàng đang bật và có hạn mức.</Typography>}{canReadBudgetPolicies && approvedBudgets.length > 0 && <PopupSelect label="Ngân sách mua hàng đã duyệt" lookup={budgetLookupsEnabled ? budgets : undefined} emptyText="Chưa có ngân sách mua hàng hợp lệ cho quy tắc này." value={budget} onChange={e => { setBudget(e.target.value); setDelegationId(''); }}>{approvedBudgets.map(item => <MenuItem key={item.id} value={item.id}>{item.id} · {item.limitAmount?.amount} {item.limitAmount?.currency}</MenuItem>)}</PopupSelect>}{canReadBudgetPolicies && delegations.isPending && <Typography role="status">Đang tải ủy quyền phù hợp…</Typography>}{canReadBudgetPolicies && delegations.isError && <FieldGroup role="group" aria-label="Trạng thái ủy quyền mua hàng"><ErrorNotice error={delegations.error}/><Button size="small" onClick={() => { void delegations.refetch(); }}>Thử lại ủy quyền</Button></FieldGroup>}{canReadBudgetPolicies && !delegations.isPending && !delegations.isError && eligibleDelegations.length === 0 && <Typography role="status">Không có ủy quyền đang hiệu lực khớp nhà cung cấp, kho, báo giá snapshot và ngân sách.</Typography>}{eligibleDelegations.length > 0 && <PopupSelect label="Ủy quyền purchase.send" lookup={canReadBudgetPolicies ? delegations : undefined} emptyText={!budget ? "Chọn ngân sách để kiểm tra ủy quyền." : "Chưa có ủy quyền khớp ngân sách, báo giá và kho."} value={delegationId} onChange={e => setDelegationId(e.target.value)}>{eligibleDelegations.map(grant => <MenuItem key={grant.id} value={grant.id}>{grant.id} · tối đa {grant.maxPerOrder.amount} {grant.maxPerOrder.currency}/đơn · đến {dateTime(grant.expiresAt, shop.timezone)}</MenuItem>)}</PopupSelect>}<FormControlLabel label="Tôi đã kiểm giới hạn, snapshot và phạm vi tự gửi" control={<Checkbox checked={autoAck} onChange={e => setAutoAck(e.target.checked)}/>} /></>}<FormControlLabel label="Bật quy tắc" control={<Checkbox checked={enabled} onChange={e => setEnabled(e.target.checked)}/>} /></FormFields></EditDialog></>;
}
function canRetryLookup(error: unknown) {
    return !(error instanceof ApiError) || (error.status !== 403 && error.status !== 404);
}
type PurchaseDraftLine = { key: number; supplierOfferId: string; quantity: string };

function quantityMatchesOffer(quantity: string, offer: SupplierOffer | undefined) {
    const value = Number(quantity);
    return !!offer && Number.isInteger(value) && value >= offer.minimumQuantity && value % offer.packSize === 0;
}

function offerIsCurrent(offer: SupplierOffer) {
    return !offer.validUntil || Date.parse(offer.validUntil) > Date.now();
}

export function PurchasesPage() {
    const { shop } = useScope();
    const [params, setParams] = useSearchParams();
    const selected = params.get('purchaseId');
    const setSelected = (id: string | null) => setParams(previous => {
        const next = new URLSearchParams(previous);
        if (id) next.set('purchaseId', id);
        else next.delete('purchaseId');
        return next;
    }, { replace: true });
    const list = useApi('listPurchaseOrders', { query: { limit: 20, cursor: params.get('cursor') || undefined } });
    const suppliers = usePagedApi('listSuppliers');
    const offers = usePagedApi('listSupplierOffers');
    const warehouses = usePagedApi('listWarehouses', { query: { status: 'active', limit: 20 } });
    const [warehouseId, setWarehouseId] = useState(shop.defaultWarehouseId);
    const create = useCommand('createPurchaseOrder', ['listPurchaseOrders']);
    const [open, setOpen] = useState(false), [supplierId, setSupplierId] = useState(''), [poLines, setPoLines] = useState<PurchaseDraftLine[]>([{ key: 1, supplierOfferId: '', quantity: '1' }]), [nextLineKey, setNextLineKey] = useState(2), [draftCommit, setDraftCommit] = useState<{ scope: string | null; sequence: number }>();
    const selectedSupplier = suppliers.data?.data.find(supplier => supplier.id === supplierId);
    const availableOffers = offers.data?.data.filter(offer => offer.supplierId === supplierId && offer.unitCost.currency === selectedSupplier?.currency && offerIsCurrent(offer)) || [];
    const canCreate = warehouses.data?.data.some(warehouse => warehouse.id === warehouseId) && !!selectedSupplier && selectedSupplier.status === 'approved' && poLines.length > 0 && poLines.every(line => quantityMatchesOffer(line.quantity, availableOffers.find(offer => offer.id === line.supplierOfferId))) && new Set(poLines.map(line => line.supplierOfferId)).size === poLines.length && !create.pending;
    const startPurchase = () => {
        setSupplierId('');
        setWarehouseId(shop.defaultWarehouseId);
        setPoLines([{ key: 1, supplierOfferId: '', quantity: '1' }]);
        setNextLineKey(2);
        setOpen(true);
    };
    const selectSupplier = (nextSupplierId: string) => {
        setSupplierId(nextSupplierId);
        setPoLines([{ key: 1, supplierOfferId: '', quantity: '1' }]);
        setNextLineKey(2);
    };
    const selectOffer = (key: number, supplierOfferId: string) => {
        const offer = availableOffers.find(item => item.id === supplierOfferId);
        const quantity = offer ? String(Math.ceil(offer.minimumQuantity / offer.packSize) * offer.packSize) : '1';
        setPoLines(lines => lines.map(line => line.key === key ? { ...line, supplierOfferId, quantity } : line));
    };
    const submit = async () => {
        if (!canCreate || !selectedSupplier) return;
        const lines = poLines.map(line => {
            const offer = availableOffers.find(item => item.id === line.supplierOfferId);
            if (!offer) throw new Error('Báo giá không còn khả dụng. Tải lại danh sách trước khi lập đơn.');
            return { variantId: offer.variantId, supplierOfferId: offer.id, quantity: Number(line.quantity) };
        });
        try {
            const result = await create.execute({ body: { supplierId: selectedSupplier.id, warehouseId, suggestionId: null, lines } });
            setDraftCommit(previous => ({ scope: null, sequence: (previous?.sequence || 0) + 1 }));
            setOpen(false);
            setSelected(result.data.id);
        }
        catch { /* keep the complete draft visible after API rejection */ }
    };
    return <><PageHeader title="Đơn mua hàng" subtitle="Duyệt đúng nội dung trước khi gửi. Kết quả gửi chưa rõ phải đối chiếu, không gửi lại mù quáng." actions={<MutationButton permission="procurement.write" variant="contained" onClick={startPurchase}>Tạo đơn mua</MutationButton>}/><Panel><QueryState query={list} pendingProfile="section">{list.data && <><DataTable mobile={{ layout: 'cards', titleKey: 'id', summaryKeys: ['supplier', 'total', 'status'], actionKey: 'action' }} label="Đơn mua hàng" rows={list.data.data} rowKey={p => p.id} columns={[
        { key: 'id', label: 'Đơn mua', render: p => <Typography fontWeight={visualSx.typography.fontWeight.strong}>{p.id}</Typography> }, { key: 'supplier', label: 'Nhà cung cấp', render: p => suppliers.data?.data.find(s => s.id === p.supplierId)?.name || `Mã nhà cung cấp: ${p.supplierId}` }, { key: 'total', label: 'Tổng cam kết', render: p => <Amount value={p.total}/> }, { key: 'status', label: 'Trạng thái', render: p => <Status value={p.status}/> }, { key: 'ref', label: 'Tham chiếu', render: p => p.externalReference || 'Chưa gửi' }, { key: 'action', label: 'Thao tác', render: p => <Button onClick={() => setSelected(p.id)}>Xem chi tiết</Button> }
    ]}/><Pager page={list.data.page}/></>}</QueryState></Panel>
    <EditDialog width="wide" open={open} title="Đơn mua mới" onClose={() => setOpen(false)} busy={create.pending} draftCommit={draftCommit} actions={<Button variant="contained" disabled={!canCreate} onClick={() => void submit()}>Lưu đơn nháp</Button>}>
        <ErrorNotice error={create.error || warehouses.error}/><FormFields ><PopupSelect lookup={warehouses} emptyText="Chưa có kho đang hoạt động để chọn." label="Kho nhận hàng" value={warehouseId} onChange={event => setWarehouseId(event.target.value)} disabled={create.pending}>{warehouseId && !warehouses.data?.data.some(warehouse => warehouse.id === warehouseId) && <MenuItem value={warehouseId}>Đang giữ kho {warehouseId}; tải danh mục để kiểm tra</MenuItem>}{warehouses.data?.data.map(warehouse => <MenuItem key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</MenuItem>)}</PopupSelect><LookupLoadMore label="kho nhận hàng" loadedCount={warehouses.loadedCount} hasMore={warehouses.hasMore} busy={warehouses.isLoadingMore} onLoadMore={warehouses.loadMore}/>
            <PopupSelect label="Nhà cung cấp đã duyệt" lookup={suppliers} emptyText={suppliers.hasMore ? "Tải thêm để tìm nhà cung cấp đã duyệt." : "Chưa có nhà cung cấp được duyệt để lập đơn."} value={supplierId} onChange={event => selectSupplier(event.target.value)}>{supplierId && !suppliers.data?.data.some(supplier => supplier.id === supplierId) && <MenuItem value={supplierId}>{supplierId}</MenuItem>}{suppliers.data?.data.filter(supplier => supplier.status === 'approved').map(supplier => <MenuItem key={supplier.id} value={supplier.id}>{supplier.name}</MenuItem>)}</PopupSelect>
            <LookupLoadMore label="nhà cung cấp" loadedCount={suppliers.loadedCount} hasMore={suppliers.hasMore} busy={suppliers.isLoadingMore} onLoadMore={suppliers.loadMore}/>
            {suppliers.isError && <FieldGroup ><ErrorNotice error={suppliers.error}/><Button size="small" onClick={() => { void (suppliers.isFetchNextPageError ? suppliers.loadMore() : suppliers.refetch()); }}>Thử lại danh sách nhà cung cấp</Button></FieldGroup>}
            {poLines.map((line, index) => {
                const lineOffer = availableOffers.find(offer => offer.id === line.supplierOfferId);
                const choices = availableOffers.filter(offer => !poLines.some(other => other.key !== line.key && other.supplierOfferId === offer.id));
                return <FormFields key={line.key} bodyMode="outlined">
                    <FieldGroup direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" >
                        <Typography fontWeight={visualSx.typography.fontWeight.strong}>Dòng hàng {index + 1}</Typography>
                        {poLines.length > 1 && <Button data-draft-edit color="inherit" onClick={() => setPoLines(lines => lines.filter(item => item.key !== line.key))}>Xóa dòng {index + 1}</Button>}
                    </FieldGroup>
                    <FormFields direction={{ xs: 'column', sm: 'row' }} >
                        <PopupSelect fullWidth label={`Báo giá dòng ${index + 1}`} lookup={supplierId ? offers : undefined} emptyText={supplierId ? "Chưa có báo giá phù hợp cho dòng này." : "Chọn nhà cung cấp để xem báo giá."} value={line.supplierOfferId} onChange={event => selectOffer(line.key, event.target.value)}>
                            {choices.map(offer => <MenuItem key={offer.id} value={offer.id}>{offer.variantId} · {offer.unitCost.amount} {offer.unitCost.currency} · MOQ {offer.minimumQuantity} / quy cách {offer.packSize}</MenuItem>)}
                        </PopupSelect>
                        {lineOffer && <TextField size="small" label={`Số lượng dòng ${index + 1}`} type="number" value={line.quantity} onChange={event => setPoLines(lines => lines.map(item => item.key === line.key ? { ...item, quantity: event.target.value } : item))} inputProps={{ min: lineOffer.minimumQuantity, step: lineOffer.packSize }} error={!!line.quantity && !quantityMatchesOffer(line.quantity, lineOffer)} helperText={`Số nguyên, tối thiểu ${lineOffer.minimumQuantity} và bội số ${lineOffer.packSize}.`}/>}
                    </FormFields>
                </FormFields>;
            })}
            <LookupLoadMore label="báo giá" loadedCount={offers.loadedCount} hasMore={offers.hasMore} busy={offers.isLoadingMore} onLoadMore={offers.loadMore}/>
            {offers.isError && <FieldGroup ><ErrorNotice error={offers.error}/><Button size="small" onClick={() => { void (offers.isFetchNextPageError ? offers.loadMore() : offers.refetch()); }}>Thử lại danh sách báo giá</Button></FieldGroup>}
            {offers.hasMore && <Alert severity="info">Bộ chọn chỉ lọc trong {offers.loadedCount} báo giá đã tải. Tải thêm để tìm offer của nhà cung cấp đã chọn.</Alert>}
            <Button data-draft-edit disabled={!supplierId || !availableOffers.some(offer => !poLines.some(line => line.supplierOfferId === offer.id))} onClick={() => { setPoLines(lines => [...lines, { key: nextLineKey, supplierOfferId: '', quantity: '1' }]); setNextLineKey(key => key + 1); }}>Thêm dòng hàng</Button>
            <Alert severity="info">Giá theo từng báo giá đã chọn; tổng cam kết chính thức do API trả về và được gắn vào nội dung xin duyệt.</Alert>
        </FormFields>
    </EditDialog>{selected && <PurchaseDialog resourceId={selected} onClose={() => setSelected(null)}/>}</>;
}
function PurchaseDialog({ resourceId, onClose }: {
    resourceId: string;
    onClose: () => void;
}) {
    const { shop } = useScope();
    const get = useApi('getPurchaseOrder', { path: { resourceId } });
    const p = get.data?.data;
    const approval = useCommand('requestPurchaseApproval', ['getPurchaseOrder', 'listPurchaseOrders', 'listApprovals']);
    const send = useCommand('sendPurchaseOrder', ['getPurchaseOrder', 'listPurchaseOrders', 'listApprovals']);
    const confirm = useCommand('confirmPurchaseOrder', ['getPurchaseOrder', 'listPurchaseOrders']);
    const cancel = useCommand('cancelPurchaseOrder', ['getPurchaseOrder', 'listPurchaseOrders', 'listPurchaseSuggestions']);
    const [action, setAction] = useState<'send' | 'manual_handoff' | 'cancel' | 'confirm' | null>(null), [external, setExternal] = useState(''), [proof, setProof] = useState(''), [draftCommit, setDraftCommit] = useState<{ scope: string | null; sequence: number }>();
    const unresolvedSend = send.unresolved;
    const sendAction = p?.allowedActions.includes('manual_handoff') ? 'manual_handoff' : 'send';
    const manualHandoff = action === 'manual_handoff';
    const sendPurchase = async () => {
        try {
            return await send.execute({ path: { resourceId }, body: { expectedVersion: p?.version || 1, approvalId: p?.approvalId || '', intentHash: p?.intentHash || '' } });
        }
        catch (error) {
            if (error instanceof UnknownResultError) setAction(null);
            throw error;
        }
    };
    return <><EditDialog width="wide" open title={`Đơn mua ${resourceId}`} onClose={onClose} cancelLabel="Đóng" actions={null}><ErrorNotice error={approval.error || send.error}/><QueryState query={get}>{p && <FormFields ><Status value={p.status}/><DetailLine label="Nhà cung cấp"><PurchaseSupplierName supplierId={p.supplierId}/></DetailLine><DetailLine label="Tổng cam kết"><Amount wrap value={p.total}/></DetailLine><DataTable mobile={{ layout: 'comparison' }} label="Sản phẩm trong đơn mua" rows={p.lines} rowKey={l => l.id} columns={[
        { key: 'sku', label: 'Biến thể', render: l => l.variantId }, { key: 'qty', label: 'Đặt', render: l => l.quantity }, { key: 'received', label: 'Đã nhận', render: l => l.receivedQuantity }, { key: 'cost', label: 'Đơn giá', render: l => <Amount value={l.unitCost}/> }
    ]}/><Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>Hash nội dung: {p.intentHash}</Typography><FieldGroup direction="row"  flexWrap="wrap"><MutationButton permission="procurement.write" allowedActions={p.allowedActions} action="request_approval" busy={approval.pending} onClick={() => void approval.execute({ path: { resourceId }, body: { expectedVersion: p.version } }).catch(() => undefined)}>Xin phê duyệt</MutationButton><MutationButton permission="procurement.send" allowedActions={p.allowedActions} action={sendAction} variant="contained" disabled={unresolvedSend} onClick={() => setAction(sendAction)}>{sendAction === 'manual_handoff' ? 'Bàn giao thủ công' : 'Gửi đơn mua'}</MutationButton><MutationButton permission="procurement.write" allowedActions={p.allowedActions} action="confirm" onClick={() => setAction('confirm')}>Nhà cung cấp đã xác nhận</MutationButton><MutationButton permission="procurement.write" allowedActions={p.allowedActions} action="cancel" color="error" onClick={() => setAction('cancel')}>Hủy đơn</MutationButton></FieldGroup>{p.approvalId && <RouteLink to={`/s/${shop.id}/approvals`}>Xem phê duyệt {p.approvalId}</RouteLink>}{['confirmed', 'part_received'].includes(p.status) && <RouteLink to={`/s/${shop.id}/receipts?purchaseOrderId=${p.id}`}>Nhận hàng theo đơn này</RouteLink>}{(p.status === 'unknown' || unresolvedSend) && <Alert severity="warning">Chưa xác minh kết quả gửi. Không gửi lại; hãy kiểm tra trạng thái lệnh trước khi tiếp tục.</Alert>}</FormFields>}</QueryState></EditDialog>
 <ConfirmDialog open={(action === 'send' || manualHandoff) && !unresolvedSend}
    title={manualHandoff ? 'Bàn giao đơn mua đã duyệt' : 'Gửi đơn mua đã duyệt'}
    confirmLabel={manualHandoff ? 'Tạo việc bàn giao' : 'Gửi đơn mua'}
    description={manualHandoff
        ? `Đơn mua ${p?.id || resourceId} · ${p?.total.amount || ''} ${p?.total.currency || ''}. Tạo công việc để gửi đúng đơn đã duyệt qua kênh thủ công được cấp phép. Khi nhà cung cấp phản hồi, nhập mã bằng chứng đã kiểm.`
        : `Đơn mua ${p?.id || resourceId} · ${p?.total.amount || ""} ${p?.total.currency || ""}: gửi đúng nội dung đã được duyệt cho nhà cung cấp ${p?.supplierId || ""}. Không chuyển tiền; kết quả chưa rõ phải được kiểm tra trước khi gửi lại.`}
    onClose={() => setAction(null)} error={send.error} busy={send.pending} onConfirm={sendPurchase}/>
 <ConfirmDialog open={action === 'cancel'} title="Hủy đơn mua" confirmLabel="Hủy đơn mua" description={`Đơn mua ${p?.id || resourceId}: hủy tác vụ chưa được tiếp nhận khi đủ điều kiện. Không coi việc hủy UI là thu hồi tác động nhà cung cấp đã nhận.`} requireReason onClose={() => setAction(null)} error={cancel.error} busy={cancel.pending} onConfirm={reason => cancel.execute({ path: { resourceId }, body: { expectedVersion: p?.version || 1, reason } })}/>
 <EditDialog open={action === 'confirm'} title="Ghi nhận xác nhận của nhà cung cấp" onClose={() => setAction(null)} busy={confirm.pending} draftCommit={draftCommit} actions={<Button variant="contained" disabled={!external || !proof || confirm.pending} onClick={async () => { try {
        await confirm.execute({ path: { resourceId }, body: { expectedVersion: p?.version || 1, externalReference: external, supplierConfirmationRef: proof } });
        setDraftCommit(previous => ({ scope: null, sequence: (previous?.sequence || 0) + 1 }));
        setAction(null);
    }
    catch { /* visible */ } }}>Ghi xác nhận</Button>}><ErrorNotice error={confirm.error}/><FormFields ><TextField label="Tham chiếu đơn phía nhà cung cấp" value={external} onChange={e => setExternal(e.target.value)}/><TextField label="Mã bằng chứng xác nhận" value={proof} onChange={e => setProof(e.target.value)}/></FormFields></EditDialog></>;
}
export function ReceiptsPage() {
    const [searchParams] = useSearchParams();
    const list = useApi('listGoodsReceipts', { query: useListQuery('listGoodsReceipts') });
    const orders = usePagedApi('listPurchaseOrders');
    const [open, setOpen] = useState(false), [orderId, setOrderId] = useState(() => searchParams.get('purchaseOrderId') || ''), [document, setDocument] = useState(''), [quantities, setQuantities] = useState<Record<string, { accepted: string; rejected: string; reason: string }>>({}), [selectedId, setSelectedId] = useState<string | null>(null), [confirmPost, setConfirmPost] = useState(false);
    const purchaseOrder = useApi('getPurchaseOrder', { path: { resourceId: orderId } }, !!orderId);
    const order = purchaseOrder.data?.data;
    const receiptDetail = useApi('getGoodsReceipt', { path: { resourceId: selectedId || '' } }, !!selectedId);
    const receipt: GoodsReceipt | undefined = receiptDetail.data?.data;
    const create = useCommand('createGoodsReceipt', ['listGoodsReceipts']);
    const post = useCommand('postGoodsReceipt', ['getGoodsReceipt', 'getPurchaseOrder', 'listGoodsReceipts', 'listPurchaseOrders', 'listStockSnapshots', 'listStockMovements', 'listDebtItems', 'listJournals', 'getLedger', 'getTrialBalance', 'getBalanceSheet', 'getProfitLoss', 'getDashboard']);
    const receiptLines = order?.lines.flatMap(line => {
        const input = quantities[line.id] || { accepted: '0', rejected: '0', reason: '' };
        const accepted = Number(input.accepted || 0), rejected = Number(input.rejected || 0);
        return accepted + rejected > 0 ? [{ purchaseLineId: line.id, acceptedQuantity: accepted, rejectedQuantity: rejected, reason: input.reason.trim() }] : [];
    }) || [];
    const receiptLinesValid = !!order && receiptLines.length > 0 && receiptLines.every(input => {
        const original = order.lines.find(line => line.id === input.purchaseLineId);
        const remaining = original ? original.quantity - original.receivedQuantity - original.rejectedQuantity : 0;
        return Number.isInteger(input.acceptedQuantity) && input.acceptedQuantity >= 0 && Number.isInteger(input.rejectedQuantity) && input.rejectedQuantity >= 0 && input.acceptedQuantity + input.rejectedQuantity <= remaining && (input.rejectedQuantity === 0 || !!input.reason) && codePointLength(input.reason) <= 1000;
    });
    const createValid = !!order && ['confirmed', 'part_received'].includes(order.status) && document.trim().length > 0 && codePointLength(document.trim()) <= 160 && receiptLinesValid && !create.pending;
    const createReceipt = async () => {
        if (!createValid || !order) return;
        try {
            await create.execute({ body: { purchaseOrderId: order.id, expectedPurchaseVersion: order.version, sourceDocumentRef: document.trim(), lines: receiptLines } });
            setOpen(false);
            setOrderId('');
            setDocument('');
            setQuantities({});
        }
        catch { /* retain checked quantities and document after API rejection */ }
    };
    const postReceipt = async () => {
        if (!receipt || receipt.status !== 'draft') return;
        try {
            await post.execute({ path: { resourceId: receipt.id }, body: { expectedVersion: receipt.version } });
            setConfirmPost(false);
        }
        catch { /* leave the dialog and user intent visible for reconciliation */ }
    };
    return <><PageHeader title="Nhận hàng" subtitle="Nhận từng phần, ghi hàng đạt/hỏng; chỉ hàng đạt làm tăng tồn và công nợ mô phỏng." actions={<MutationButton permission="procurement.write" variant="contained" onClick={() => { setOrderId(searchParams.get('purchaseOrderId') || ''); setDocument(''); setQuantities({}); setOpen(true); }}>Tạo phiếu nhận</MutationButton>}/><Panel><Toolbar operation="listGoodsReceipts" /><QueryState query={list} pendingProfile="section">{list.data && <><DataTable mobile={{ layout: 'cards', titleKey: 'id', summaryKeys: ['po', 'source', 'state'], actionKey: 'action' }} label="Phiếu nhận hàng" rows={list.data.data} rowKey={r => r.id} columns={[
        { key: 'id', label: 'Phiếu nhận', render: r => r.id }, { key: 'po', label: 'Đơn mua', render: r => r.purchaseOrderId }, { key: 'source', label: 'Chứng từ nguồn', render: r => r.sourceDocumentRef }, { key: 'state', label: 'Trạng thái', render: r => <Status value={r.status}/> },
        {
            key: 'action', label: 'Thao tác', render: r => <MutationButton permission="procurement.receive" disabled={r.status !== 'draft'} onClick={() => { setConfirmPost(false); setSelectedId(r.id); }}>Xem / ghi nhận phiếu</MutationButton>
        }
    ]}/><Pager page={list.data.page}/></>}</QueryState></Panel>
    <EditDialog width="wide" open={open} title="Phiếu nhận hàng mới" onClose={() => setOpen(false)} busy={create.pending} actions={<Button variant="contained" disabled={!createValid} onClick={() => void createReceipt()}>Tạo phiếu nháp</Button>}>
        <ErrorNotice error={create.error}/><FormFields >
            <PopupSelect label="Đơn mua đã xác nhận" lookup={orders} emptyText="Chưa có đơn mua đủ điều kiện nhận." value={orderId} onChange={event => { setOrderId(event.target.value); setQuantities({}); }} disabled={orders.isPending && !orders.data}>
                {orderId && !orders.data?.data.some(item => item.id === orderId) && <MenuItem value={orderId}>{order?.id || (purchaseOrder.isPending ? 'Đang tải đơn đã chọn…' : orderId)}</MenuItem>}
                {orders.data?.data.filter(item => ['confirmed', 'part_received'].includes(item.status)).map(item => <MenuItem key={item.id} value={item.id}>{item.id}</MenuItem>)}
            </PopupSelect>
            <LookupLoadMore label="đơn mua" loadedCount={orders.loadedCount} hasMore={orders.hasMore} busy={orders.isLoadingMore} onLoadMore={orders.loadMore}/>
            {orders.isError && <FieldGroup ><ErrorNotice error={orders.error}/><Button size="small" onClick={() => { void (orders.isFetchNextPageError ? orders.loadMore() : orders.refetch()); }}>Thử lại danh sách đơn mua</Button></FieldGroup>}
            <TextField label="Mã phiếu giao / chứng từ nguồn" value={document} onChange={event => setDocument(limitCodePoints(event.target.value, 160))} />
            {orderId && <QueryState query={purchaseOrder}>{order && <FormFields >
                {order.lines.map(line => {
                    const input = quantities[line.id] || { accepted: '0', rejected: '0', reason: '' };
                    const remaining = line.quantity - line.receivedQuantity - line.rejectedQuantity;
                    const invalid = !!input.accepted && !Number.isInteger(Number(input.accepted)) || !!input.rejected && !Number.isInteger(Number(input.rejected)) || Number(input.accepted || 0) + Number(input.rejected || 0) > remaining || (Number(input.rejected || 0) > 0 && !input.reason.trim());
                    return <FormFields key={line.id} bodyMode="outlined">
                        <Typography fontWeight={visualSx.typography.fontWeight.strong}>Mã biến thể: {line.variantId}</Typography>
                        <Typography variant="caption">Đặt {line.quantity} · đã nhận {line.receivedQuantity} · bị từ chối {line.rejectedQuantity} · còn {remaining}</Typography>
                        <FieldGroup direction={{ xs: 'column', sm: 'row' }} >
                            <TextField label={`Nhận đạt mã biến thể ${line.variantId}`} type="number" value={input.accepted} onChange={event => setQuantities(previous => ({ ...previous, [line.id]: { ...input, accepted: event.target.value } }))} inputProps={{ min: 0, max: remaining, step: 1 }} error={invalid}/>
                            <TextField label={`Từ chối / hỏng mã biến thể ${line.variantId}`} type="number" value={input.rejected} onChange={event => setQuantities(previous => ({ ...previous, [line.id]: { ...input, rejected: event.target.value } }))} inputProps={{ min: 0, max: remaining, step: 1 }} error={invalid}/>
                        </FieldGroup>
                        <TextField label={`Ghi chú kiểm hàng mã biến thể ${line.variantId}`} fullWidth value={input.reason} onChange={event => setQuantities(previous => ({ ...previous, [line.id]: { ...input, reason: limitCodePoints(event.target.value, 1000) } }))}  error={invalid && Number(input.rejected || 0) > 0} helperText={Number(input.rejected || 0) > 0 && !input.reason.trim() ? 'Cần ghi rõ lý do hàng bị từ chối.' : undefined}/>
                    </FormFields>;
                })}
            </FormFields>}</QueryState>}
        </FormFields>
    </EditDialog>
    <EditDialog width="wide" open={!!selectedId} title={`Phiếu nhận ${selectedId || ''}`} onClose={() => { setConfirmPost(false); setSelectedId(null); }} busy={post.pending} cancelLabel="Đóng"
        actions={receipt?.status === 'draft' && <MutationButton permission="procurement.receive" variant="contained" busy={post.pending} disabled={receiptDetail.isLoading} onClick={() => setConfirmPost(true)}>Kiểm & ghi nhận vào kho</MutationButton>}>
        <ErrorNotice error={receiptDetail.error || post.error}/><QueryState query={receiptDetail}>{receipt && <FieldGroup >
            <DetailLine label="Đơn mua">{receipt.purchaseOrderId}</DetailLine>
            <DetailLine label="Chứng từ nguồn">{receipt.sourceDocumentRef}</DetailLine>
            <DetailLine label="Trạng thái"><Status value={receipt.status}/></DetailLine>
            <DataTable mobile={{ layout: 'comparison' }} label="Các dòng kiểm nhận" rows={receipt.lines} rowKey={line => line.purchaseLineId} columns={[
                { key: 'line', label: 'Dòng đơn mua', render: line => line.purchaseLineId },
                { key: 'accepted', label: 'Nhận đạt', align: 'right', render: line => line.acceptedQuantity },
                { key: 'rejected', label: 'Từ chối', align: 'right', render: line => line.rejectedQuantity },
                { key: 'reason', label: 'Lý do', render: line => line.reason || '—' },
            ]}/>
            {receipt.status === 'posted' && <Alert severity="success">Phiếu đã được ghi nhận. Ghi sổ kho/công nợ không thể gửi lại từ trạng thái này.</Alert>}
        </FieldGroup>}</QueryState>
    </EditDialog>
    <ConfirmDialog open={confirmPost && !!selectedId && receipt?.status === 'draft'} title="Ghi nhận hàng đã kiểm vào kho" confirmLabel="Ghi nhận vào kho" description={`Phiếu ${receipt?.id || ''}: ${receipt?.lines.map(line => `${line.acceptedQuantity} nhận đạt, ${line.rejectedQuantity} từ chối`).join('; ') || ''}. Chỉ lượng đạt tăng tồn và công nợ mô phỏng; API kiểm lại version và chống ghi trùng.`} onClose={() => setConfirmPost(false)} busy={post.pending} error={post.error} onConfirm={postReceipt}/></>;
}

function supplierSnapshot(supplier: Supplier) {
    return { version: supplier.version, values: { name: supplier.name, contact: supplier.contactLabel, lead: String(supplier.leadTimeDays), terms: supplier.paymentTerms, method: supplier.sendMethod, adapter: supplier.approvedAdapterId || '' } };
}
