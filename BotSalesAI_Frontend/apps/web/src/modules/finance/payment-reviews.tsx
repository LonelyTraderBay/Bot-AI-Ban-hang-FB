import { useRef, useState } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import type { PaymentReview } from '@botsales/contracts';
import { useApi, useCommand } from '@/shared/api/hooks';
import { authorizedDownloadHref } from '@/shared/model/download';
import { useListQuery } from '@/shared/model/filters';
import { dateTime } from '@/shared/model/format';
import { useCan, useScope } from '@/shared/model/scope';
import { ActionGroup, FormFields, SectionGrid } from '@/shared/ui/composition';
import { CompactFilterSelect } from '@/shared/ui/compact-filter-select';
import { Amount, DataTable, DetailLine, EditDialog, ErrorNotice, MutationButton, PageHeader, Pager, Panel, QueryState, RouteLink, Status, Toolbar } from '@/shared/ui/components';

const reviewLabels: Record<PaymentReview['status'], string> = {
    unpaid: 'Chờ xác minh thu', partial: 'Đã xác minh một phần', cod_pending: 'Chờ đối soát COD',
    refund_due: 'Còn phải hoàn', settled: 'Đã xử lý', needs_check: 'Cần đối chiếu dữ liệu',
};
const reviewKindLabels = { collection: 'Thu tiền', refund: 'Hoàn tiền' };

const emptyReviewText = {
    open: 'Không có khoản cần xử lý theo bộ lọc hiện tại.',
    settled: 'Không có khoản đã xử lý theo bộ lọc hiện tại.',
    all: 'Không có khoản tiền theo bộ lọc hiện tại.',
};

