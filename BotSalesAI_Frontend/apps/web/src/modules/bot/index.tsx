import { ActionGroup, FormFields, SectionGrid, SurfaceContent } from '../../shared/ui/composition';
import { useState } from 'react';
import { Alert, Box, Button, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { AgentRole, BotConfig, BotRevision, BudgetPolicy, Evaluation, PlaygroundResult } from '@botsales/contracts';
import { ApiError } from '../../shared/api/errors';
import { useApi, useCommand, usePagedApi } from '../../shared/api/hooks';
import { useCan, useScope } from '../../shared/model/scope';
import { useListQuery } from '../../shared/model/filters';
import { codePointLength, dateTime } from '@/shared/model/format';
import { layoutSx } from '../../shared/ui/layout';
import { PopupSelect, Amount, ConfirmDialog, DataTable, DetailLine, EditDialog, ErrorNotice, LookupLoadMore, MutationButton, PageHeader, Pager, Panel, QueryState, RouteLink, Status, Toolbar } from '../../shared/ui/components';
export function BotConfigPage() {
    const { shop } = useScope();
    const get = useApi('getBotConfig');
    const connections = usePagedApi('listAIConnections', { query: { limit: 25 } });
    const versions = useApi('listBotRevisions');
    const update = useCommand('updateBotDraft', ['getBotConfig', 'listBotRevisions', 'getBotRevision']);
    const publish = useCommand('publishBotConfig', ['getBotConfig', 'listBotRevisions', 'getBotRevision']);
    const pause = useCommand('pauseBot', ['getBotConfig']);
    const restore = useCommand('restoreBotRevision', ['getBotConfig', 'listBotRevisions', 'getBotRevision']);
    const [revisionId, setRevisionId] = useState('');
    const revision = useApi('getBotRevision', { path: { revisionId } }, Boolean(revisionId));
    const b = get.data?.data;
    const canReadConnections = useCan('integrations.read');
    const selectedConnectionId = b?.connectionId || '';
    const checkToolCapability = Boolean(selectedConnectionId && b && b.maxToolSteps > 0 && canReadConnections);
    const selectedConnection = useApi('getAIConnection', { path: { connectionId: selectedConnectionId } }, checkToolCapability);
    const toolCallingUnsupported = checkToolCapability && selectedConnection.data?.data.capabilities.toolCalling === 'unsupported';
    const publicationBlocked = toolCallingUnsupported || (checkToolCapability && selectedConnection.isPending);
    const unsupportedReason = 'Kết nối đang chọn không hỗ trợ gọi công cụ cho cấu hình này.';
    const [editing, setEdit] = useState<BotConfig | null>(null), [instructions, setInstructions] = useState(''), [connection, setConnection] = useState(''), [budget, setBudget] = useState(''), [steps, setSteps] = useState('4'), [knowledge, setKnowledge] = useState(''), [action, setAction] = useState<'publish' | 'pause' | null>(null), [evalId, setEval] = useState(''), [reason, setReason] = useState(''), [restoreVersion, setRestore] = useState<BotRevision | null>(null);
    const connectionChoices = connections.data?.data ?? [];
    const retainedConnection = connection && !connectionChoices.some(choice => choice.id === connection);
    const canRetryConnections = connections.isError && !(connections.error instanceof ApiError && [403, 404].includes(connections.error.status));
    return <><PageHeader title="Cấu hình Admin" subtitle="Tách cấu hình đang chạy và cấu hình đang soạn. Không bật tự động chỉ vì lưu prompt." actions={<RouteLink to={`/s/${shop.id}/bot/playground`}>Thử bot</RouteLink>}/><QueryState query={get} pendingProfile="section">{b && <Panel title="Cấu hình hiện hành" action={<ActionGroup><Status value={b.status}/></ActionGroup>} bodyMode="inset"><Box><DetailLine label="Bản nháp">{b.draftRevision}</DetailLine><DetailLine label="Bản đang chạy">{b.liveRevision || 'Chưa có'}</DetailLine><DetailLine label="Mã kết nối AI">{b.connectionId || 'Chưa chọn'}</DetailLine><DetailLine label="Giới hạn chi phí mỗi ngày"><Amount wrap value={b.dailyBudget}/></DetailLine><DetailLine label="Giới hạn bước công cụ">{b.maxToolSteps}</DetailLine><DetailLine label="Xuất bản lúc">{dateTime(b.publishedAt, shop.timezone)}</DetailLine><Typography sx={[layoutSx.page.sectionBefore, layoutSx.page.sectionAfter, { whiteSpace: 'pre-wrap' }]}>{b.instructions || 'Chưa có chỉ dẫn.'}</Typography><Alert severity="info">Đơn do AI đề xuất vẫn cần người có quyền kiểm tra và xác nhận. Lưu bản nháp không thay đổi cấu hình đang chạy hoặc tự chốt đơn.</Alert>{connections.data?.data.length === 0 && <Alert severity="info" role="status">Không có kết nối AI trong danh sách hiện tại; mã kết nối cấu hình đang giữ {b.connectionId || 'chưa chọn'} chưa được đối chiếu.</Alert>}{toolCallingUnsupported && <Alert severity="warning" role="status" sx={layoutSx.page.sectionBefore}>{unsupportedReason}</Alert>}<ActionGroup direction="row" beforeGap="form"><MutationButton permission="bot.configure" onClick={() => { setEdit(b); setInstructions(b.instructions); setConnection(b.connectionId || ''); setBudget(b.dailyBudget?.amount || ''); setSteps(String(b.maxToolSteps)); setKnowledge(b.knowledgeRevisionIds.join('\n')); }}>Sửa bản nháp</MutationButton><MutationButton permission="bot.publish" variant="contained" disabled={publicationBlocked} onClick={() => setAction('publish')}>Duyệt & xuất bản</MutationButton><MutationButton permission="bot.publish" color="error" onClick={() => setAction('pause')}>Tạm dừng bot</MutationButton></ActionGroup></Box></Panel>}</QueryState><Panel title="Các phiên bản" beforeGap={"section"}><QueryState query={versions} pendingProfile="section"><DataTable mobile={{ layout: 'cards', titleKey: 'revision', summaryKeys: ['state', 'updated'], actionKey: 'action' }} label="Lịch sử cấu hình AI" rows={versions.data?.data || []} rowKey={r => `${r.id}-${r.revision}`} columns={[
        { key: 'revision', label: 'Phiên bản', render: r => `#${r.revision}` }, { key: 'state', label: 'Trạng thái', render: r => <Status value={r.status}/> }, { key: 'updated', label: 'Cập nhật', render: r => dateTime(r.updatedAt, shop.timezone) },
        {
            key: 'action', label: 'Thao tác', render: r => <ActionGroup direction="row"><Button onClick={() => setRevisionId(r.id)}>Xem phiên bản</Button><MutationButton permission="bot.configure" onClick={() => setRestore(r)}>Khôi phục vào nháp</MutationButton></ActionGroup>
        }
    ]}/></QueryState></Panel>
 <EditDialog open={!!revisionId} title="Chi tiết phiên bản AI" onClose={() => setRevisionId('')} cancelLabel="Đóng" actions={null}>
    <QueryState query={revision}>{revision.data && <SurfaceContent>
        <DetailLine label="Phiên bản">#{revision.data.data.revision}</DetailLine>
        <DetailLine label="Trạng thái"><Status value={revision.data.data.status}/></DetailLine>
        <DetailLine label="Cập nhật">{dateTime(revision.data.data.updatedAt, shop.timezone)}</DetailLine>
        <DetailLine label="Mã kết nối AI">{revision.data.data.connectionId || 'Chưa chọn'}</DetailLine>
        <DetailLine label="Phiên bản kiến thức">{revision.data.data.knowledgeRevisionIds.join(', ') || 'Chưa có'}</DetailLine>
        <DetailLine label="Giới hạn chi phí mỗi ngày"><Amount wrap value={revision.data.data.dailyBudget}/></DetailLine>
        <DetailLine label="Giới hạn bước công cụ">{revision.data.data.maxToolSteps}</DetailLine>
        <DetailLine label="Người xác nhận đơn">{revision.data.data.requireHumanOrderConfirmation ? 'Bắt buộc' : 'Theo chính sách máy chủ'}</DetailLine>
        <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{revision.data.data.instructions || 'Chưa có chỉ dẫn.'}</Typography>
    </SurfaceContent>}</QueryState>
 </EditDialog>
 <EditDialog open={!!editing} title="Cấu hình bản nháp" onClose={() => setEdit(null)} busy={update.pending} actions={<Button variant="contained" disabled={!editing || !instructions || !connection || !budget || update.pending} onClick={async () => { if (!editing)
        return; try {
        await update.execute({ version: editing.version, body: {
                connectionId: connection, instructions, knowledgeRevisionIds: knowledge.split(/\s+/).filter(Boolean), maxToolSteps: Number(steps), dailyBudget: { amount: budget, currency: shop.currency }, requireHumanOrderConfirmation: true
            } });
        setEdit(null);
    }
    catch { /* visible */ } }}>Lưu nháp</Button>}><ErrorNotice error={update.error}/><FormFields >
        <PopupSelect label="Kết nối AI" lookup={connections} emptyText="Chưa có kết nối AI để chọn." value={connection} onChange={e => setConnection(e.target.value)}>
            {retainedConnection && <MenuItem value={connection}>Đang giữ · {selectedConnection.data?.data.id === connection ? selectedConnection.data.data.name : connection}</MenuItem>}
            {connectionChoices.map(c => <MenuItem key={c.id} value={c.id}>{c.name} · {c.status}</MenuItem>)}
        </PopupSelect>
        {connections.hasMore && !connections.isError && <LookupLoadMore label="kết nối AI" loadedCount={connections.loadedCount}
            hasMore busy={connections.isLoadingMore} onLoadMore={connections.loadMore} />}
        {canRetryConnections && <ActionGroup><Button size="small" disabled={connections.isFetching} onClick={() => {
            void (connections.isFetchNextPageError ? connections.loadMore() : connections.refetch());
        }}>Thử lại danh sách kết nối AI</Button></ActionGroup>}
        <TextField label="Chỉ dẫn tư vấn đã duyệt" multiline minRows={8} value={instructions} onChange={e => setInstructions(e.target.value)}/><TextField label="Mã phiên bản kiến thức (mỗi dòng một mã)" multiline minRows={3} value={knowledge} onChange={e => setKnowledge(e.target.value)}/><TextField label={`Ngân sách ngày (${shop.currency})`} value={budget} onChange={e => setBudget(e.target.value)}/><TextField type="number" label="Số bước công cụ tối đa" value={steps} inputProps={{ min: 0, max: 20 }} onChange={e => setSteps(e.target.value)}/></FormFields></EditDialog>
 <EditDialog open={action === 'publish'} title="Xuất bản cấu hình đã đánh giá" description={toolCallingUnsupported ? unsupportedReason : undefined} onClose={() => setAction(null)} busy={publish.pending} actions={<Button variant="contained" disabled={publicationBlocked || !evalId || codePointLength(reason) < 5 || publish.pending} onClick={async () => { try {
        await publish.execute({ body: { expectedVersion: b?.version || 1, draftRevision: b?.draftRevision || 1, evaluationRunId: evalId, reason } });
        setAction(null);
    }
    catch { /* visible */ } }}>Xuất bản</Button>}><ErrorNotice error={publish.error}/><FormFields ><TextField label="Mã lần đánh giá đúng bản nháp" value={evalId} onChange={e => setEval(e.target.value)}/><TextField label="Lý do" value={reason} onChange={e => setReason(e.target.value)}/><RouteLink to={`/s/${shop.id}/bot/evaluations`}>Xem kết quả kiểm thử</RouteLink></FormFields></EditDialog>
 <ConfirmDialog open={action === 'pause'} title="Tạm dừng Admin AI" confirmLabel="Tạm dừng Admin AI" description={`Admin AI ${b?.id || ""} trong ${shop.name}: dừng các tác động chưa gửi. Tin nhắn đã được nhà cung cấp nhận không thể thu hồi bằng nút này.`} requireReason onClose={() => setAction(null)} busy={pause.pending} error={pause.error} onConfirm={reason => pause.execute({ body: { expectedVersion: b?.version || 1, reason } })}/><ConfirmDialog open={!!restoreVersion} title="Khôi phục bản cũ vào nháp" confirmLabel="Khôi phục vào nháp" description={`Cấu hình ${b?.id || ""}, phiên bản ${restoreVersion?.revision || ""}: khôi phục vào bản nháp. Bản đang chạy được giữ; phải kiểm thử và duyệt lại trước xuất bản.`} requireReason onClose={() => setRestore(null)} busy={restore.pending} error={restore.error} onConfirm={reason => restore.execute({ path: { revisionId: String(restoreVersion?.revision || 1) }, body: { expectedVersion: b?.version || 1, reason } })}/></>;
}
export function PlaygroundPage() {
    const config = useApi('getBotConfig');
    const run = useCommand('runPlayground', []);
    const [text, setText] = useState(''), [customer, setCustomer] = useState(''), [result, setResult] = useState<PlaygroundResult | null>(null);
    return <><PageHeader title="Thử bot" subtitle="Thử cấu hình hiện tại mà không gửi tin cho khách hàng."/><SectionGrid alignItems="start" columns={{ xs: '1fr', lg: '1fr 1fr' }}><Panel title="Câu hỏi thử" bodyMode="inset"><Box component="form" onSubmit={async (e) => { e.preventDefault(); try {
        const r = await run.execute({ body: { configRevision: config.data?.data.draftRevision || 1, text, customerContextId: customer || null } });
        setResult(r.data);
    }
    catch { /* visible */ } }}><ErrorNotice error={run.error}/><QueryState query={config}>{config.data?.data && <Alert severity="info">Phòng thử dùng bản nháp #{config.data.data.draftRevision} · {config.data.data.status === 'active' ? `đang chạy bản #${config.data.data.liveRevision || 'chưa có'}` : 'cấu hình bot đang tạm dừng'}. Nội dung thử không gửi ra ngoài.</Alert>}</QueryState><FormFields density="compact" beforeGap="surface"><TextField label="Nội dung khách hỏi" multiline minRows={4} value={text} onChange={e => setText(e.target.value)}/><TextField label="Mã khách để thử ngữ cảnh (tùy chọn)" value={customer} onChange={e => setCustomer(e.target.value)}/><MutationButton permission="bot.configure" type="submit" variant="contained" busy={run.pending} disabled={!text.trim() || !config.data}>Chạy thử</MutationButton></FormFields></Box></Panel><Panel title="Kết quả có nguồn" bodyMode="inset"><Box>{result ? <><Typography sx={{ whiteSpace: 'pre-wrap' }}>{result.text}</Typography><DetailLine label="Phiên bản cấu hình">{result.configRevision}</DetailLine><DetailLine label="Độ trễ">{result.latencyMs} ms</DetailLine><DetailLine label="Chi phí ước tính"><Amount wrap value={result.estimatedCost}/></DetailLine><DetailLine label="Token vào / ra">{result.inputTokens ?? 'Chưa rõ'} / {result.outputTokens ?? 'Chưa rõ'}</DetailLine><DetailLine label="Gửi ra ngoài">Không</DetailLine><Typography variant="subtitle2" sx={layoutSx.surface.sectionBefore}>Nguồn</Typography>{result.sources.length > 0 && <Stack direction="row" sx={[layoutSx.code.inlineGap, { flexWrap: 'wrap' }]}>{result.sources.map(s => <Chip key={s.type + s.id} label={`${s.type} / ${s.id}`} />)}</Stack>}{result.warnings.map(w => <Alert key={w} severity="warning" sx={layoutSx.surface.sectionBefore}>{w}</Alert>)}</> : <Typography color="text.secondary">Chạy câu hỏi để xem câu trả lời, nguồn và cảnh báo. Không có điểm chất lượng tự tạo.</Typography>}</Box></Panel></SectionGrid></>;
}
export function EvaluationsPage() {
    const { shop } = useScope();
    const list = useApi('listEvaluations', { query: useListQuery('listEvaluations') });
    const bot = useApi('getBotConfig');
    const create = useCommand('createEvaluation', ['listEvaluations']);
    const [open, setOpen] = useState(false), [dataset, setDataset] = useState(''), [knowledge, setKnowledge] = useState(''), [selected, setSelected] = useState<Evaluation | null>(null);
    const detail = useApi('getEvaluation', { path: { evaluationId: selected?.id || '' } }, Boolean(selected));
    return <><PageHeader title="Chất lượng AI" subtitle="Kết quả gắn cấu hình, dữ liệu kiểm thử và phiên bản kiến thức." actions={<MutationButton permission="bot.configure" variant="contained" onClick={() => setOpen(true)}>Chạy đánh giá</MutationButton>}/>{__MOCK__ && <Alert severity="warning" sx={layoutSx.notice.afterGap}>Chế độ mô phỏng chỉ kiểm quy trình, không đánh giá chất lượng mô hình AI thật.</Alert>}<Panel><Toolbar operation="listEvaluations" /><QueryState query={list} pendingProfile="section"><DataTable mobile={{ layout: 'cards', titleKey: 'id', summaryKeys: ['config', 'dataset', 'state'] }} label="Lịch sử đánh giá AI" rows={list.data?.data || []} rowKey={r => r.id} empty="Chưa có lần đánh giá nào. Có thể chạy đánh giá cấu hình nháp từ nút phía trên." columns={[
        { key: 'id', label: 'Lần đánh giá', render: r => <Button onClick={() => setSelected(r)}>{r.id}</Button> }, { key: 'config', label: 'Bản cấu hình', render: r => r.configRevision }, { key: 'dataset', label: 'Bộ kiểm thử', render: r => r.datasetVersion }, { key: 'count', label: 'Đạt / đã chạy', render: r => `${r.passedCases} / ${r.totalCases}` }, { key: 'critical', label: 'Lỗi trọng yếu', render: r => r.criticalFailures }, { key: 'state', label: 'Trạng thái', render: r => <Status value={r.status}/> }
    ]}/></QueryState><Pager page={list.data?.page}/></Panel>
 <EditDialog open={open} title="Đánh giá cấu hình nháp" onClose={() => setOpen(false)} busy={create.pending} actions={<Button variant="contained" disabled={!dataset || !bot.data || create.pending} onClick={async () => { try {
        const r = await create.execute({ body: { configRevision: bot.data?.data.draftRevision || 1, datasetVersion: dataset, knowledgeRevisionId: knowledge || null } });
        setSelected(r.data);
        setOpen(false);
    }
    catch { /* visible */ } }}>Bắt đầu</Button>}><ErrorNotice error={create.error}/><FormFields ><TextField label="Phiên bản bộ kiểm thử đã đăng ký" value={dataset} onChange={e => setDataset(e.target.value)}/><TextField label="Mã bản kiến thức (tùy chọn)" value={knowledge} onChange={e => setKnowledge(e.target.value)}/><Alert severity="info">Mã bộ kiểm thử phải do backend xác minh. Không tự gọi tỷ lệ 100% là chứng nhận chất lượng.</Alert></FormFields></EditDialog>
    <EditDialog open={!!selected} title="Chi tiết đánh giá" onClose={() => setSelected(null)}
        actions={<Button disabled={detail.isFetching} onClick={() => void detail.refetch()}>Cập nhật kết quả</Button>}>
        <QueryState query={detail}>{detail.data && <EvaluationReport report={detail.data.data} shopId={shop.id} />}</QueryState>
    </EditDialog></>;
}

function EvaluationReport({ report, shopId }: { report: Evaluation; shopId: string }) {
    const canReadJob = useCan('jobs.read');
    const sources = { local_fixture: 'Kiểm thử cục bộ', approved_synthetic: 'Bộ thử tổng hợp được duyệt' };
    const { id, datasetVersion, configRevision, source, knowledgeRevisionId, humanCorrection, status, plannedCases,
        totalCases, passedCases, criticalFailures, reportJobId, cases } = report;
    return <SurfaceContent>
        <DetailLine label="Mã">{id}</DetailLine>
        <DetailLine label="Bộ dữ liệu">{datasetVersion}</DetailLine>
        <DetailLine label="Bản cấu hình">{configRevision}</DetailLine>
        <DetailLine label="Nguồn đánh giá">{source ? sources[source] : 'Chưa có thông tin'}</DetailLine>
        {knowledgeRevisionId && <DetailLine label="Bản tri thức">{knowledgeRevisionId}</DetailLine>}
        {humanCorrection && <DetailLine label="Nguồn tri thức">Phản hồi của nhân viên đã được duyệt</DetailLine>}
        <DetailLine label="Kết quả"><Status value={status}/></DetailLine>
        <DetailLine label="Số ca đăng ký">{plannedCases ?? 'Chưa có thông tin'}</DetailLine>
        <DetailLine label="Số ca đạt / đã chạy">{passedCases} / {totalCases}</DetailLine>
        <DetailLine label="Lỗi trọng yếu">{criticalFailures}</DetailLine>
        {reportJobId && canReadJob && <RouteLink to={`/s/${shopId}/jobs/${reportJobId}`}>Báo cáo chi tiết</RouteLink>}
        <DataTable mobile={{ layout: 'cards', titleKey: 'case', summaryKeys: ['status', 'latency', 'cost'] }} label="Kết quả từng ca" rows={cases ?? []} rowKey={item => item.id}
            empty="Chưa có kết quả từng ca." columns={[
                { key: 'case', label: 'Mã ca', render: item => item.id },
                { key: 'status', label: 'Kết quả', render: item => <Status value={item.passed ? 'passed' : 'failed'} /> },
                { key: 'latency', label: 'Thời gian phản hồi', render: item => item.latencyMs === undefined ? 'Chưa đo' : item.latencyMs + ' ms' },
                { key: 'cost', label: 'Chi phí ước tính', render: item => item.estimatedCostUsd === undefined ? 'Chưa có' : item.estimatedCostUsd + ' USD' },
            ]} />
    </SurfaceContent>;
}

const roleNames = { sales_admin: 'Admin bán hàng', accountant: 'Kế toán', warehouse_buyer: 'Kho & mua hàng', supervisor: 'Trưởng nhóm' };
export function AgentTeamPage() {
    const { shop } = useScope();
    const canReadCommands = useCan('jobs.read');
    const commandHistory = `/s/${shop.id}/operations/exceptions?view=commands`;
    const roles = useApi('listAgentRoles');
    const budgets = useApi('listBudgetPolicies');
    const config = useApi('getBotConfig');
    const providerPolicy = config.data?.data.providerPolicy;
    const update = useCommand('updateAgentRole', ['listAgentRoles', 'getOperationsSummary']);
    const control = useCommand('controlAutomation', ['listAgentRoles', 'getBotConfig', 'getOperationsSummary']);
    const budgetUpdate = useCommand('updateBudgetPolicy', ['listBudgetPolicies']);
    const [editing, setEditing] = useState<AgentRole | null>(null), [owner, setOwner] = useState(''), [connection, setConnection] = useState(''), [policy, setPolicy] = useState(''), [stop, setStop] = useState<{
        role: AgentRole;
        action: 'pause' | 'resume';
    } | null>(null), [budget, setBudget] = useState<BudgetPolicy | null>(null), [amount, setAmount] = useState(''), [approval, setApproval] = useState('');
    return <><PageHeader title="Bốn nhân viên AI" subtitle="Bốn vai trò trên cùng nền điều phối, quyền và người chịu trách nhiệm rõ ràng."/><QueryState query={roles} pendingProfile="section"><SectionGrid columns={{ xs: '1fr', md: 'repeat(2,1fr)' }}>{roles.data?.data.map(r => <Panel key={r.id} title={roleNames[r.kind]} action={<ActionGroup><Status value={r.status}/></ActionGroup>} bodyMode="inset"><Box><DetailLine label="Người chịu trách nhiệm">{r.humanOwnerId ? `Mã nhân sự: ${r.humanOwnerId}` : 'Chưa giao'}</DetailLine><DetailLine label="Chính sách">{r.policyVersion}</DetailLine><DetailLine label="Thế hệ tác vụ">{r.generation}</DetailLine><Stack direction="row" sx={[layoutSx.code.inlineGap, layoutSx.surface.sectionBefore, layoutSx.notice.afterGap, { flexWrap: 'wrap' }]}>{r.allowedToolIds.map(tool => <Chip key={tool} label={tool}/>)}</Stack><ActionGroup direction="row" ><MutationButton permission="bot.configure" onClick={() => { setEditing(r); setOwner(r.humanOwnerId || ''); setConnection(r.modelConnectionId || ''); setPolicy(r.policyVersion); }}>Phân công</MutationButton><MutationButton permission="bot.pause" color={r.status === 'paused' ? 'primary' : 'error'} onClick={() => setStop({ role: r, action: r.status === 'paused' ? 'resume' : 'pause' })}>{r.status === 'paused' ? 'Đề nghị tiếp tục' : 'Tạm dừng'}</MutationButton></ActionGroup></Box></Panel>)}</SectionGrid></QueryState><Panel title="Ngân sách được giao" beforeGap={"section"}><QueryState query={budgets} pendingProfile="section"><DataTable mobile={{ layout: 'cards', titleKey: 'kind', summaryKeys: ['limit', 'used', 'state'], actionKey: 'action' }} label="Hạn mức của đội ngũ AI" rows={budgets.data?.data || []} rowKey={b => b.id} columns={[
        { key: 'kind', label: 'Loại', render: b => b.kind }, { key: 'limit', label: 'Giới hạn', render: b => <Amount value={b.limitAmount}/> }, { key: 'used', label: 'Đã dùng', render: b => <Amount value={b.consumed}/> }, { key: 'reserved', label: 'Đã cam kết', render: b => <Amount value={b.reserved}/> }, { key: 'state', label: 'Áp dụng', render: b => b.enabled ? 'Đã bật' : 'Chưa bật' },
        {
            key: 'action', label: 'Thao tác', render: b => <MutationButton permission="operations.manage" onClick={() => { setBudget(b); setAmount(b.limitAmount?.amount || ''); setApproval(''); }}>Đổi có phê duyệt</MutationButton>
        }
    ]}/></QueryState></Panel>
 <Panel title="Chi phí AI & dự phòng nhà cung cấp" beforeGap={"section"} bodyMode="inset">
    <QueryState query={config}>
        <SurfaceContent data-testid="provider-failover-preview">
            {__MOCK__ && <Alert severity="info">Chính sách nhà cung cấp trong chế độ demo dùng dữ liệu mô phỏng.</Alert>}
            <DetailLine label="Nhà cung cấp dự phòng">
                {providerPolicy?.failover === 'disabled' ? 'Tắt chuyển tự động' : 'API chưa báo trạng thái'}
            </DetailLine>
            <DetailLine label="Hạn mức token của kênh">
                {providerPolicy?.channelTokenBudget
                    ? `Messenger · ${providerPolicy.channelTokenBudget.dailyLimit.toLocaleString('vi-VN')} token/ngày`
                    : providerPolicy ? 'Chưa có hạn mức cho luồng đang chạy' : 'API chưa báo hạn mức'}
            </DetailLine>
            {providerPolicy && <DetailLine label="Khi hết hạn mức">Chuyển hội thoại sang nhân viên xử lý.</DetailLine>}
        </SurfaceContent>
    </QueryState>
 </Panel>
 {canReadCommands && <Panel title="Đối chiếu thao tác" beforeGap="section" bodyMode="inset">
    <SurfaceContent>
        <Typography variant="body2">Dùng mã lệnh để kiểm tra kết quả trước khi gửi lại. Lệnh được hệ thống tiếp nhận có thể vẫn đang chờ xử lý.</Typography>
        <ActionGroup>
            <RouteLink to={commandHistory + '&status=succeeded'}>Lệnh đã hoàn tất</RouteLink>
            <RouteLink to={commandHistory + '&status=unknown'}>Lệnh chưa rõ kết quả</RouteLink>
        </ActionGroup>
    </SurfaceContent>
 </Panel>}
 <EditDialog open={!!editing} title="Giao trách nhiệm và cấu hình vai trò" onClose={() => setEditing(null)} busy={update.pending} actions={<Button variant="contained" disabled={!owner || !connection || !policy || update.pending} onClick={async () => { try {
        await update.execute({ path: { resourceId: editing?.id || '' }, body: { expectedVersion: editing?.version || 1, humanOwnerId: owner, modelConnectionId: connection, policyVersion: policy } });
        setEditing(null);
    }
    catch { /* visible */ } }}>Lưu phân công</Button>}><ErrorNotice error={update.error}/><FormFields ><TextField label="Mã nhân sự chịu trách nhiệm" value={owner} onChange={e => setOwner(e.target.value)}/><TextField label="Mã kết nối AI" value={connection} onChange={e => setConnection(e.target.value)}/><TextField label="Phiên bản chính sách đã duyệt" value={policy} onChange={e => setPolicy(e.target.value)}/><Alert severity="info">Công cụ được phép do backend trả về; không sửa quyền qua prompt.</Alert></FormFields></EditDialog>
 <ConfirmDialog open={!!stop} title={stop?.action === 'pause' ? 'Tạm dừng vai trò' : 'Kiểm điều kiện để tiếp tục'} confirmLabel={stop?.action === "pause" ? "Tạm dừng vai trò" : "Kiểm tra để tiếp tục"} description={`${stop ? roleNames[stop.role.kind] : ""} (${stop?.role.id || ""}) trong ${shop.name}: ${stop?.action === "pause" ? "tạm dừng tác động chưa được tiếp nhận." : "kiểm thế hệ tác vụ và chính sách trước tác động mới."} Không thu hồi được tác động đã được dịch vụ ngoài nhận.`} requireReason onClose={() => setStop(null)} error={control.error} busy={control.pending} onConfirm={reason => control.execute({ body: { expectedVersion: stop?.role.version || 1, scope: 'role', resourceId: stop?.role.id || null, action: stop?.action || 'pause', reason } })}/>
 <EditDialog open={!!budget} title="Đổi giới hạn được duyệt" onClose={() => setBudget(null)} busy={budgetUpdate.pending} actions={<Button variant="contained" disabled={!amount || !approval || budgetUpdate.pending} onClick={async () => { try {
        await budgetUpdate.execute({ path: { resourceId: budget?.id || '' }, body: {
                expectedVersion: budget?.version || 1, limitAmount: { amount, currency: shop.currency }, period: budget?.period || 'daily', approvalId: approval
            } });
        setBudget(null);
    }
    catch { /* visible */ } }}>Áp dụng giới hạn</Button>}><ErrorNotice error={budgetUpdate.error}/><FormFields ><TextField label={`Giới hạn (${shop.currency})`} value={amount} onChange={e => setAmount(e.target.value)}/><TextField label="Mã phê duyệt đúng nội dung" value={approval} onChange={e => setApproval(e.target.value)}/></FormFields></EditDialog></>;
}
