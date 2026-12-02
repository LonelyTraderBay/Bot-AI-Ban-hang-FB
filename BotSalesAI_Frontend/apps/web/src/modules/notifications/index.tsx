import {label as businessLabel} from '@/shared/model/labels';
import { useVersionedDraft } from '@/shared/model/versioned-draft';
import { useDraftForm } from '@/shared/model/dirty-drafts';
import { DraftConflict } from '@/shared/ui/draft-conflict';
import { ActionGroup, FieldGroup, FormFields, PageSections, SectionGrid, SurfaceContent } from '../../shared/ui/composition';
import { useEffect, useState } from 'react';
import { visualSx } from '@/shared/ui/visual';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material';
import NotificationsActiveRounded from '@mui/icons-material/NotificationsActiveRounded';
import SmartphoneRounded from '@mui/icons-material/SmartphoneRounded';
import type { DeviceSubscription, NotificationEventPriorities, NotificationPolicy, NotificationPolicyWrite, NotificationPriority, TelegramPairing } from '@botsales/contracts';
import { colors, tokens } from '@botsales/tokens';
import { layoutSx } from '../../shared/ui/layout';
import { useApi, usePagedApi, useCommand } from '@/shared/api/hooks';
import { ApiError } from '@/shared/api/errors';
import { useCan, useScope } from '@/shared/model/scope';
import { useListQuery } from '@/shared/model/filters';
import { limitCodePoints, dateTime } from '@/shared/model/format';
import { PageHeader, Panel, DataTable, QueryState, Pager, Status, MutationButton, ErrorNotice, ConfirmDialog, EditDialog, DetailLine, RouteLink, LookupLoadMore } from '@/shared/ui/components';
import { assertPushCapability, assertPushPermissionGranted, describePushAvailability } from './push-capabilities';
export function NotificationsPage() {
    const { shop, session } = useScope();
    const canOpenExceptions = useCan('operations.read');
    const list = useApi('listNotifications', { query: useListQuery('listNotifications') });
    const [detailId, setDetailId] = useState('');
    const detail = useApi('getNotification', { path: { resourceId: detailId } }, Boolean(detailId));
    const ack = useCommand('acknowledgeNotification', ['getNotification', 'listNotifications', 'listWorkItems', 'listPrepJobs', 'getOperationsSummary']);
    return <><PageHeader title="Trung tâm thông báo" subtitle="Đã gửi không đồng nghĩa đã đọc. Nhận việc là một xác nhận riêng." actions={<RouteLink to={`/s/${shop.id}/notifications/devices`}>Điện thoại & lịch trực</RouteLink>}/><ErrorNotice error={ack.error}/><Panel><QueryState query={list}><SurfaceContent bodyMode="insetBeforePager">{list.data?.data.map(n => <Box key={n.id} sx={[layoutSx.surface.inset, {
         border: 1, borderColor: n.acknowledgedAt ? 'divider' : colors.heroBorder, borderRadius: visualSx.radius.card, bgcolor: n.acknowledgedAt ? 'transparent' : colors.selected
    }]}><SurfaceContent direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" ><SurfaceContent direction="row" ><NotificationsActiveRounded sx={{ color: 'primary.main' }}/><Box><Typography variant="h6" component="h2">{n.title}</Typography><Typography color="text.secondary" sx={layoutSx.pageHeader.titleDescriptionGap}>{n.safeBody}</Typography><ActionGroup direction="row" beforeGap="detail"><Status value={n.deliveryStatus}/><Typography variant="caption" sx={{ alignSelf: 'center' }}>{businessLabel(n.channel)} · {dateTime(n.createdAt, shop.timezone)}</Typography></ActionGroup><Typography variant="caption" color="text.secondary" sx={[layoutSx.detail.relatedContentGap, { display: 'block' }]}>{n.acknowledgedAt ? `Đã xác nhận thông báo lúc ${dateTime(n.acknowledgedAt, shop.timezone)}` : n.openedAt ? 'Có ghi nhận mở thông báo; chưa nhận việc.' : 'Chưa có bằng chứng đã mở hoặc nhận việc.'}</Typography></Box></SurfaceContent><SurfaceContent justifyContent="center" ><Button onClick={() => setDetailId(n.id)}>Chi tiết thông báo</Button><MutationButton permission="operations.claim" allowedActions={n.allowedActions} action="acknowledge" disabled={!n.workItemId || n.recipientUserId !== session.user.id} busy={ack.pending} variant="contained" onClick={() => void ack.execute({ path: { resourceId: n.id }, body: { expectedVersion: n.version } }).catch(() => undefined)}>Xác nhận đã xem</MutationButton>{n.source.type === 'order' && <RouteLink to={`/s/${shop.id}/orders/${n.source.id}`}>Xem đơn</RouteLink>}{n.source.type === 'work_item' && canOpenExceptions && <RouteLink to={`/s/${shop.id}/operations/exceptions?q=${encodeURIComponent(n.source.id)}`}>Mở ngoại lệ</RouteLink>}</SurfaceContent></SurfaceContent></Box>)}{list.data?.data.length === 0 && <Alert severity="info" role="status">Chưa có thông báo. Thông báo chuẩn bị được tạo sau khi đơn đã xác nhận và giữ hàng thành công.</Alert>}</SurfaceContent><Pager page={list.data?.page}/></QueryState></Panel>
    <EditDialog open={!!detailId} title="Chi tiết thông báo" onClose={() => setDetailId('')} cancelLabel="Đóng" actions={null}>
        <QueryState query={detail}>{detail.data && <SurfaceContent>
            <Typography variant="h6" component="h3">{detail.data.data.title}</Typography><Typography>{detail.data.data.safeBody}</Typography>
            <DetailLine label="Kênh">{businessLabel(detail.data.data.channel)}</DetailLine><DetailLine label="Giao thông báo"><Status value={detail.data.data.deliveryStatus}/></DetailLine>
            <DetailLine label="Tạo lúc">{dateTime(detail.data.data.createdAt, shop.timezone)}</DetailLine><DetailLine label="Mở lúc">{dateTime(detail.data.data.openedAt, shop.timezone)}</DetailLine><DetailLine label="Xác nhận thông báo lúc">{dateTime(detail.data.data.acknowledgedAt, shop.timezone)}</DetailLine>
            <DetailLine label="Nguồn">{detail.data.data.source.type} · {detail.data.data.source.id}</DetailLine><DetailLine label="Mã công việc">{detail.data.data.workItemId || 'Chưa có'}</DetailLine>
        </SurfaceContent>}</QueryState>
    </EditDialog></>;
}
function base64Bytes(value: string) { const padded = (value + '='.repeat((4 - value.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'); const raw = atob(padded); const bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++)
    bytes[i] = raw.charCodeAt(i); return bytes; }
function validatePolicy(input: { enabled: boolean; minutes: string; max: string; primary: string[]; quiet: boolean; quietStart: string; quietEnd: string; channel: 'none' | 'telegram'; telegramAvailable: boolean }) {
    const reminder = input.minutes.trim();
    const maximum = input.max.trim();
    if (maximum === '' || !Number.isSafeInteger(Number(maximum)) || Number(maximum) < 0)
        return 'Số lần nhắc tối đa phải là số nguyên từ 0 trở lên.';
    if (reminder && (!Number.isSafeInteger(Number(reminder)) || Number(reminder) < 1))
        return 'Thời gian nhắc phải là số nguyên từ 1 phút trở lên.';
    if (input.enabled && !reminder)
        return 'Cần nhập thời gian nhắc khi bật quy tắc.';
    if (input.enabled && !input.primary.length)
        return 'Cần chọn ít nhất một người nhận chính khi bật quy tắc.';
    if (input.quiet && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.quietStart) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.quietEnd)))
        return 'Giờ yên lặng cần có thời điểm bắt đầu và kết thúc hợp lệ.';
    if (input.channel === 'telegram' && !input.telegramAvailable)
        return 'Chưa có thiết bị Telegram active. Hoàn tất liên kết thật trước khi chọn kênh này.';
    return '';
}
export function DevicesPage() {
    const { shop, session, membership } = useScope();
    const shopOwner = membership.roles.includes('owner');
    const devices = usePagedApi('listDevices');
    const policy = useApi('getNotificationPolicy');
    const canManageMembers = useCan('members.manage');
    const [memberSearchInput, setMemberSearchInput] = useState(''), [memberSearch, setMemberSearch] = useState('');
    useEffect(() => {
        const timer = window.setTimeout(() => setMemberSearch(memberSearchInput.trim()), 250);
        return () => window.clearTimeout(timer);
    }, [memberSearchInput]);
    const members = usePagedApi('listMembers', { query: { q: memberSearch || undefined } }, canManageMembers);
    const register = useCommand('createDevice', ['listDevices']);
    const test = useCommand('testDevice', ['listDevices', 'listNotifications']);
    const revoke = useCommand('revokeDevice', ['listDevices']);
    const save = useCommand('updateNotificationPolicy', ['getNotificationPolicy']);
    const pair = useCommand('beginTelegramPairing', []);
    const [deviceName, setDeviceName] = useState('Điện thoại của tôi'), [error, setError] = useState<Error | null>(null), [pending, setPending] = useState(false), [selected, setSelected] = useState<DeviceSubscription | null>(null), [pairing, setPairing] = useState<TelegramPairing | null>(null), [deviceTestMessage, setDeviceTestMessage] = useState('');
    const [enabled, setEnabled] = useState(false), [minutes, setMinutes] = useState(''), [max, setMax] = useState('2'), [quiet, setQuiet] = useState(false), [quietStart, setQuietStart] = useState('22:00'), [quietEnd, setQuietEnd] = useState('08:00'), [primary, setPrimary] = useState<string[]>([]), [fallback, setFallback] = useState<string[]>([]), [channel, setChannel] = useState<'none' | 'telegram'>('none'), [urgent, setUrgent] = useState(false);
    const [eventPriorities, setEventPriorities] = useState<NotificationEventPriorities>(defaultEventPriorities);
    const editor = useVersionedDraft({
        identity: `${shop.id}:notification-policy`, source: policy.data ? notificationSnapshot(policy.data.data) : undefined,
        draft: { enabled, minutes, max, quiet, quietStart, quietEnd, primary, fallback, channel, urgent, eventPriorities },
        apply: values => { setEnabled(values.enabled); setMinutes(values.minutes); setMax(values.max); setQuiet(values.quiet); setQuietStart(values.quietStart); setQuietEnd(values.quietEnd); setPrimary(values.primary); setFallback(values.fallback); setChannel(values.channel); setUrgent(values.urgent); setEventPriorities(values.eventPriorities); },
        refresh: () => policy.refetch({ throwOnError: true }),
    });
    const policyForm = useDraftForm(editor.dirty);
    const pushCapability = {
        secureContext: window.isSecureContext,
        serviceWorker: 'serviceWorker' in navigator,
        pushManager: typeof window.PushManager === 'function',
        notification: typeof window.Notification === 'function',
    };
    const pushKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim();
    const permission = pushCapability.notification ? Notification.permission : 'default';
    const pushAvailability = describePushAvailability(pushCapability, Boolean(pushKey), permission);
    const deviceRegister = async () => {
        setError(null);
        setPending(true);
        try {
            if (__MOCK__) {
                await register.execute({ body: { deviceName: deviceName.trim(), endpoint: 'https://example.test/mock-push', p256dh: 'synthetic-device-public-key', auth: 'synthetic-device-auth' } });
                return;
            }
            assertPushCapability(pushCapability);
            if (!pushKey)
                throw new Error('Chưa có khóa VAPID công khai từ backend trong VITE_WEB_PUSH_PUBLIC_KEY.');
            assertPushPermissionGranted(await Notification.requestPermission());
            const service = await navigator.serviceWorker.register('/app-sw.js', { scope: '/' });
            await navigator.serviceWorker.ready;
            const subscription = await service.pushManager.getSubscription() || await service.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64Bytes(pushKey) });
            const json = subscription.toJSON();
            if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth)
                throw new Error('Đăng ký Push không trả đủ dữ liệu.');
            await register.execute({ body: { deviceName: deviceName.trim(), endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth } });
        }
        catch (e) {
            setError(e instanceof Error ? e : new Error('Không đăng ký được thiết bị'));
        }
        finally {
            setPending(false);
        }
    };
    const checkDevice = async (device: DeviceSubscription) => {
        setDeviceTestMessage('');
        try {
            await test.execute({ path: { resourceId: device.id }, body: { expectedVersion: device.version } });
            setDeviceTestMessage(__MOCK__
                ? 'Mô phỏng: chưa gửi Push thật; thiết bị vẫn chờ xác minh.'
                : 'Yêu cầu kiểm tra đã được tiếp nhận; xem trạng thái backend trước khi kết luận đã gửi.');
        } catch (failure) {
            if (__MOCK__ && failure instanceof ApiError && failure.code === 'COMMAND_FAILED') {
                setDeviceTestMessage('Mô phỏng: không gửi Push thật; kiểm tra bị từ chối và trạng thái thiết bị không đổi.');
            }
        }
    };
    const telegramAvailable = !!devices.data?.data.some(d => d.channel === 'telegram' && d.status === 'active');
    const telegramAvailabilityPending = !telegramAvailable && (!devices.data || devices.hasMore || devices.isError);
    const policyError = validatePolicy({ enabled, minutes, max, primary, quiet, quietStart, quietEnd, channel, telegramAvailable });
    const savePolicy = async () => { if (!policy.data || policyError)
        return; const prepared = editor.prepare(); if (!prepared) return;
        const submitted = { enabled, minutes, max, quiet, quietStart, quietEnd, primary, fallback, channel, urgent, eventPriorities };
        const body: NotificationPolicyWrite = {
        expectedVersion: prepared.version, enabled, timezone: policy.data.data.timezone, quietHours: quiet ? { start: quietStart, end: quietEnd } : null, remindAfterMinutes: minutes.trim() ? Number(minutes) : null, maxReminders: Number(max), primaryUserIds: primary, fallbackUserIds: fallback, fallbackChannel: channel, urgentMayBypassQuietHours: urgent, eventPriorities
    }; try {
        const result = await save.execute({ body });
        editor.committed(notificationSnapshot(result.data), submitted);
    }
    catch (error) { editor.failed(error); } };
    const knownUsers = members.data?.data.filter(m => m.status === 'active').map(m => ({ id: m.userId, label: m.userId === session.user.id ? 'Bạn' : m.userId })) || [{ id: session.user.id, label: 'Bạn' }];
    const selectedUserIds = [...new Set([...primary, ...fallback])];
    const retainedUsers = selectedUserIds.filter(id => !knownUsers.some(user => user.id === id)).map(id => ({ id, label: `${id} (đã lưu, chưa tải thành viên)` }));
    return <><PageHeader title="Điện thoại & lịch trực" subtitle="Thiết bị, xác nhận nhận việc, giờ yên lặng và người dự phòng."/><PageSections><SectionGrid alignItems="start" columns={{ xs: '1fr', lg: '1.2fr 1fr' }} shrinkChildren geometry={{minWidth: 0}}><PageSections shrinkChildren geometry={{minWidth: 0}}><Panel title="Thiết bị nhận thông báo" bodyMode="inset"><SurfaceContent ><ErrorNotice error={error || register.error || test.error || pair.error}/>{deviceTestMessage && <Alert severity="info">{deviceTestMessage}</Alert>}<SurfaceContent direction="row"  alignItems="center"><SmartphoneRounded sx={{ fontSize: tokens.iconSizes.devicePreview, color: 'primary.main' }}/><Typography>Thông báo tối giản trên màn hình khóa; xem địa chỉ khách sau khi đăng nhập.</Typography></SurfaceContent>
        {!__MOCK__ && <>
            <Typography variant="body2" role="status">{pushAvailability.message}</Typography>
            <Typography variant="body2" color="text.secondary">Cài ứng dụng từ menu trình duyệt nếu có mục Cài đặt ứng dụng hoặc Thêm vào màn hình chính. Sau đó mở lại trang này để bật thông báo.</Typography>
        </>}
        <TextField label="Tên thiết bị" value={deviceName} onChange={e => setDeviceName(limitCodePoints(e.target.value, 120))} /><MutationButton permission="notifications.manage" variant="contained" busy={pending} disabled={!deviceName.trim() || (!__MOCK__ && !pushAvailability.available)} onClick={() => void deviceRegister()}>{__MOCK__ ? 'Mô phỏng đăng ký thiết bị' : 'Bật thông báo trên thiết bị này'}</MutationButton>{__MOCK__ && <Alert severity="info">Mô phỏng không yêu cầu quyền hệ điều hành, không đăng ký Push thật và giữ thiết bị ở trạng thái chờ xác minh.</Alert>}</SurfaceContent>{devices.isError && !devices.data ? null : <QueryState query={devices} pendingProfile="section">{devices.data && <DataTable mobile={{ layout: 'cards', titleKey: 'name', summaryKeys: ['state'], actionKey: 'actions' }} label="Thiết bị nhận thông báo" rows={devices.data.data} rowKey={d => d.id} columns={[
        { key: 'name', label: 'Thiết bị', render: d => d.deviceName }, { key: 'state', label: 'Trạng thái', render: d => <Status value={d.status}/> },
        {
            key: 'actions', label: 'Thao tác', render: d => <ActionGroup flexWrap="wrap"><MutationButton permission="notifications.manage" disabled={d.status === 'revoked'} busy={test.pending} onClick={() => void checkDevice(d)}>{__MOCK__ ? 'Kiểm tra mô phỏng' : 'Gửi thử'}</MutationButton><MutationButton permission="notifications.manage" color="error" disabled={d.status === 'revoked'} onClick={() => setSelected(d)}>Thu hồi</MutationButton></ActionGroup>
        }
    ]}/>}</QueryState>}<LookupLoadMore label="thiết bị" loadedCount={devices.loadedCount} hasMore={devices.hasMore} busy={devices.isLoadingMore} onLoadMore={devices.loadMore}/>{devices.isError && <SurfaceContent ><ErrorNotice error={devices.error}/><Button size="small" onClick={() => { void (devices.isFetchNextPageError ? devices.loadMore() : devices.refetch()); }}>Thử lại danh sách thiết bị</Button></SurfaceContent>}</Panel><Panel title="Telegram dự phòng" bodyMode="inset"><SurfaceContent ><Typography color="text.secondary">Chỉ liên kết qua mã một lần. Không dán bot token vào trình duyệt.</Typography><MutationButton permission="notifications.manage" variant="outlined" busy={pair.pending} onClick={async () => { try {
        const r = await pair.execute();
        setPairing(r.data);
    }
    catch { /* visible */ } }}>Tạo mã liên kết</MutationButton>{pairing && <Alert severity="info">{__MOCK__ ? 'Mã minh họa, không dùng để liên kết thật. ' : ''}Bot: {pairing.botUsername}<br />Mã: {pairing.pairingCode}<br />Hết hạn {dateTime(pairing.expiresAt, shop.timezone)}</Alert>}</SurfaceContent></Panel></PageSections><Panel title="Quy tắc nhận và nhắc việc" bodyMode="inset"><QueryState query={policy} pendingProfile="section"><FormFields component="form" ref={policyForm} onSubmit={event => { event.preventDefault(); void savePolicy(); }}><ErrorNotice error={save.error}/><DraftConflict editor={editor} labels={{ enabled: 'Bật quy tắc', minutes: 'Nhắc sau (phút)', max: 'Số lần nhắc', quiet: 'Giờ yên lặng', quietStart: 'Giờ bắt đầu', quietEnd: 'Giờ kết thúc', primary: 'Người nhận chính', fallback: 'Người dự phòng', channel: 'Kênh dự phòng', urgent: 'Cho phép báo khẩn', eventPriorities: 'Ưu tiên theo sự kiện' }} busy={save.pending}/><FormControlLabel label="Bật quy tắc thông báo" control={<Checkbox checked={enabled} onChange={e => setEnabled(e.target.checked)}/>}/><TextField label="Nhắc sau (phút), để trống nếu chưa chốt" value={minutes} onChange={e => setMinutes(e.target.value)} type="number" inputProps={{ min: 1 }}/><TextField label="Số lần nhắc tối đa" value={max} onChange={e => setMax(e.target.value)} type="number" inputProps={{ min: 0 }}/><TextField label="Tìm thành viên" value={memberSearchInput} onChange={event => setMemberSearchInput(event.target.value)} disabled={!canManageMembers} helperText="Tìm kiếm dùng q của listMembers; mã người nhận đã lưu luôn được giữ."/><TextField select label="Người nhận chính" value={primary} slotProps={{ select: { multiple: true } }} onChange={e => setPrimary(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}>{[...retainedUsers, ...knownUsers].map(u => <MenuItem key={u.id} value={u.id}>{u.label}</MenuItem>)}</TextField><TextField select label="Người dự phòng" value={fallback} slotProps={{ select: { multiple: true } }} onChange={e => setFallback(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}>{[...retainedUsers, ...knownUsers].map(u => <MenuItem key={u.id} value={u.id}>{u.label}</MenuItem>)}</TextField><LookupLoadMore label="thành viên" loadedCount={members.loadedCount} hasMore={members.hasMore} busy={members.isLoadingMore} onLoadMore={members.loadMore}/>{members.isError && <SurfaceContent ><ErrorNotice error={members.error}/><Button size="small" onClick={() => { void (members.isFetchNextPageError ? members.loadMore() : members.refetch()); }}>Thử lại danh sách thành viên</Button></SurfaceContent>}{telegramAvailabilityPending && <Alert severity="info" role="status">{devices.isError ? 'Không xác minh được danh sách thiết bị; hãy thử lại trước khi kết luận không có Telegram đang hoạt động.' : devices.hasMore ? 'Chưa tải hết thiết bị; hãy tải thêm trước khi kết luận không có Telegram đang hoạt động.' : 'Đang tải danh sách thiết bị để xác minh trạng thái Telegram.'}</Alert>}<TextField select label="Kênh dự phòng" value={channel} onChange={e => setChannel(e.target.value as typeof channel)}><MenuItem value="none">Chưa bật</MenuItem><MenuItem value="telegram" disabled={!telegramAvailable}>{telegramAvailable ? 'Telegram đã liên kết' : telegramAvailabilityPending ? 'Chưa xác minh Telegram' : 'Telegram (chưa có thiết bị active)'}</MenuItem></TextField>{channel === 'telegram' && !telegramAvailable && <Alert severity="warning">Mã ghép đôi mô phỏng không liên kết Telegram. Chỉ chọn kênh này khi danh sách có thiết bị Telegram active.</Alert>}<FormControlLabel label="Có giờ yên lặng" control={<Checkbox checked={quiet} onChange={e => setQuiet(e.target.checked)}/>}/>{quiet && <FieldGroup direction={{ xs: "column", sm: "row" }}><TextField type="time" label="Từ" value={quietStart} onChange={e => setQuietStart(e.target.value)} fullWidth/><TextField type="time" label="Đến" value={quietEnd} onChange={e => setQuietEnd(e.target.value)} fullWidth/></FieldGroup>}<Typography variant="caption">Theo múi giờ {shop.timezone}</Typography><NotificationPriorities value={eventPriorities} onChange={setEventPriorities} />
        <FormControlLabel label="Cho phép thông báo khẩn vượt giờ yên lặng" control={<Checkbox checked={urgent} disabled={!shopOwner} onChange={e => setUrgent(e.target.checked)}/>}/>{urgent && !shopOwner && <Alert severity="info">Chủ cửa hàng xác nhận ngoại lệ giờ yên lặng khi lưu chính sách.</Alert>}{policyError && <Alert severity="error" role="alert">{policyError}</Alert>}</FormFields><ActionGroup direction="column" beforeGap="form"><MutationButton permission="notifications.manage" variant="contained" busy={save.pending} disabled={!policy.data || !!policyError || save.pending || (urgent && !shopOwner)} onClick={() => void savePolicy()}>Lưu quy tắc</MutationButton></ActionGroup></QueryState></Panel></SectionGrid><Alert severity="info" data-testid="notification-protection-note">Chống gửi lặp theo sự kiện, kiểm tra callback, thời hạn token và giới hạn tốc độ phải được bảo đảm bởi dịch vụ. Bản demo không phát thông báo thật và không xác minh các lớp bảo vệ phía máy chủ.</Alert></PageSections><ConfirmDialog open={!!selected} title="Thu hồi thiết bị" confirmLabel="Thu hồi thiết bị" description={`Thiết bị ${selected?.deviceName || ""} (${selected?.id || ""}): dừng thông báo mới đến đăng ký này. Thông báo đã được kênh tiếp nhận không thể thu hồi.`} onClose={() => setSelected(null)} busy={revoke.pending} error={revoke.error} onConfirm={() => revoke.execute({ path: { resourceId: selected?.id || '' }, body: { expectedVersion: selected?.version || 1 } })}/></>;
}

const defaultEventPriorities: NotificationEventPriorities = {
    order: 'normal', lateShipment: 'off', lowStock: 'off', paymentMismatch: 'off', operationalError: 'off',
};
const eventPriorityLabels: Record<keyof NotificationEventPriorities, string> = {
    order: 'Đơn cần chuẩn bị', lateShipment: 'Vận đơn giao chậm', lowStock: 'Tồn kho thấp',
    paymentMismatch: 'Tiền cần đối chiếu', operationalError: 'Lỗi vận hành',
};

function NotificationPriorities({ value, onChange }: {
    value: NotificationEventPriorities;
    onChange: (value: NotificationEventPriorities) => void;
}) {
    const events = Object.keys(eventPriorityLabels) as (keyof NotificationEventPriorities)[];
    return <FormFields>
        {events.map(event => <TextField select key={event} label={eventPriorityLabels[event]} value={value[event]}
            onChange={change => onChange({ ...value, [event]: change.target.value as NotificationPriority })}>
            <MenuItem value="off">Tắt</MenuItem>
            <MenuItem value="normal">Bình thường</MenuItem>
            <MenuItem value="urgent">Khẩn</MenuItem>
        </TextField>)}
    </FormFields>;
}

function notificationSnapshot(policy: NotificationPolicy) {
    return { version: policy.version, values: { enabled: policy.enabled, minutes: policy.remindAfterMinutes?.toString() || '', max: String(policy.maxReminders), quiet: !!policy.quietHours, quietStart: policy.quietHours?.start || '22:00', quietEnd: policy.quietHours?.end || '08:00', primary: policy.primaryUserIds, fallback: policy.fallbackUserIds, channel: policy.fallbackChannel, urgent: policy.urgentMayBypassQuietHours, eventPriorities: policy.eventPriorities ?? defaultEventPriorities } };
}
