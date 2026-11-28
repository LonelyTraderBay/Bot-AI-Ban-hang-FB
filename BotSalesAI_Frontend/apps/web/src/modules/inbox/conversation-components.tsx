import {label as businessLabel} from '@/shared/model/labels';
import { useEffect, useId, useRef, useState } from 'react';
import { visualSx } from '@/shared/ui/visual';
import type { ChangeEvent, ReactNode } from 'react';
import { Alert, Box, Button, Divider, FormControlLabel, Checkbox, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AttachFileRounded from '@mui/icons-material/AttachFileRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import type { Conversation, Message, MessageAttachment } from '@botsales/contracts';
import { colors, tokens } from '@botsales/tokens';
import { request } from '@/shared/api/client';
import { useApi, useCommand } from '@/shared/api/hooks';
import { useCan, useCanWrite, useScope } from '@/shared/model/scope';
import { limitCodePoints, dateTime } from '@/shared/model/format';
import { DetailLine, EditDialog, ErrorNotice, MutationButton, RouteLink, Status } from '@/shared/ui/components';
import { ActionGroup, FormFields, SurfaceContent } from '@/shared/ui/composition';
import { layoutSx } from '@/shared/ui/layout';

type DraftAttachment = {
    localId: string;
    file: File;
    previewUrl: string | null;
    uploadIntentId: string;
    fileId?: string;
    status: 'uploading' | 'ready' | 'not_ready' | 'error';
    error?: string;
};

function revokeObjectUrl(url: string | null | undefined) {
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
}

export function ConversationComposer({ conversation }: {
    conversation: Conversation;
}) {
    const { session, online } = useScope();
    const canReply = useCanWrite('conversations.reply');
    const send = useCommand('sendMessage', ['listMessages', 'getConversation', 'listConversations']);
    const note = useCommand('addInternalNote', ['listMessages']);
    const upload = useCommand('uploadFile', []);
    const metadata = useApi('getInboxMetadata');
    const [text, setText] = useState('');
    const [internal, setInternal] = useState(false);
    const [attachments, setAttachments] = useState<DraftAttachment[]>([]);
    const [mediaError, setMediaError] = useState('');
    const attachmentHintId = useId();
    const revision = useRef(0);
    const currentConversation = useRef(conversation.id);
    const attachmentInput = useRef<HTMLInputElement>(null);
    const attachmentRef = useRef<DraftAttachment[]>([]);
    const alive = useRef(false);
    currentConversation.current = conversation.id;
    attachmentRef.current = attachments;
    const channel = metadata.data?.data.channels.find(item => item.id === conversation.channelId);
    const mediaPolicy = channel?.mediaPolicy;
    const mediaSupported = Boolean(mediaPolicy?.allowedMimeTypes.length && mediaPolicy.maxAttachmentCount > 0 && mediaPolicy.maxFileSizeBytes > 0);
    const canSend = canReply && online && (internal || (
        conversation.mode === 'human' &&
        conversation.assignedUserId === session.user.id &&
        conversation.sendEligibility.state === 'allowed'
    ));

    useEffect(() => {
        alive.current = true;
        return () => {
            alive.current = false;
            for (const attachment of attachmentRef.current) revokeObjectUrl(attachment.previewUrl);
        };
    }, []);

    const updateAttachments = (update: (current: DraftAttachment[]) => DraftAttachment[]) => {
        const next = update(attachmentRef.current);
        attachmentRef.current = next;
        setAttachments(next);
    };

    const updateAttachment = (localId: string, patch: Partial<DraftAttachment>) => {
        updateAttachments(current => current.map(item => item.localId === localId ? { ...item, ...patch } : item));
    };

    const uploadAttachment = async (attachment: DraftAttachment) => {
        if (!mediaPolicy || !alive.current || currentConversation.current !== conversation.id) return;
        updateAttachment(attachment.localId, { status: 'uploading', error: undefined });
        const form = new FormData();
        form.append('file', attachment.file);
        form.append('purpose', 'conversation_media');
        form.append('resourceId', conversation.id);
        try {
            const result = await upload.execute({ form, idempotencyKey: attachment.uploadIntentId });
            if (!alive.current || currentConversation.current !== conversation.id) return;
            if (result.data.status !== 'ready') {
                updateAttachment(attachment.localId, { fileId: result.data.id, status: 'not_ready', error: 'Tệp chưa qua kiểm tra mô phỏng nên chưa thể gửi.' });
                return;
            }
            updateAttachment(attachment.localId, { fileId: result.data.id, status: 'ready' });
        } catch (error) {
            if (!alive.current || currentConversation.current !== conversation.id) return;
            updateAttachment(attachment.localId, { status: 'error', error: error instanceof Error ? error.message : 'Tải tệp chưa hoàn tất.' });
        }
    };

    const chooseFiles = async (event: ChangeEvent<HTMLInputElement>) => {
        const selected = Array.from(event.currentTarget.files || []);
        event.currentTarget.value = '';
        setMediaError('');
        if (!mediaPolicy || !mediaSupported) {
            setMediaError('Kênh này chưa công bố chính sách media; không thể đính kèm tệp.');
            return;
        }
        let remaining = Math.max(0, mediaPolicy.maxAttachmentCount - attachmentRef.current.length);
        const accepted: DraftAttachment[] = [];
        for (const file of selected) {
            if (remaining <= 0) {
                setMediaError(`Mỗi tin nhắn gửi tối đa ${mediaPolicy.maxAttachmentCount} tệp theo chính sách kênh.`);
                continue;
            }
            if (!mediaPolicy.allowedMimeTypes.includes(file.type)) {
                setMediaError(`Định dạng ${file.type || 'không xác định'} không được kênh hỗ trợ.`);
                continue;
            }
            if (file.size <= 0 || file.size > mediaPolicy.maxFileSizeBytes) {
                setMediaError(`Mỗi tệp phải lớn hơn 0 và không vượt ${Math.ceil(mediaPolicy.maxFileSizeBytes / 1048576)} MB.`);
                continue;
            }
            accepted.push({
                localId: crypto.randomUUID(), file,
                previewUrl: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null,
                uploadIntentId: crypto.randomUUID(), status: 'uploading'
            });
            remaining -= 1;
        }
        if (accepted.length) {
            revision.current += accepted.length;
            updateAttachments(current => [...current, ...accepted]);
            for (const attachment of accepted) await uploadAttachment(attachment);
        }
    };

    const removeAttachment = (attachment: DraftAttachment) => {
        if (attachment.status === 'uploading') return;
        revokeObjectUrl(attachment.previewUrl);
        revision.current += 1;
        updateAttachments(current => current.filter(item => item.localId !== attachment.localId));
    };

    const submit = async () => {
        const submittedText = text.trim();
        const submittedAttachments = internal ? [] : attachmentRef.current.filter(item => item.status === 'ready' && item.fileId);
        const hasInvalidAttachment = !internal && attachmentRef.current.some(item => item.status !== 'ready');
        if (!canSend || send.pending || note.pending || send.unresolved || note.unresolved || (!internal && hasInvalidAttachment)) return;
        if (internal ? !submittedText : !submittedText && submittedAttachments.length === 0) return;
        const submittedRevision = revision.current;
        const submittedConversation = conversation.id;
        try {
            if (internal) {
                await note.execute({ path: { conversationId: conversation.id }, body: { text: submittedText } });
            } else {
                await send.execute({
                    path: { conversationId: conversation.id },
                    body: {
                        clientMessageId: crypto.randomUUID(),
                        ...(submittedText ? { text: submittedText } : {}),
                        ...(submittedAttachments.length ? { fileIds: submittedAttachments.map(item => item.fileId!) } : {}),
                        expectedConversationVersion: conversation.version,
                    },
                });
            }
            if (currentConversation.current !== submittedConversation) return;
            // `text` is the submit render's snapshot. Only clear when no newer
            // text, mode, or attachment edit has advanced the draft revision.
            if (revision.current === submittedRevision && text.trim() === submittedText) setText('');
            if (submittedAttachments.length) {
                const submittedIds = new Set(submittedAttachments.map(item => item.localId));
                for (const item of attachmentRef.current) if (submittedIds.has(item.localId)) revokeObjectUrl(item.previewUrl);
                updateAttachments(current => current.filter(item => !submittedIds.has(item.localId)));
            }
            if (revision.current === submittedRevision) setMediaError('');
        } catch {
            // Unknown sends preserve text and media; the command hook blocks a blind retry.
        }
    };

    const readyCount = attachments.filter(item => item.status === 'ready' && item.fileId).length;
    const showAttachments = !internal && mediaSupported;
    const sendingBlocked = internal
        ? !text.trim() || note.pending || note.unresolved
        : (!text.trim() && readyCount === 0) || send.pending || send.unresolved || attachments.some(item => item.status !== 'ready');

    return (
        <Box
            component="form"
            data-draft-clean={text.trim() || attachments.length ? undefined : 'true'}
            onSubmit={event => {
                event.preventDefault();
                void submit();
            }}
            sx={[layoutSx.inbox.composerInset, { borderTop: 1, borderColor: 'divider', minHeight: 0, display: 'flex', flexDirection: 'column' }]}
        >
            <Stack data-testid="inbox-composer-body" sx={[layoutSx.inbox.messageContentGap, { minHeight: 0, minWidth: 0, flex: '1 1 auto', overflowY: 'auto', '& > *': { flexShrink: 0 } }]}>
                <ErrorNotice error={send.error || note.error} />
                {internal ? <Typography variant="caption" color="text.secondary">Ghi chú chỉ hiển thị cho nhóm.</Typography>
                    : (!mediaSupported || !__MOCK__) && <Typography variant="caption" color="text.secondary" component="p">
                        {!mediaSupported && <Box component="span" role="alert">Chỉ gửi văn bản.{' '}</Box>}
                        {!__MOCK__ && 'Bình luận FB chưa thể nhắn riêng.'}
                    </Typography>}
                <TextField
                    fullWidth
                    multiline
                    size="small"
                    minRows={1}
                    maxRows={4}
                    label={internal ? 'Ghi chú cho nhóm' : 'Nội dung trả lời khách'}
                    value={text}
                    sx={{ '& textarea:focus-visible': { outline: `${tokens.focusRing.width}px solid ${colors.accent}`, outlineOffset: tokens.focusRing.controlOffset } }}
                    onChange={event => { revision.current += 1; setText(limitCodePoints(event.target.value, internal ? 10000 : 20000)); }}
                    disabled={!canReply}
                />
                {showAttachments && <input
                    ref={attachmentInput}
                    hidden
                    type="file"
                    multiple
                    accept={mediaPolicy?.allowedMimeTypes.join(',')}
                    aria-label="Chọn ảnh, tin thoại hoặc tệp"
                    data-testid="inbox-attachment-input"
                    disabled={!canSend || upload.pending}
                    onChange={event => void chooseFiles(event)}
                />}
                {showAttachments && (mediaError || attachments.length > 0) && <Stack sx={[layoutSx.inbox.messageContentGap, { minWidth: 0 }]}>
                    {mediaError && <Alert severity="warning" onClose={() => setMediaError('')}>{mediaError}</Alert>}
                    {attachments.map(attachment => (
                        <Stack key={attachment.localId} sx={[layoutSx.inbox.messageContentGap, layoutSx.surface.compactInset, { minWidth: 0, border: 1, borderColor: 'divider', borderRadius: visualSx.radius.control }]}>
                            <Stack direction="row" alignItems="center" sx={layoutSx.inbox.composerActionGap}>
                                {attachment.previewUrl && attachment.file.type.startsWith('image/')
                                    ? <Box component="img" src={attachment.previewUrl} alt={`Xem trước ${attachment.file.name}`} sx={{ width: 56, height: 56, objectFit: 'cover', borderRadius: visualSx.radius.control, flexShrink: 0 }} />
                                    : <AttachFileRounded aria-hidden="true" />}
                                <Stack sx={{ minWidth: 0, flex: 1 }}>
                                    <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{attachment.file.name}</Typography>
                                    <Typography role="status" variant="caption" color={attachment.status === 'error' || attachment.status === 'not_ready' ? 'error.main' : 'text.secondary'}>
                                        {attachment.status === 'uploading' ? 'Đang tải và kiểm tra tệp…' : attachment.status === 'ready' ? (__MOCK__ ? 'Sẵn sàng gửi · kiểm tra mô phỏng đạt' : 'Sẵn sàng gửi') : attachment.error || 'Chưa thể gửi tệp'}
                                    </Typography>
                                    {attachment.status === 'error' && <Button size="small" onClick={() => void uploadAttachment(attachment)}>Thử tải lại</Button>}
                                </Stack>
                                <IconButton aria-label={`Gỡ ${attachment.file.name}`} disabled={attachment.status === 'uploading'} onClick={() => removeAttachment(attachment)}>
                                    <CloseRounded />
                                </IconButton>
                            </Stack>
                            {attachment.previewUrl && attachment.file.type.startsWith('audio/') &&
                                <audio controls preload="metadata" src={attachment.previewUrl} aria-label={`Nghe thử ${attachment.file.name}`} style={{ maxWidth: 'min(260px, 100%)' }} />}
                        </Stack>
                    ))}
                </Stack>}
                {showAttachments && mediaPolicy && canSend && <Typography id={attachmentHintId} variant="caption" color="text.secondary" component="p">
                    Tối đa {mediaPolicy.maxAttachmentCount} tệp · {Math.ceil(mediaPolicy.maxFileSizeBytes / 1048576)} MB mỗi tệp.
                </Typography>}
                {(!online || (!canSend && (internal || conversation.sendEligibility.state === 'allowed'))) && <Typography variant="body2" color="text.secondary">
                    {!online ? 'Đang ngoại tuyến' : 'Cần tiếp quản hoặc quyền gửi hợp lệ'}
                </Typography>}
            </Stack>
            <Stack direction="row" alignItems="center" sx={[layoutSx.inbox.composerControlsBeforeGap, layoutSx.inbox.composerActionGap, { flexShrink: 0, flexWrap: 'wrap' }]}>
                <FormControlLabel
                    label={<Typography variant="body2">Ghi chú nội bộ</Typography>}
                    sx={[layoutSx.inbox.composerActionGap, { mx: 0, minHeight: tokens.layout.touchTarget, flex: '1 1 0', minWidth: 'min-content' }]}
                    control={<Checkbox
                        sx={{ p: 0, '&.Mui-focusVisible': { outline: `${tokens.focusRing.width}px solid ${colors.accent}`, outlineOffset: tokens.focusRing.controlOffset } }}
                        slotProps={{ input: { 'aria-label': 'Ghi chú nội bộ (không gửi khách)' } }}
                        checked={internal}
                        onChange={event => { revision.current += 1; setInternal(event.target.checked); }}
                        disabled={!canReply}
                    />}
                />
                <Stack direction="row" alignItems="center" sx={[layoutSx.inbox.composerActionGap, { marginInlineStart: 'auto', flexWrap: 'wrap' }]}>
                    {showAttachments && mediaPolicy && <IconButton
                        type="button"
                        color="primary"
                        title="Đính kèm"
                        aria-label="Đính kèm"
                        aria-describedby={canSend ? attachmentHintId : undefined}
                        disabled={!canSend || upload.pending || attachments.length >= mediaPolicy.maxAttachmentCount}
                        onClick={() => attachmentInput.current?.click()}
                    >
                        <AttachFileRounded fontSize="small" />
                    </IconButton>}
                    <Button
                        type="submit"
                        variant="contained"
                        size="small"
                        sx={layoutSx.actions.compactFace}
                        disabled={!canSend || sendingBlocked}
                    >
                        {internal ? 'Lưu ghi chú' : 'Gửi trả lời'}
                    </Button>
                </Stack>
            </Stack>
        </Box>
    );
}

export function ConversationMessageList({ messages, timezone, onRate }: {
    messages: Message[];
    timezone: string;
    onRate?: (message: Message) => void;
}) {
    const note = useCommand('addInternalNote', ['listMessages']);
    const [review, setReview] = useState<{ conversationId: string; messageId: string; fileId: string; name: string } | null>(null);
    const [transcript, setTranscript] = useState('');
    const submitReview = async () => {
        if (!review || !transcript.trim()) return;
        try {
            await note.execute({ path: { conversationId: review.conversationId }, body: {
                text: transcript.trim(), transcriptSource: { messageId: review.messageId, fileId: review.fileId },
            } });
            setReview(null);
        } catch { /* Giữ bản chép lời và lỗi để đối chiếu. */ }
    };
    return <>{messages.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map(message => {
        const reviewed = message.sourceEvidence.some(reference => reference.type === 'voice_transcript_file');
        const senderLabel = message.direction === 'internal' ? reviewed ? 'Bản chép lời đã kiểm' : 'Ghi chú nội bộ' : message.senderKind === 'customer' ? 'Khách' : message.senderKind === 'bot' ? 'Trợ lý AI' : 'Nhân viên';
        const messageText = (message.text || '').replace(/\s+/g, ' ').trim();
        const mockConfirmation = __MOCK__ ? message.text?.match(/^\[CONFIRM:([^\]]+)\]\s*/) : null;
        const displayText = mockConfirmation ? message.text?.slice(mockConfirmation[0].length) : message.text;
        const preview = Array.from(messageText).slice(0, 64).join('');
        const messagePreview = messageText ? preview === messageText ? messageText : `${preview.trimEnd()}…` : `${message.attachments?.length || 0} tệp đính kèm`;

        return <Stack key={message.id} alignItems={message.direction === 'inbound' ? 'flex-start' : 'flex-end'}>
            <Box data-testid="inbox-message-bubble" sx={[layoutSx.inbox.bubbleInset, {
                maxWidth: '88%',
                borderRadius: visualSx.radius.bubble,
                bgcolor: message.direction === 'internal' ? colors.selected : message.direction === 'inbound' ? colors.surface : colors.raised,
                border: message.direction === 'internal' ? '1px solid' : 'none',
                borderColor: colors.heroBorder,
            }]}>
                <Stack data-testid="inbox-message-meta-flow" sx={layoutSx.inbox.messageMetaGap}>
                    <Stack data-testid="inbox-message-content-flow" sx={layoutSx.inbox.messageContentGap}>
                        <Typography variant="caption" color="text.secondary">
                            {senderLabel}
                        </Typography>
                        {messageText && <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{displayText}</Typography>}
                        {mockConfirmation && <Typography variant="caption" color="text.secondary">Xác nhận mẫu · mã báo giá {mockConfirmation[1]}</Typography>}
                        {message.attachments?.map(attachment => <MessageAttachmentView key={attachment.fileId} attachment={attachment}
                            onReview={onRate ? () => {
                                setTranscript('');
                                note.clearError();
                                setReview({ conversationId: message.conversationId, messageId: message.id, fileId: attachment.fileId, name: attachment.name });
                            } : undefined} />)}
                    </Stack>
                    {message.sourceEvidence.length > 0 && (
                        <Box component="details">
                            <Typography component="summary" variant="body2" color="text.secondary" sx={{ cursor: 'pointer', minHeight: 44, alignContent: 'center' }}>
                                Nguồn tham chiếu ({message.sourceEvidence.length})
                            </Typography>
                            <Stack sx={layoutSx.inbox.messageContentGap}>
                                {message.sourceEvidence.map((reference, index) => (
                                    <Typography key={`${reference.type}:${reference.id}:${index}`} variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                                        {businessLabel(reference.type)} · {reference.id}
                                    </Typography>
                                ))}
                            </Stack>
                        </Box>
                    )}
                    <Stack direction="row" alignItems="center" sx={[layoutSx.inbox.composerActionGap, { flexWrap: 'wrap' }]}>
                        <Typography variant="caption" color="text.secondary">{dateTime(message.createdAt, timezone)} · {businessLabel(message.status, 'message')}</Typography>
                        {onRate && <Button
                            size="small"
                            aria-label={`Đánh giá tin nhắn của ${senderLabel} lúc ${dateTime(message.createdAt, timezone)}: ${messagePreview}`}
                            onClick={() => onRate(message)}
                        >
                            Đánh giá
                        </Button>}
                    </Stack>
                </Stack>
            </Box>
        </Stack>;
    })}
        <EditDialog open={Boolean(review)} title="Duyệt bản chép lời" onClose={() => setReview(null)} busy={note.pending}
            description={review ? 'Tệp nguồn ' + review.name : undefined}
            actions={<MutationButton permission="conversations.reply" variant="contained" busy={note.pending}
                disabled={!transcript.trim() || note.unresolved} onClick={() => void submitReview()}>Lưu bản chép lời nội bộ</MutationButton>}>
            <FormFields>
                <ErrorNotice error={note.error} />
                <TextField label="Bản chép lời đã đối chiếu" multiline minRows={4} value={transcript}
                    onChange={event => setTranscript(limitCodePoints(event.target.value, 10000))} />
            </FormFields>
        </EditDialog>
    </>;
}

