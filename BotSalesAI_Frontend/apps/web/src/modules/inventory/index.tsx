import { ActionGroup, FormFields, SurfaceContent } from '../../shared/ui/composition';
import { CompactFilterSelect } from '@/shared/ui/compact-filter-select';
export { WarehousesPage } from './warehouses';
import { useEffect, useState } from 'react';
import { visualSx } from '@/shared/ui/visual';
import { useSearchParams } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import type { StockMovement, StockSnapshot } from '@botsales/contracts';
export { StocktakesPage } from './stocktakes';
export { StockTransfersPage } from './stock-transfers';
import { useApi, useCommand, usePagedApi } from '@/shared/api/hooks';
import { withoutDeniedData } from '@/shared/api/errors';
import { useCan, useScope } from '@/shared/model/scope';
import { useListQuery } from '@/shared/model/filters';
import { limitCodePoints, codePointLength, dateTime, productSkuLabel } from '@/shared/model/format';
import { PageHeader, Panel, DataTable, QueryState, Toolbar, Pager, Status, Amount, MutationButton, EditDialog, ErrorNotice, RouteLink, LookupLoadMore, CopyableCode, DetailLine } from '@/shared/ui/components';
import { layoutSx } from '@/shared/ui/layout';
import { WarehouseReference } from './warehouse-forms';

const adjustmentSchema = z.object({
    quantityDelta: z.string().trim().min(1, 'Nhập số lượng cần điều chỉnh').regex(/^-?\d+$/, 'Số lượng phải là số nguyên'),
    reason: z.string().trim().refine(value => codePointLength(value) >= 5, 'Lý do cần ít nhất 5 ký tự').refine(value => codePointLength(value) <= 1000, 'Lý do không được quá 1.000 ký tự'),
    unitCost: z.string().trim().max(60, 'Giá vốn không được quá 60 ký tự').refine(value => !value || /^(0|[1-9]\d*)(\.\d{1,18})?$/.test(value), 'Giá vốn phải là số thập phân không âm, tối đa 18 chữ số lẻ'),
}).superRefine(({ quantityDelta }, context) => {
    const amount = Number(quantityDelta);
    if (!Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 2_147_483_647)
        context.addIssue({ code: 'custom', path: ['quantityDelta'], message: 'Số điều chỉnh phải khác 0 và nằm trong giới hạn hợp đồng.' });
});
type AdjustmentFields = z.infer<typeof adjustmentSchema>;
const emptyAdjustment: AdjustmentFields = { quantityDelta: '', reason: '', unitCost: '' };
const adjustmentBaseline = { scope: null, sequence: 0 };

function InventoryMovementFilters() {
    const [params, setParams] = useSearchParams();
    const warehouses = usePagedApi('listWarehouses', { query: { limit: 20 } });
    const [warehouseId, setWarehouseId] = useState(params.get('warehouseId') || '');
    const [variantId, setVariantId] = useState(params.get('variantId') || '');

    useEffect(() => {
        setWarehouseId(params.get('warehouseId') || '');
        setVariantId(params.get('variantId') || '');
    }, [params]);

    const apply = () => {
        const next = new URLSearchParams(params);
        const filters: Array<[string, string]> = [['warehouseId', warehouseId], ['variantId', variantId]];
        for (const [key, value] of filters) {
            const normalized = value.trim();
            if (normalized) next.set(key, normalized);
            else next.delete(key);
        }
        next.delete('cursor');
        setParams(next);
    };

    const clear = () => {
        setWarehouseId('');
        setVariantId('');
        const next = new URLSearchParams(params);
        next.delete('warehouseId');
        next.delete('variantId');
        next.delete('cursor');
        setParams(next);
    };

    return <FormFields direction={{ xs: 'column', sm: 'row' }}  alignItems={{ sm: 'center' }} flexWrap="wrap">
        <FormFields direction={{ xs: 'column', sm: 'row' }} >
            <CompactFilterSelect label="Kho" value={warehouseId} fullWidth onChange={setWarehouseId}
                options={warehouses.data?.data.map(w => ({ value: w.id, label: `${w.code} · ${w.name}` })) ?? []}
                unavailableLabel={`Đang giữ bộ lọc ${warehouseId}`} />
            <LookupLoadMore label="kho" loadedCount={warehouses.loadedCount} hasMore={warehouses.hasMore} busy={warehouses.isLoadingMore} onLoadMore={warehouses.loadMore}/>
            <ErrorNotice error={warehouses.error}/>
            <TextField size="small" label="Mã biến thể" value={variantId} onChange={event => setVariantId(limitCodePoints(event.target.value, 120))} sx={{ minWidth: { sm: 160 } }}/>
        </FormFields>
        <ActionGroup direction="row" >
            <Button type="button" size="small" variant="outlined" onClick={apply}>Áp dụng bộ lọc</Button>
            <Button type="button" size="small" onClick={clear}>Xóa bộ lọc</Button>
        </ActionGroup>
    </FormFields>;
}

