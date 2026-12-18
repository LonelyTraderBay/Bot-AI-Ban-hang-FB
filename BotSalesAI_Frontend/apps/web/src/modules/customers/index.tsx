import {label as businessLabel} from '@/shared/model/labels';
import {useListReturn} from '@/shared/model/list-return';
import { markDraftClean, useDraftForm } from '@/shared/model/dirty-drafts';
import { ActionGroup, FieldGroup, FormFields, PageSections, SectionGrid, SurfaceContent } from '../../shared/ui/composition';
import { useMemo, useRef, useState } from 'react';
import { visualSx } from '@/shared/ui/visual';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import type { Customer, ServiceCase, CustomerWritePatch } from '@botsales/contracts';
import { useVersionedDraft } from '@/shared/model/versioned-draft';
import { DraftConflict } from '@/shared/ui/draft-conflict';
import { useApi, useCommand, usePagedApi } from '@/shared/api/hooks';
import { useScope, useCan, useCanWrite } from '@/shared/model/scope';
import { useListQuery } from '@/shared/model/filters';
import { limitCodePoints, codePointLength, dateTime } from '@/shared/model/format';
import { Amount, PageHeader, Panel, DataTable, QueryState, Toolbar, Pager, Status, MutationButton, EditDialog, ErrorNotice, RouteLink, DetailLine, LookupLoadMore, PopupSelect } from '@/shared/ui/components';
import { layoutSx } from '@/shared/ui/layout';
import { AddressesPanel } from './addresses';
const customerFormFields = [
    { name: 'displayName', labelKey: 'customers.form.customerName', multiline: false },
    { name: 'phone', labelKey: 'customers.form.phone', multiline: false },
    { name: 'email', labelKey: 'customers.form.email', multiline: false },
    { name: 'notes', labelKey: 'customers.form.notes', multiline: true },
] as const;
function createCustomerSchema(copy: {
    nameRequired: string;
    nameMax: string;
    phoneMax: string;
    emailFormat: string;
    notesMax: string;
}) {
    return z.object({
        displayName: z.string().trim().min(1, copy.nameRequired).refine(value => codePointLength(value) <= 160, copy.nameMax),
        phone: z.string().refine(value => codePointLength(value) <= 40, copy.phoneMax),
        email: z.string().email(copy.emailFormat).or(z.literal('')),
        notes: z.string().refine(value => codePointLength(value) <= 4000, copy.notesMax),
    });
}
type CustomerFields = z.infer<ReturnType<typeof createCustomerSchema>>;
function useCustomerCopy() {
    const { t } = useTranslation();
    const schema = useMemo(() => createCustomerSchema({
        nameRequired: t('customers.validation.nameRequired'),
        nameMax: t('customers.validation.nameMax'),
        phoneMax: t('customers.validation.phoneMax'),
        emailFormat: t('customers.validation.emailFormat'),
        notesMax: t('customers.validation.notesMax'),
    }), [t]);
    return { t, schema };
}
export function CustomersPage() {
    const { t, schema } = useCustomerCopy();
    const { shop } = useScope();
    const navigate = useNavigate();
    const list = useApi('listCustomers', { query: useListQuery('listCustomers') });
    const create = useCommand('createCustomer', ['listCustomers']);
    const [open, setOpen] = useState(false);
    const form = useForm<CustomerFields>({ defaultValues: { displayName: '', phone: '', email: '', notes: '' }, resolver: zodResolver(schema) });
    const createForm = useRef<HTMLFormElement>(null);
    const submit = form.handleSubmit(async (fields) => { try {
        const response = await create.execute({ body: { ...fields, phone: fields.phone || null, email: fields.email || null } });
        if (createForm.current) {
            markDraftClean(createForm.current);
            const dialog = createForm.current.closest<HTMLElement>('[role="dialog"]');
            if (dialog) { dialog.dataset.draftClean = 'true'; delete dialog.dataset.draftDirty; }
        }
        setOpen(false);
        form.reset();
        navigate(`/s/${shop.id}/customers/${response.data.id}`);
    }
    catch { /* error stays in dialog */ } });
    return <><PageHeader title={t('customers.list.title')} subtitle={t('customers.list.subtitle')} actions={<MutationButton permission="customers.write" variant="contained" onClick={() => setOpen(true)}>{t('customers.list.addAction')}</MutationButton>}/><Panel><Toolbar operation="listCustomers" placeholder={t('customers.list.searchPlaceholder')} cursorParam="cursor"/><QueryState query={list} pendingProfile="section">{list.data && <><DataTable mobile={{ layout: 'cards', titleKey: 'name', summaryKeys: ['phone', 'email'], actionKey: 'action' }} label={t('customers.list.tableLabel')} empty={t('customers.list.empty')} rows={list.data.data} rowKey={c => c.id} columns={[
        { key: 'name', label: t('customers.list.customerColumn'), render: c => <Typography fontWeight={visualSx.typography.fontWeight.strong}>{c.displayName}</Typography> }, { key: 'phone', label: t('customers.list.contactColumn'), render: c => c.phone || t('customers.list.contactUnavailable') }, { key: 'email', label: t('customers.list.emailColumn'), render: c => c.email || '—' }, { key: 'note', label: t('customers.list.notesColumn'), render: c => c.notes || '—' }, { key: 'action', label: 'Thao tác', render: c => <RouteLink to={`/s/${shop.id}/customers/${c.id}`}>{t('customers.list.profileAction')}</RouteLink> }
    ]}/><Pager page={list.data.page}/></>}</QueryState></Panel><EditDialog open={open} title={t('customers.form.createTitle')} onClose={() => setOpen(false)} busy={create.pending} actions={<Button type="submit" form="customer-create-form" variant="contained" disabled={create.pending}>{t('customers.form.createAction')}</Button>}><ErrorNotice error={create.error}/><FormFields component="form" ref={createForm} id="customer-create-form" onSubmit={submit} noValidate >{customerFormFields.map(field => <TextField key={field.name} label={t(field.labelKey)} disabled={create.pending} {...form.register(field.name)} error={!!form.formState.errors[field.name]} helperText={form.formState.errors[field.name]?.message} multiline={field.multiline}/>)}</FormFields></EditDialog></>;
}
export function CustomerPage() {
    const { t, schema } = useCustomerCopy();
    const { customerId = '' } = useParams();
    const { shop, online } = useScope();
    const listHref=useListReturn(`/s/${shop.id}/customers`);
    const identity = `${shop.id}:customer:${customerId}`;
    const [editing, setEditing] = useState<string | null>(null);
    const canEdit = useCanWrite('customers.write');
    const canReadOrders = useCan('orders.read');
    const canReadShipments = useCan('fulfillment.read');
    const customer = useApi('getCustomer', { path: { customerId } });
    const orders = useApi('listOrders', { query: { customerId, limit: 10 } }, canReadOrders);
    const shipments = useApi('listShipments', { query: { limit: 100 } }, canReadShipments && canReadOrders);
    const cases = useApi('listServiceCases', { query: { limit: 10 } });
    const customerCases = cases.data?.data.filter(item => item.customerId === customerId) ?? [];
    const customerOrderIds = new Set((orders.data?.data ?? []).map(order => order.id));
    const customerShipments = (shipments.data?.data ?? []).filter(shipment => customerOrderIds.has(shipment.orderId));
    const update = useCommand('updateCustomer', ['getCustomer', 'listCustomers', 'listOrders']);
    const form = useForm<CustomerFields>({ defaultValues: { displayName: '', phone: '', email: '', notes: '' }, resolver: zodResolver(schema) });
    useWatch({ control: form.control });
    const editor = useVersionedDraft({
        identity,
        source: customer.data ? customerSnapshot(customer.data.data) : undefined,
        draft: form.getValues(),
        apply: (values, baseline) => {
            form.reset(baseline);
            for (const key of Object.keys(values) as (keyof CustomerFields)[]) form.setValue(key, values[key], { shouldDirty: true });
        },
        refresh: () => customer.refetch({ throwOnError: true }),
    });
    const draftForm = useDraftForm(editor.dirty);
    const closeEditor = () => {
        form.reset(editor.baseline?.values);
        editor.closeComparison();
        update.clearError();
        setEditing(null);
    };
    const save = form.handleSubmit(async (values) => {
        if (!canEdit || !online || editing !== identity || !editor.dirty || update.pending || update.unresolved) return;
        const submitted = form.getValues();
        try {
            const prepared = editor.prepare();
            if (!prepared) return;
            const response = await update.execute({
                path: { customerId }, version: prepared.version, body: customerPatch(Object.fromEntries(Object.keys(prepared.patch).map(key => [key, values[key as keyof CustomerFields]])), customer.data?.data.redactedFields || [])
            });
            if (editor.committed(customerSnapshot(response.data), submitted)) setEditing(null);
        }
        catch (error) { editor.failed(error); }
    });
    const record = customer.data?.data;
    const contactFields = [
        { key: 'phone', label: t('customers.detail.phone') },
        { key: 'email', label: t('customers.detail.email') },
        { key: 'notes', label: t('customers.detail.notes') },
    ] as const;
    return <>
        <Button size="small" component={Link} to={listHref} startIcon={<ArrowBackRounded fontSize="small" />}>
            {t('customers.detail.listAction')}
        </Button>
        <PageHeader title={record?.displayName || t('customers.detail.fallbackTitle')}/>
        <QueryState query={customer} pendingProfile="section">
            {record && <>
                <SectionGrid shrinkChildren alignItems="start" columns={{ xs: 'minmax(0, 1fr)', lg: 'minmax(0, 6fr) minmax(0, 5fr)' }}>
                    <PageSections>
                        <Panel title={t('customers.detail.information')} bodyMode="inset" action={canEdit &&
                            <MutationButton permission="customers.write" variant="outlined" onClick={() => setEditing(identity)}>
                                {t('customers.detail.editAction')}
                            </MutationButton>}>
                            <SurfaceContent rhythm="dividedRows">
                                {contactFields.map(({ key, label }) => <DetailLine key={key} label={label}>
                                    {record.redactedFields.includes(key) ? t('customers.detail.hiddenField')
                                        : <Typography component="span" sx={{ whiteSpace: 'pre-wrap' }}>{record[key]?.trim() || t('customers.detail.emptyField')}</Typography>}
                                </DetailLine>)}
                            </SurfaceContent>
                        </Panel>
                        <AddressesPanel key={record.id} customer={record}/>
                    </PageSections>
                    <Panel title={t('customers.detail.recentOrders')} bodyMode="inset">
                        {canReadOrders ? <QueryState query={orders}>
                            {orders.data && <SurfaceContent>
                                {orders.data.data.length ? <SurfaceContent role="list" aria-label={t('customers.detail.recentOrders')}>
                                    {orders.data.data.map(order => <ActionGroup key={order.id} role="listitem" justifyContent="space-between" alignItems="center">
                                        <RouteLink to={`/s/${shop.id}/orders/${encodeURIComponent(order.id)}`}>
                                            <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere', textAlign: 'start' }}>{order.id}</Box>
                                        </RouteLink>
                                        <ActionGroup alignItems="center">
                                            <Typography variant="caption" component="time" dateTime={order.createdAt} color="text.secondary">{dateTime(order.createdAt, shop.timezone)}</Typography>
                                            <Status value={order.orderState}/>
                                        </ActionGroup>
                                    </ActionGroup>)}
                                </SurfaceContent> : <Typography role="status" color="text.secondary">{t('customers.detail.noOrders')}</Typography>}
                                <ActionGroup justifyContent="space-between" alignItems="center">
                                    <Typography variant="caption" color="text.secondary">{t('customers.detail.orderPreviewLimit')}</Typography>
                                    <RouteLink to={`/s/${shop.id}/orders?customerId=${encodeURIComponent(customerId)}`}>{t('customers.detail.openOrders')}</RouteLink>
                                </ActionGroup>
                            </SurfaceContent>}
                        </QueryState> : <Alert severity="info" role="status">{t('customers.detail.orderPermission')}</Alert>}
                    </Panel>
                    <PageSections geometry={{ gridColumn: '1 / -1' }}>
                        <Panel title={t('customers.detail.relatedShipments')} bodyMode="inset">
                            {canReadOrders && canReadShipments
                                ? <QueryState query={shipments}>
                                    {shipments.data && <Stack sx={layoutSx.detail.relatedItemGap}>
                                        {orders.isPending && !orders.data && <Typography role="status">{t('customers.detail.ordersLoading')}</Typography>}
                                        {orders.isError && !orders.data && <Alert severity="info" role="status">{t('customers.detail.ordersUnavailable')}</Alert>}
                                        {orders.data && <>
                                            {customerShipments.map(item => <Box key={item.id} sx={[layoutSx.detail.relatedItemInset, { border: 1, borderColor: 'divider', borderRadius: visualSx.radius.control }]}>
                                                <ActionGroup direction="row" justifyContent="space-between" alignItems="center" ><Typography fontWeight={visualSx.typography.fontWeight.strong}>{item.trackingCode || item.id}</Typography><Status value={item.state}/></ActionGroup>
                                                <DetailLine label="Đơn hàng"><RouteLink to={'/s/' + shop.id + '/orders/' + item.orderId}>{item.orderId}</RouteLink></DetailLine>
                                                <DetailLine label="Phí dự kiến"><Amount wrap value={item.shippingFeeQuote}/></DetailLine>
                                                <DetailLine label="Phí thực tế"><Amount wrap value={item.shippingFeeActual}/></DetailLine>
                                                {item.events.at(-1) && <DetailLine label="Cập nhật gần nhất">{item.events.at(-1)?.type} · {dateTime(item.events.at(-1)!.occurredAt, shop.timezone)}</DetailLine>}
                                            </Box>)}
                                            {customerShipments.length === 0 && <Typography color="text.secondary">{t('customers.detail.noShipments')}</Typography>}
                                            <Typography variant="caption" color="text.secondary">{t('customers.detail.shipmentPreviewLimit')}</Typography>
                                        </>}
                                        <RouteLink to={'/s/' + shop.id + '/shipments'}>{t('customers.detail.openShipments')}</RouteLink>
                                    </Stack>}
                                </QueryState>
                                : <Alert severity="info">{t('customers.detail.shipmentPermission')}</Alert>}
                        </Panel>
                        <Panel title={t('customers.detail.supportCases')} bodyMode="inset">
                            <QueryState query={cases}>
                                {cases.data && <Stack>
                                    {customerCases.map(item => <DetailLine key={item.id} label={item.summary}><Status value={item.state}/></DetailLine>)}
                                    {customerCases.length === 0 && <Typography color="text.secondary">{t('customers.detail.noSupportCases')}</Typography>}
                                    <Typography variant="caption" color="text.secondary" sx={layoutSx.detail.relatedContentGap}>{t('customers.detail.supportCasesLimit')}</Typography>
                                    <RouteLink to={'/s/' + shop.id + '/service-cases'}>{t('customers.detail.openSupportCases')}</RouteLink>
                                </Stack>}
                            </QueryState>
                        </Panel>
                    </PageSections>
                </SectionGrid>
                <EditDialog open={canEdit && editing === identity} title={t('customers.detail.editAction')} width="compact"
                    busy={update.pending} allowEditsWhileBusy onClose={closeEditor}
                    actions={<Button type="submit" form="customer-profile-form" variant="contained"
                        disabled={!canEdit || !online || !editor.dirty || update.pending || update.unresolved}>{t('customers.form.saveAction')}</Button>}>
                    <SurfaceContent>
                        <ErrorNotice error={update.error}/>
                        <DraftConflict editor={editor} labels={{ displayName: 'Tên khách hàng', phone: 'Điện thoại', email: 'Email', notes: 'Ghi chú' }} busy={update.pending}/>
                        {record.redactedFields.length > 0 && <Alert severity="info">{t('customers.detail.redactedNotice')}</Alert>}
                        <FormFields component="form" id="customer-profile-form" ref={draftForm} data-draft-clean={!editor.dirty ? 'true' : undefined} onSubmit={save} noValidate>
                            {customerFormFields.map(field => <TextField key={field.name} size="small" label={t(field.labelKey)} {...form.register(field.name)}
                                error={!!form.formState.errors[field.name]} helperText={form.formState.errors[field.name]?.message}
                                disabled={!canEdit || record.redactedFields.includes(field.name)} multiline={field.multiline} minRows={field.multiline ? 2 : undefined}/>)}
                        </FormFields>
                    </SurfaceContent>
                </EditDialog>
            </>}
        </QueryState>
    </>;
}
function ServiceCaseFieldLabel({ label, meta }: { label: string; meta: string }) {
    return <Box component="span" sx={[layoutSx.form.labelMetaGap, { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap' }]}>
        <span>{label}</span>
        <span aria-hidden="true">{meta}</span>
    </Box>;
}

export function ServiceCasesPage() {
    const { shop } = useScope();
    const list = useApi('listServiceCases', { query: useListQuery('listServiceCases') });
    const customers = usePagedApi('listCustomers', { query: { limit: 20 } });
    const canReadOrders = useCan('orders.read');
    const create = useCommand('createServiceCase', ['listServiceCases']);
    const change = useCommand('setServiceCaseStatus', ['listServiceCases', 'getServiceCase']);
    const [detailId, setDetailId] = useState('');
    const detail = useApi('getServiceCase', { path: { resourceId: detailId } }, Boolean(detailId));
    const [open, setOpen] = useState(false), [customerId, setCustomerId] = useState(''), [orderId, setOrderId] = useState(''), [kind, setKind] = useState<'question' | 'complaint' | 'return_request' | 'delivery_issue'>('question'), [summary, setSummary] = useState('');
    const [selected, setSelected] = useState<ServiceCase | null>(null), [state, setState] = useState<'assigned' | 'resolved' | 'closed'>('assigned'), [reason, setReason] = useState('');
    const relatedOrders = usePagedApi('listOrders', { query: { customerId, limit: 50 } }, Boolean(customerId) && canReadOrders);
    const selectedOrderIsValid = !orderId || relatedOrders.data?.data.some(order => order.id === orderId);
    const loadedCustomers = !customers.hasMore && customers.loadedCount ? `${customers.loadedCount} khách đã tải` : '';
    const startProcessing = (item: ServiceCase) => { setSelected(item); setState(item.state === 'open' ? 'assigned' : item.state); setReason(''); };
    const closeCreate = () => {
        setOpen(false);
        setCustomerId('');
        setOrderId('');
        setKind('question');
        setSummary('');
    };

    return <>
        <PageHeader title="Chăm sóc sau bán" subtitle="Nhận câu hỏi, khiếu nại và yêu cầu đổi trả; không tự hứa hoàn tiền." actions={<MutationButton permission="customers.write" variant="contained" onClick={() => setOpen(true)}>Tạo yêu cầu</MutationButton>} />
        <Panel>
            <Toolbar operation="listServiceCases" />
            <QueryState query={list} pendingProfile="section">
                {list.data && <>
                    <DataTable mobile={{ layout: 'cards', titleKey: 'summary', summaryKeys: ['customer', 'order', 'state'], actionKey: 'action' }} label="Yêu cầu chăm sóc sau bán" rows={list.data.data} rowKey={item => item.id} columns={[
                        { key: 'summary', label: 'Yêu cầu', render: item => <Stack><Typography fontWeight={visualSx.typography.fontWeight.strong}>{item.summary}</Typography><Typography variant="caption">{item.id}</Typography></Stack> },
                        { key: 'customer', label: 'Khách', render: item => <RouteLink to={`/s/${shop.id}/customers/${item.customerId}`}>{customers.data?.data.find(customer => customer.id === item.customerId)?.displayName || item.customerId}</RouteLink> },
                        { key: 'order', label: 'Đơn liên quan', render: item => item.orderId ? <RouteLink to={`/s/${shop.id}/orders/${item.orderId}`}>{item.orderId}</RouteLink> : 'Chưa liên kết' },
                        { key: 'type', label: 'Loại', render: item => <Status value={item.kind} /> },
                        { key: 'state', label: 'Trạng thái', render: item => <Status value={item.state} /> },
                        { key: 'action', label: 'Thao tác', render: item => <ActionGroup direction="row"><Button onClick={() => setDetailId(item.id)}>Chi tiết yêu cầu</Button><MutationButton permission="customers.write" onClick={() => startProcessing(item)}>Xử lý</MutationButton></ActionGroup> },
                    ]} />
                    <Pager page={list.data.page} />
                </>}
            </QueryState>
        </Panel>
        <EditDialog width="form" open={open} title="Yêu cầu mới" onClose={closeCreate} busy={create.pending} actions={<Button size="small" variant="contained" sx={layoutSx.actions.compactFace} disabled={!customerId || codePointLength(summary.trim()) < 5 || !selectedOrderIsValid || create.pending} onClick={async () => {
            try {
                await create.execute({ body: { customerId, orderId: orderId || null, kind, summary: summary.trim() } });
                closeCreate();
            }
            catch { /* visible */ }
        }}>Tạo yêu cầu</Button>}>
            <ErrorNotice error={create.error || customers.error || relatedOrders.error} />
            <FormFields density="compact">
                <PopupSelect id="service-customer" lookup={customers} emptyText="Chưa có khách hàng để chọn." label={<ServiceCaseFieldLabel label="Khách hàng" meta={loadedCustomers} />}
                    SelectProps={{ displayEmpty: true, SelectDisplayProps: { 'aria-labelledby': 'service-customer-label', 'aria-description': loadedCustomers || undefined } }}
                    value={customerId} onChange={event => { setCustomerId(event.target.value); setOrderId(''); }}>
                    <MenuItem value="" disabled>Chọn khách hàng</MenuItem>
                    {customers.data?.data.map(customer => <MenuItem key={customer.id} value={customer.id}>{customer.displayName}</MenuItem>)}
                </PopupSelect>
                {customers.hasMore && <LookupLoadMore label="khách hàng" loadedCount={customers.loadedCount} hasMore={customers.hasMore} busy={customers.isLoadingMore} onLoadMore={customers.loadMore} />}
                <FieldGroup direction="row" alignItems="flex-start" flexWrap="wrap">
                    <FormFields density="compact" geometry={{ minWidth: 0, flex: '1.4 1 18.5rem' }}>
                        <PopupSelect id="service-order" label="Đơn hàng liên quan (không bắt buộc)"
                            lookup={customerId && canReadOrders ? relatedOrders : undefined}
                            emptyText={!canReadOrders ? 'Vai trò này không có quyền xem đơn; có thể tạo yêu cầu không gắn đơn.' : !customerId ? 'Chọn khách hàng để xem đơn của họ.' : 'Chưa có đơn phù hợp trong danh sách đã tải; có thể tạo yêu cầu không gắn đơn.'}
                            SelectProps={{ displayEmpty: true, SelectDisplayProps: { 'aria-labelledby': 'service-order-label' } }}
                            value={orderId} onChange={event => setOrderId(event.target.value)} helperText="Chỉ hiển thị đơn thuộc khách hàng đã chọn.">
                            <MenuItem value="">Không liên kết đơn</MenuItem>
                            {relatedOrders.data?.data.map(order => <MenuItem key={order.id} value={order.id}>{order.id} · {businessLabel(order.orderState)}</MenuItem>)}
                        </PopupSelect>
                        {customerId && canReadOrders && <LookupLoadMore label="đơn hàng của khách" loadedCount={relatedOrders.loadedCount} hasMore={relatedOrders.hasMore} busy={relatedOrders.isLoadingMore} onLoadMore={relatedOrders.loadMore} />}
                    </FormFields>
                    <Box sx={{ minWidth: 0, flex: '1 1 13rem' }}>
                        <TextField select fullWidth size="small" label="Loại yêu cầu" value={kind} onChange={event => setKind(event.target.value as typeof kind)}>{['question', 'complaint', 'return_request', 'delivery_issue'].map((value, index) => <MenuItem key={value} value={value}>{['Câu hỏi', 'Khiếu nại', 'Yêu cầu trả hàng', 'Vấn đề giao hàng'][index]}</MenuItem>)}</TextField>
                    </Box>
                </FieldGroup>
                <TextField size="small" label={<ServiceCaseFieldLabel label="Nội dung" meta={`${codePointLength(summary)}/1000`} />}
                    multiline minRows={2} maxRows={5} value={summary} onChange={event => setSummary(limitCodePoints(event.target.value, 1000))}
                    slotProps={{ input: { sx: layoutSx.form.shortTextarea }, htmlInput: { 'aria-description': `${codePointLength(summary)} trên 1000 ký tự` } }} />
                <Alert severity="info" sx={layoutSx.notice.compactInset}><Typography variant="caption" component="p">Chỉ liên kết với đơn đã tải của khách đang chọn. Tạo yêu cầu chưa xác nhận đổi trả hoặc hoàn tiền.</Typography></Alert>
            </FormFields>
        </EditDialog>
        <EditDialog width="form" open={!!detailId} title="Chi tiết yêu cầu sau bán" cancelLabel="Đóng" onClose={() => setDetailId('')}
            actions={detail.data?.data.id === detailId && <Box sx={{ display: { xs: 'block', md: 'none' } }}><MutationButton permission="customers.write" variant="contained" appearance="compactFace" onClick={() => { setDetailId(''); startProcessing(detail.data!.data); }}>Xử lý</MutationButton></Box>}>
            <QueryState query={detail}>{detail.data && <SurfaceContent>
                <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{detail.data.data.summary}</Typography>
                <SurfaceContent rhythm="dividedRows">
                    <DetailLine label="Mã yêu cầu">{detail.data.data.id}</DetailLine>
                    <DetailLine label="Khách hàng"><RouteLink to={'/s/' + shop.id + '/customers/' + detail.data.data.customerId}>{customers.data?.data.find(customer => customer.id === detail.data!.data.customerId)?.displayName || detail.data.data.customerId}</RouteLink></DetailLine>
                    <DetailLine label="Mã khách hàng">{detail.data.data.customerId}</DetailLine>
                    <DetailLine label="Loại"><Status value={detail.data.data.kind}/></DetailLine><DetailLine label="Trạng thái"><Status value={detail.data.data.state}/></DetailLine>
                    <DetailLine label="Cập nhật">{dateTime(detail.data.data.updatedAt, shop.timezone)}</DetailLine>
                    {detail.data.data.orderId && <DetailLine label="Đơn liên quan">{canReadOrders ? <RouteLink to={'/s/' + shop.id + '/orders/' + detail.data.data.orderId}>{detail.data.data.orderId}</RouteLink> : detail.data.data.orderId}</DetailLine>}
                    <DetailLine label="Mã công việc">{detail.data.data.workItemId || 'Chưa có'}</DetailLine>
                </SurfaceContent>
            </SurfaceContent>}</QueryState>
        </EditDialog>
        <EditDialog width="form" open={!!selected} title="Cập nhật yêu cầu" onClose={() => setSelected(null)} busy={change.pending} actions={<Button size="small" variant="contained" sx={layoutSx.actions.compactFace} disabled={!reason.trim() || change.pending} onClick={async () => {
            if (!selected) return;
            try {
                await change.execute({ path: { resourceId: selected.id }, body: { expectedVersion: selected.version, state, reason } });
                setSelected(null);
            }
            catch { /* visible */ }
        }}>Cập nhật</Button>}>
            <ErrorNotice error={change.error} />
            <FormFields density="compact">
                <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected?.summary}</Typography>
                {selected?.orderId && <RouteLink to={`/s/${shop.id}/orders/${selected.orderId}`}>Mở đơn {selected.orderId}</RouteLink>}
                <TextField select size="small" label="Trạng thái mới" value={state} onChange={event => setState(event.target.value as typeof state)}><MenuItem value="assigned">Đã phân công</MenuItem><MenuItem value="resolved">Đã giải quyết</MenuItem><MenuItem value="closed">Đóng yêu cầu</MenuItem></TextField>
                <TextField size="small" label={<ServiceCaseFieldLabel label="Kết quả / lý do" meta={`${codePointLength(reason)}/1000`} />}
                    multiline minRows={2} maxRows={5} value={reason} onChange={event => setReason(limitCodePoints(event.target.value, 1000))}
                    slotProps={{ input: { sx: layoutSx.form.shortTextarea }, htmlInput: { 'aria-description': `${codePointLength(reason)} trên 1000 ký tự` } }} />
                <Alert severity="info" sx={layoutSx.notice.compactInset}><Typography variant="caption" component="p">Cập nhật yêu cầu không hoàn tiền. Nếu cần đổi trả, xử lý trong đơn hàng theo quyền được cấp.</Typography></Alert>
            </FormFields>
        </EditDialog>
    </>;
}
function customerSnapshot(customer: Customer) {
    return { version: customer.version, values: { displayName: customer.displayName, phone: customer.phone || '', email: customer.email || '', notes: customer.notes || '' }, hidden: customer.redactedFields.filter((key): key is keyof CustomerFields => ['displayName', 'phone', 'email', 'notes'].includes(key)) };
}
function customerPatch(values: Partial<CustomerFields>, redacted: readonly string[]): CustomerWritePatch { const patch: CustomerWritePatch = {}; if (values.displayName !== undefined && !redacted.includes('displayName'))
    patch.displayName = values.displayName; if (values.phone !== undefined && !redacted.includes('phone'))
    patch.phone = values.phone || null; if (values.email !== undefined && !redacted.includes('email'))
    patch.email = values.email || null; if (values.notes !== undefined && !redacted.includes('notes'))
    patch.notes = values.notes; return patch; }