function MessageAttachmentView({ attachment, onReview }: { attachment: MessageAttachment; onReview?: () => void }) {
    const { shop, membership } = useScope();
    const [readUrl, setReadUrl] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        let active = true;
        let ownedUrl: string | null = null;
        setReadUrl(null);
        setFailed(false);
        void request('getFile', { path: { shopId: shop.id, fileId: attachment.fileId }, signal: controller.signal })
            .then(response => {
                const result = response.data;
                if (result.status !== 'ready' || !result.readUrl) throw new Error('FILE_NOT_READY');
                if (!active) {
                    revokeObjectUrl(result.readUrl);
                    return;
                }
                ownedUrl = result.readUrl;
                setReadUrl(result.readUrl);
            })
            .catch(() => {
                if (active && !controller.signal.aborted) setFailed(true);
            });
        return () => {
            active = false;
            controller.abort();
            revokeObjectUrl(ownedUrl);
        };
    }, [attachment.fileId, membership.permissionVersion, shop.id]);

    if (failed) return <Typography role="status" variant="caption" color="text.secondary">Không thể đọc tệp này theo quyền hoặc phạm vi hiện tại.</Typography>;
    if (!readUrl) return <Typography role="status" variant="caption" color="text.secondary">Đang tải tệp an toàn…</Typography>;
    if (attachment.mimeType.startsWith('image/')) return <Box component="img" src={readUrl} alt={attachment.name} sx={{ display: 'block', maxWidth: 'min(100%, 360px)', maxHeight: 280, objectFit: 'contain', borderRadius: visualSx.radius.control }} />;
    if (attachment.mimeType.startsWith('audio/')) return <FormFields>
        <audio controls preload="metadata" src={readUrl} aria-label={`Phát ${attachment.name}`} style={{ maxWidth: '100%' }} />
        {onReview && <MutationButton permission="conversations.reply" onClick={onReview}>Duyệt bản chép lời</MutationButton>}
    </FormFields>;
    return <a href={readUrl} download={attachment.name}>{attachment.name} · tải tệp</a>;
}