export function InventoryPage() {
    const { shop } = useScope();
    const canFinance = useCan('finance.read');
    const canCatalog = useCan('catalog.read');
    const list = useApi('listStockSnapshots', { query: useListQuery('listStockSnapshots') });
    const warehouses = usePagedApi('listWarehouses', { query: { limit: 20 } });
    const adjust = useCommand('createInventoryAdjustment', ['listStockSnapshots', 'listStockMovements', 'getDashboard']);
    const [details, setDetails] = useState<StockSnapshot | null>(null);
    const [item, setItem] = useState<StockSnapshot | null>(null);
    const [completedCommandId, setCompletedCommandId] = useState('');
    const { control, register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<AdjustmentFields>({
        defaultValues: emptyAdjustment,
        resolver: zodResolver(adjustmentSchema),
    });

    const edit = (snapshot: StockSnapshot) => {
        setItem(snapshot);
        setCompletedCommandId('');
        reset({ quantityDelta: '', reason: '', unitCost: canFinance ? snapshot.unitCost?.amount || '' : '' });
        adjust.clearError();
    };
    const close = () => {
        setDetails(null);
        setItem(null);
        reset(emptyAdjustment);
    };
    const submitAdjustment = async (fields: AdjustmentFields) => {
        if (!item) return;
        try {
            const result = await adjust.execute({ version: item.version, body: {
                variantId: item.variantId,
                warehouseId: item.warehouseId,
                quantityDelta: Number(fields.quantityDelta),
                reason: fields.reason.trim(),
                expectedVersion: item.version,
                unitCost: canFinance && fields.unitCost ? { amount: fields.unitCost, currency: shop.currency } : null,
            } });
            setCompletedCommandId(result.data.id);
            close();
        }
        catch { /* Keep the entered values; unknown outcomes stay locked by useCommand recovery. */ }
    };
    const submitting = adjust.pending || isSubmitting;
    const warehouseName = (warehouseId: string) => warehouses.data?.data.find(warehouse => warehouse.id === warehouseId)?.name ?? ('Mã kho: ' + warehouseId);

    return <>
        <PageHeader title="Tồn kho" subtitle="Tồn thực tế, đã giữ cho đơn và số còn có thể bán." actions={<ActionGroup flexWrap="wrap">
            <RouteLink to={`/s/${shop.id}/inventory/movements`}>Lịch sử biến động</RouteLink>
            <RouteLink to={`/s/${shop.id}/inventory/stocktakes`}>Kiểm kê kho</RouteLink>
            <RouteLink to={`/s/${shop.id}/inventory/transfers`}>Chuyển kho</RouteLink>
            {canFinance && <RouteLink to={`/s/${shop.id}/finance/ledger`}>Sổ cái</RouteLink>}
        </ActionGroup>}/>
        {completedCommandId && <Alert severity="success" role="status" sx={layoutSx.notice.afterGap}>Điều chỉnh đã được xác nhận. Mã lệnh: {completedCommandId}. Tồn kho và lịch sử đã được tải lại.</Alert>}
        <Panel><Toolbar operation="listStockSnapshots" placeholder="Tìm SKU hoặc mã biến thể…" filterGroup={{
            label: 'Bộ lọc tồn kho', presentation: 'dialog',
            filters: [{ name: 'warehouseId', label: 'Kho', pinned: true, options: (warehouses.data?.data ?? []).map(warehouse => ({
                value: warehouse.id, label: `${warehouse.code} · ${warehouse.name}`,
            })) }],
            lookupState: <>
                <LookupLoadMore label="kho" loadedCount={warehouses.loadedCount} hasMore={warehouses.hasMore} busy={warehouses.isLoadingMore} onLoadMore={warehouses.loadMore} />
                <ErrorNotice error={warehouses.error} />
            </>,
        }}/><QueryState query={list} pendingProfile="section">{list.data && <>
            <DataTable density="compact" mobile={{ layout: 'comparison', appearance: 'grid', pinnedKey: 'sku' }} label="Tồn kho theo vị trí" rows={list.data.data} rowKey={row => row.id} columns={[
                { key: 'sku', label: 'SKU', width: 110, render: row => <Button size="small" aria-haspopup="dialog" aria-label={`Xem chi tiết SKU ${row.sku}`}
                    sx={{ maxWidth: '100%' }} onClick={() => setDetails(row)}>
                    <Typography component="span" variant="inherit" fontWeight={visualSx.typography.fontWeight.strong} noWrap>{row.sku}</Typography>
                </Button> },
                { key: 'onHand', label: 'Thực tế', width: 70, align: 'right', render: row => row.onHand },
                { key: 'reserved', label: 'Đã giữ', width: 70, align: 'right', render: row => row.reserved },
                { key: 'available', label: 'Khả dụng', width: 78, align: 'right', render: row => <Typography fontWeight={visualSx.typography.fontWeight.display} color={row.available <= row.lowStockThreshold ? 'warning.main' : 'text.primary'}>{row.available}</Typography> },
                { key: 'warehouse', label: 'Kho', width: 104, render: row => warehouseName(row.warehouseId) },
                { key: 'asOf', label: 'Cập nhật', width: 112, render: row => dateTime(row.asOf, shop.timezone) },
            ]}/>
            <Pager page={list.data.page}/>
        </>}</QueryState></Panel>
        <Alert severity="info" sx={layoutSx.page.sectionBefore}>Số tồn khả dụng tại thời điểm cập nhật chưa gồm hàng đang về và hàng cách ly. Kho mặc định: {shop.defaultWarehouseId}.</Alert>
        <EditDialog open={!!details} width="form" title={item ? `Điều chỉnh ${item.sku}` : 'Chi tiết tồn kho'}
            description={item ? 'Nhập phần tăng hoặc giảm của vị trí này. Số tồn chỉ đổi sau khi lệnh được xác nhận.' : undefined}
            onClose={close} dirtyGuard={!!item} draftCommit={item ? adjustmentBaseline : undefined} busy={submitting} actions={item ?
                <MutationButton permission="inventory.adjust" variant="contained" busy={submitting} type="button" onClick={() => void handleSubmit(submitAdjustment)()}>Xác nhận điều chỉnh</MutationButton>
                : details && <>
                    {canCatalog && <RouteLink to={`/s/${shop.id}/products?q=${encodeURIComponent(details.sku)}`}>Mở sản phẩm</RouteLink>}
                    <MutationButton permission="inventory.adjust" onClick={() => edit(details)}>Điều chỉnh</MutationButton>
                </>}>
            {item ? <>
                <ErrorNotice error={adjust.error} fieldLabels={{ unitCost: 'Giá vốn đơn vị' }}/>
                <FormFields component="form" id="inventory-adjustment-form" noValidate onSubmit={event => { event.preventDefault(); void handleSubmit(submitAdjustment)(event); }}>
                    <Alert severity="warning">Số tồn được kiểm tra lại khi xác nhận và phải đủ cho lượng hàng đã giữ.</Alert>
                    <TextField autoFocus label="Thay đổi số lượng" inputProps={{ inputMode: 'numeric' }} {...register('quantityDelta')} error={!!errors.quantityDelta} helperText={errors.quantityDelta?.message}/>
                    <TextField label="Lý do điều chỉnh" multiline minRows={2} {...register('reason')} error={!!errors.reason} helperText={errors.reason?.message}/>
                    {canFinance && <Controller name="unitCost" control={control} render={({ field }) => <TextField {...field} label={`Giá vốn đơn vị (${shop.currency})`} inputProps={{ inputMode: 'decimal' }} error={!!errors.unitCost} helperText={errors.unitCost?.message || 'Bắt buộc khi tăng tồn từ vị trí trống. Có thể để trống nếu vị trí còn hàng hoặc khi giảm tồn.'}/>}/>}
                </FormFields>
            </> : details && <SurfaceContent>
                <DetailLine label="SKU"><CopyableCode label="SKU" value={details.sku}/></DetailLine>
                <DetailLine label="Kho"><WarehouseReference warehouseId={details.warehouseId}/></DetailLine>
                <DetailLine label="Cập nhật">{dateTime(details.asOf, shop.timezone)}</DetailLine>
                <DetailLine label="Ngưỡng cảnh báo">{details.lowStockThreshold}</DetailLine>
                {canFinance && <DetailLine label="Giá vốn/đơn vị"><Amount wrap value={details.unitCost}/></DetailLine>}
                <DetailLine label="Tình trạng"><Status domain="stock" value={details.available <= 0 ? 'out_of_stock' : details.available <= details.lowStockThreshold ? 'low_stock' : 'in_stock'}/></DetailLine>
            </SurfaceContent>}
        </EditDialog>
    </>;
}

// Only older responses omit labels. Null and redacted fields must never trigger a lookup.
function movementVariant(row: StockMovement) {
    if (row.redactedFields?.includes('variantName') || row.redactedFields?.includes('variantSku')) return null;
    if (row.variantName === undefined && row.variantSku === undefined) return undefined;
    return row.variantName && row.variantSku ? productSkuLabel(row.variantName, row.variantSku) : null;
}

function movementLabel(row: StockMovement, field: 'warehouseLabel' | 'actorName') {
    return row.redactedFields?.includes(field) ? null : row[field];
}

export function MovementsPage() {
    const { shop, session } = useScope();
    const canReadOrders = useCan('orders.read');
    const canReadCatalog = useCan('catalog.read');
    const canReadConversations = useCan('conversations.read');
    const list = withoutDeniedData(useApi('listStockMovements', { query: useListQuery('listStockMovements') }));
    const rows = list.data?.data ?? [];
    const products = useApi('listProducts', { query: { limit: 100 } }, canReadCatalog && rows.some(row => movementVariant(row) === undefined));
    const warehouses = useApi('listWarehouses', { query: { limit: 100 } }, rows.some(row => movementLabel(row, 'warehouseLabel') === undefined));
    const people = useApi('getInboxMetadata', {}, canReadConversations && rows.some(row =>
        row.actorId !== session.user.id && movementLabel(row, 'actorName') === undefined));
    const variants = new Map((products.isEnabled && !products.isError ? products.data?.data : [])?.flatMap(product => product.variants.map(variant => [variant.id, productSkuLabel(product.name + ' · ' + variant.name, variant.sku)] as const)) || []);
    const warehouseNames = new Map((warehouses.isEnabled && !warehouses.isError ? warehouses.data?.data : [])?.map(warehouse => [warehouse.id, `${warehouse.code} · ${warehouse.name}`] as const) || []);
    const actorNames = new Map((people.isEnabled && !people.isError ? people.data?.data.assignees : [])?.map(person => [person.userId, person.displayName] as const) || []);
    return <>
        <PageHeader title="Lịch sử kho" subtitle="Truy nguyên mỗi thay đổi đến chứng từ và người thực hiện." actions={<RouteLink to={`/s/${shop.id}/inventory`}>Về tồn kho</RouteLink>}/>
        <Panel><Toolbar operation="listStockMovements" placeholder="Tìm SKU, mã biến thể hoặc mã chứng từ…" filters={<InventoryMovementFilters/>}/><QueryState query={list} pendingProfile="section">{list.data && <>
            <DataTable mobile={{ layout: 'cards', titleKey: 'variant', summaryKeys: ['kind', 'quantity', 'date'] }} label="Lịch sử biến động kho" rows={list.data.data} rowKey={row => row.id} columns={[
                { key: 'date', label: 'Thời gian', render: row => dateTime(row.createdAt, shop.timezone) },
                { key: 'kind', label: 'Loại', render: row => <Status domain="stockMovement" value={row.kind}/> },
                { key: 'variant', label: 'Biến thể', render: row => {
                    const label = canReadCatalog ? movementVariant(row) : null;
                    return (label === undefined ? variants.get(row.variantId) : label) || `Mã biến thể: ${row.variantId}`;
                } },
                { key: 'warehouse', label: 'Kho', render: row => {
                    const label = movementLabel(row, 'warehouseLabel');
                    return (label === undefined ? warehouseNames.get(row.warehouseId) : label) || `Mã kho: ${row.warehouseId}`;
                } },
                { key: 'quantity', label: 'Tồn ±', align: 'right', render: row => row.quantityDelta },
                { key: 'reserved', label: 'Giữ ±', align: 'right', render: row => row.reservedDelta },
                { key: 'source', label: 'Nguồn', render: row => movementSource(row, shop.id, canReadOrders) },
                { key: 'actor', label: 'Người thực hiện', render: row => {
                    const label = movementLabel(row, 'actorName');
                    const name = label === undefined
                        ? row.actorId === session.user.id ? session.user.displayName : actorNames.get(row.actorId)
                        : canReadConversations ? label : null;
                    return name && name !== row.actorId ? <Stack><Typography>{name}</Typography><Typography variant="caption" color="text.secondary">Mã nhân sự: {row.actorId}</Typography></Stack> : `Mã nhân sự: ${row.actorId}`;
                } },
                { key: 'reason', label: 'Lý do', render: row => row.reason },
            ]}/>
            <Pager page={list.data.page}/>
        </>}</QueryState></Panel>
    </>;
}

function movementSource(row: StockMovement, shopId: string, canReadOrders: boolean) {
    if (!row.sourceRef) return 'Điều chỉnh thủ công';
    if (row.sourceRef.type === 'order' && canReadOrders)
        return <RouteLink to={`/s/${shopId}/orders/${encodeURIComponent(row.sourceRef.id)}`}>Đơn {row.sourceRef.id}</RouteLink>;
    return `${row.sourceRef.type} · ${row.sourceRef.id}`;
}