export function PaymentReviewsPage() {
    const { shop, session } = useScope();
    const [params, setParams] = useSearchParams();
    const kind = params.get('kind') === 'refund' ? 'refund' : params.get('kind') === 'collection' ? 'collection' : '';
    const stage = params.get('stage') === 'settled' ? 'settled' : params.get('stage') === 'all' ? 'all' : 'open';
    const updateFilter = (key: 'kind' | 'stage', value: string) => setParams(previous => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete('cursor');
        return next;
    });
    const query = useListQuery('listPaymentReviews');
    const list = useApi('listPaymentReviews', { query: { ...query, kind: kind || undefined, stage: stage === 'all' ? undefined : stage } });
    const [selected, setSelected] = useState<PaymentReview | null>(null);
    return <>
        <PageHeader title="Xác minh thu và hoàn tiền" subtitle="Theo dõi chứng từ, số còn lại và khoản cần đối chiếu theo đơn."
            actions={<RouteLink to={`/s/${shop.id}/finance/reconciliation`}>Đối soát ngân hàng &amp; COD</RouteLink>} />
        <Panel title="Hàng đợi thu và hoàn tiền" subtitle="Số đã xác minh được lấy từ chứng từ hoặc công nợ đã đối chiếu.">
            <Toolbar operation="listPaymentReviews" placeholder="Tìm mã đơn hoặc chứng từ…" inset="afterHeader"
                filters={<SectionGrid role="group" aria-label="Bộ lọc thu và hoàn tiền" rhythm="content" shrinkChildren
                    columns={{ xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(2, minmax(0, 15em))' }}>
                    <CompactFilterSelect label="Loại khoản tiền" value={kind} fullWidth onChange={value => updateFilter('kind', value)}
                        options={[{ value: 'collection', label: 'Thu tiền' }, { value: 'refund', label: 'Hoàn tiền' }]} />
                    <CompactFilterSelect label="Tình trạng xử lý" value={stage} allValue="all" fullWidth onChange={value => updateFilter('stage', value)}
                        options={[{ value: 'open', label: 'Cần xử lý' }, { value: 'settled', label: 'Đã xử lý' }]} />
                </SectionGrid>} />
            <QueryState query={list} pendingProfile="section">{list.data && <>
                <DataTable mobile={{ layout: 'cards', titleKey: 'order', summaryKeys: ['status', 'remaining', 'due'], actionKey: 'action' }} label="Hàng đợi thu và hoàn tiền" rows={list.data.data} rowKey={row => row.id}
                    empty={emptyReviewText[stage]} columns={[
                        { key: 'order', label: 'Đơn hàng', render: row => row.orderId },
                        { key: 'status', label: 'Tình trạng', render: row => <>
                            <Typography variant="body2">{reviewKindLabels[row.kind]}</Typography>
                            <Status value={row.status} labelText={reviewLabels[row.status]} />
                            {!!row.pendingTransferImages?.length && <Typography variant="caption" display="block">{row.pendingTransferImages.length} ảnh chờ đối chiếu</Typography>}
                        </> },
                        { key: 'expected', label: 'Phải thu/hoàn', align: 'right', render: row => <Amount value={row.expected} /> },
                        { key: 'verified', label: 'Đã xác minh', align: 'right', render: row => <Amount value={row.verified} /> },
                        { key: 'remaining', label: 'Còn lại', align: 'right', render: row => <Amount value={row.remaining} /> },
                        { key: 'assignee', label: 'Phụ trách', render: row => row.assigneeUserId === session.user.id ? 'Bạn' : row.assigneeUserId ?? 'Chưa phân công' },
                        { key: 'due', label: 'Hạn xử lý', render: row => row.dueAt ? dateTime(row.dueAt, shop.timezone) : 'Chưa đặt hạn' },
                        { key: 'action', label: 'Thao tác', render: row => <Button size="small" onClick={() => setSelected(row)}>Xem chứng từ</Button> },
                    ]} />
                <Pager page={list.data.page} />
            </>}</QueryState>
        </Panel>
        {selected && <PaymentReviewDetails row={list.data?.data.find(row => row.id === selected.id) ?? selected} close={() => setSelected(null)} />}
    </>;
}

function PaymentReviewDetails({ row, close }: { row: PaymentReview; close: () => void }) {
    const { shop } = useScope();
    const canReadOrders = useCan('orders.read');
    const canReadWork = useCan('operations.read');
    const canReconcile = useCan('finance.reconcile');
    const shopPath = `/s/${shop.id}`;
    return <EditDialog open title={`Chứng từ đơn ${row.orderId} · ${reviewKindLabels[row.kind]}`} onClose={close} dirtyGuard={false} cancelLabel="Đóng" actions={null}>
        <FormFields>
            <DetailLine label="Tình trạng"><Status value={row.status} labelText={reviewLabels[row.status]} /></DetailLine>
            <DetailLine label={row.kind === 'refund' ? 'Phải hoàn' : 'Phải thu'}><Amount wrap value={row.expected} /></DetailLine>
            <DetailLine label="Đã xác minh"><Amount wrap value={row.verified} /></DetailLine>
            <DetailLine label="Còn lại"><Amount wrap value={row.remaining} /></DetailLine>
            <DetailLine label="Phiếu đổi trả">{row.returnIds.join(', ') || 'Chưa có'}</DetailLine>
            <DetailLine label="Phiếu thu/chi">{row.financeEntryIds.join(', ') || 'Chưa có'}</DetailLine>
            <DetailLine label="Bút toán">{row.journalIds.join(', ') || 'Chưa có'}</DetailLine>
            <DetailLine label="Giao dịch ngân hàng">{row.bankTransactionIds.join(', ') || 'Chưa liên kết'}</DetailLine>
            <DetailLine label="Đợt đối soát COD">{row.codSettlementIds.join(', ') || 'Chưa liên kết'}</DetailLine>
            <DetailLine label="Mã bằng chứng">{row.references.join(', ') || 'Chưa ghi nhận mã'}</DetailLine>
            {canReconcile && row.kind === 'collection' && <PendingTransferPhotos key={row.orderId} row={row} />}
            <ActionGroup direction="row">
                {canReadOrders && <RouteLink to={`${shopPath}/orders/${encodeURIComponent(row.orderId)}`}>Mở đơn hàng</RouteLink>}
                {canReadOrders && row.returnIds.length > 0 && <RouteLink to={`${shopPath}/returns?orderId=${encodeURIComponent(row.orderId)}`}>Mở phiếu đổi trả</RouteLink>}
                {row.financeEntryIds.length > 0 && <RouteLink to={`${shopPath}/finance/entries?q=${encodeURIComponent(row.financeEntryIds[0] || '')}`}>Mở sổ thu chi</RouteLink>}
                {row.journalIds.length > 0 && <RouteLink to={`${shopPath}/finance/journals?q=${encodeURIComponent(row.journalIds[0] || '')}`}>Mở bút toán</RouteLink>}
                <RouteLink to={`${shopPath}/finance/reconciliation`}>Mở đối soát</RouteLink>
                {canReadWork && row.workItemId && <RouteLink to={`${shopPath}/operations?q=${encodeURIComponent(row.workItemId)}`}>Mở công việc</RouteLink>}
            </ActionGroup>
        </FormFields>
    </EditDialog>;
}

function PendingTransferPhotos({ row }: { row: PaymentReview }) {
    const { shop } = useScope();
    const picker = useRef<HTMLInputElement>(null);
    const [selected, setSelected] = useState<string>();
    const [problem, setProblem] = useState<string>();
    const upload = useCommand('uploadFile', ['listPaymentReviews']);
    const photos = row.pendingTransferImages ?? [];
    const photoId = photos.find(file => file.fileId === selected)?.fileId;
    const file = useApi('getFile', { path: { fileId: photoId ?? '' } }, Boolean(photoId));
    const source = file.data?.data;
    const origin = window.location.origin;
    const href = source?.status === 'ready' && source.purpose === 'payment_evidence_image' &&
        source.resourceId === row.orderId && source.readUrl ? authorizedDownloadHref(source.readUrl, origin, __MOCK__) : null;

    async function addPhoto(photo: File) {
        setProblem(undefined);
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type) || !photo.size) {
            setProblem('Chọn ảnh JPEG, PNG hoặc WebP.');
            return;
        }
        const form = new FormData();
        form.append('file', photo);
        form.append('purpose', 'payment_evidence_image');
        form.append('resourceId', row.orderId);
        const result = await upload.execute({ form });
        if (result.data.status !== 'ready') setProblem('Ảnh chưa qua kiểm tra.');
        else setSelected(result.data.id);
    }

    return <FormFields beforeGap="surface">
        <Typography variant="subtitle2">Ảnh chuyển khoản chờ đối chiếu</Typography>
        <Typography variant="caption">Che thông tin cá nhân trước khi tải. Chỉ xác nhận thu tiền từ chứng từ đã kiểm.</Typography>
        <ErrorNotice error={upload.error || (photoId ? file.error : null)} />
        {problem && <Alert severity="error">{problem}</Alert>}
        <ActionGroup direction="row" flexWrap="wrap">
            <MutationButton permission="finance.reconcile" variant="outlined" busy={upload.pending} disabled={upload.unresolved}
                onClick={() => picker.current?.click()}>Tải ảnh chuyển khoản</MutationButton>
            {photos.map(photo => <Button key={photo.fileId} size="small" aria-pressed={selected === photo.fileId}
                onClick={() => setSelected(photo.fileId)}>Ảnh lúc {dateTime(photo.createdAt, shop.timezone)}</Button>)}
        </ActionGroup>
        <input ref={picker} hidden type="file" aria-label="Ảnh chuyển khoản" accept="image/jpeg,image/png,image/webp"
            onChange={event => {
                const photo = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (photo) void addPhoto(photo).catch(() => undefined);
            }} />
        {photoId && file.isPending && <Typography variant="caption" role="status">Đang tải ảnh…</Typography>}
        {href && new URL(href).origin === origin && <Box component="img" src={href} alt="Ảnh chuyển khoản chờ đối chiếu"
            sx={{ display: 'block', maxWidth: '100%', width: 240, maxHeight: 180, objectFit: 'contain' }} />}
    </FormFields>;
}