export function ConversationContextPanel({ conversation, hidden, children, onCreateOrder }: {
    conversation: Conversation;
    hidden: boolean;
    children?: ReactNode;
    onCreateOrder?: () => void;
}) {
    const { shop, session } = useScope();
    const canReadCustomers = useCan('customers.read');
    const canAssign = useCan('conversations.assign');
    const metadata = useApi('getInboxMetadata');
    const assign = useCommand('assignConversation', ['getConversation', 'listConversations']);
    const [assignee, setAssignee] = useState('');
    const assignedName = conversation.assignedUserId === session.user.id
        ? session.user.displayName
        : metadata.data?.data.assignees.find(user => user.userId === conversation.assignedUserId)?.displayName;

    return (
        <Box
            data-testid="inbox-context-panel"
            component="aside"
            aria-label="Bối cảnh khách hàng"
            sx={{ display: hidden ? 'none' : 'flex', flexDirection: 'column', flex: 1, minWidth: 0, minHeight: 0 }}
        >
            <Box data-testid="inbox-context-content" role="region" aria-label="Chi tiết khách hàng" tabIndex={0}
                sx={[layoutSx.inbox.contextInset, { minHeight: 0, overflowY: 'auto' }]}>
                <Typography component="h3" variant="h6" sx={[layoutSx.surface.sectionBefore, { overflowWrap: 'anywhere' }]}>{conversation.displayName}</Typography>
                <DetailLine label="Trạng thái"><Status value={conversation.status} /></DetailLine>
                <DetailLine label="Kênh">
                    {metadata.data?.data.channels.find(channel => channel.id === conversation.channelId)?.displayName || conversation.channelId}
                </DetailLine>
                <DetailLine label="Người phụ trách">
                    {conversation.assignedUserId ? assignedName || 'Chưa xác định tên nhân viên' : 'Chưa phân công'}
                </DetailLine>
                <ActionGroup density="comfortable" flexWrap="wrap" alignItems="center">
                    {canReadCustomers
                        ? <RouteLink to={`/s/${shop.id}/customers/${conversation.customerId}`}>Hồ sơ khách</RouteLink>
                        : <Typography variant="caption" color="text.secondary">Thông tin khách bị ẩn theo quyền hiện tại.</Typography>}
                    {onCreateOrder && <Button onClick={onCreateOrder}>Tạo đơn từ hội thoại</Button>}
                </ActionGroup>
                {canAssign && <FormFields density="compact">
                    <Divider />
                    <TextField label="Giao cho nhân viên" select fullWidth size="small" value={assignee} SelectProps={{ displayEmpty: true }} onChange={event => setAssignee(event.target.value)}>
                        <MenuItem value="">Chọn nhân viên</MenuItem>
                        {metadata.data?.data.assignees.map(user => <MenuItem key={user.userId} value={user.userId}>{user.displayName}</MenuItem>)}
                    </TextField>
                    <ActionGroup>
                        <MutationButton
                            permission="conversations.assign"
                            disabled={!assignee}
                            busy={assign.pending}
                            onClick={() => {
                                void assign.execute({
                                    path: { conversationId: conversation.id },
                                    body: { userId: assignee, expectedVersion: conversation.version },
                                }).catch(() => undefined);
                            }}
                        >
                            Phân công
                        </MutationButton>
                    </ActionGroup>
                    <ErrorNotice error={assign.error} />
                </FormFields>}
                {children}
                <SurfaceContent beforeGap="surface">
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>Mã hội thoại · {conversation.id}</Typography>
                </SurfaceContent>
            </Box>
        </Box>
    );
}
