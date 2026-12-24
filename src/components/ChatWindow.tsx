import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Lock,
  Loader2,
  MoreVertical,
  Palette,
  Paperclip,
  Pin,
  Reply,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { CHAT_THEMES, MAX_UPLOAD_BYTES, type SparkThemeId } from '../lib/constants';
import type { Conversation, LocalMessage, PresenceRecord } from '../lib/types';
import {
  cn,
  formatBytes,
  formatLastSeen,
  formatMessageTime,
  groupMessages,
  isPresenceOnline,
  normalizeEmail,
} from '../lib/utils';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { prepareUploadAttachment, type PreparedAttachment } from '../services/relay';
import { Avatar } from './Avatar';
import { SnapCaptureModal } from './SnapCaptureModal';
import { StatusTicks } from './StatusTicks';

type MediaDrawerTab = 'photos' | 'videos' | 'files';

type PendingAttachment = {
  id: string;
  file: File;
  previewUrl: string;
};

function hasStoredMedia(msg: LocalMessage): boolean {
  return Boolean(
    msg.mediaUrl ||
      msg.mediaDataUrl ||
      msg.mediaBlobKey ||
      msg.fileDataUrl ||
      msg.fileBlobKey ||
      msg.storageKey
  );
}

interface ChatWindowProps {
  conversation: Conversation | null;
  messages: LocalMessage[];
  myEmail: string;
  peerPresence?: PresenceRecord;
  isOnline: boolean;
  chatTheme: SparkThemeId;
  onChangeChatTheme: (theme: SparkThemeId) => void;
  onBack: () => void;
  onSendText: (text: string, replyTo?: LocalMessage | null) => Promise<void>;
  onSendSnap: (params: {
    dataUrl: string;
    caption?: string;
    viewOnce: boolean;
  }) => Promise<void>;
  onSendAttachment: (attachment: PreparedAttachment) => Promise<void>;
  onTogglePin: (message: LocalMessage | null) => Promise<void>;
  onOpenSnap: (messageId: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onDeleteConversation: (conversationId: string) => Promise<void>;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'warning' | 'danger') => void;
}

function MessageMediaImage({
  msg,
  onClick,
}: {
  msg: LocalMessage;
  onClick: () => void;
}) {
  const src = useResolvedMediaUrl(
    msg.mediaUrl || msg.mediaDataUrl,
    msg.mediaBlobKey,
    msg.storageKey,
    msg.storageProvider
  );
  if (!src) {
    return (
      <div className="flex h-36 w-52 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-black/30 text-xs text-[var(--text-muted)]">
        <ImageIcon className="mr-1.5 h-4 w-4" />
        {msg.fileName || 'Photo'}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="block overflow-hidden rounded-lg border border-[var(--border-subtle)]"
    >
      <img
        src={src}
        alt={msg.text || msg.fileName || 'Photo'}
        className="max-h-64 w-56 max-w-full object-cover transition-transform hover:scale-[1.02]"
      />
    </button>
  );
}

function MessageMediaVideo({ msg }: { msg: LocalMessage }) {
  const src = useResolvedMediaUrl(
    msg.mediaUrl || msg.mediaDataUrl,
    msg.mediaBlobKey,
    msg.storageKey,
    msg.storageProvider
  );
  if (!src) {
    return (
      <div className="flex min-w-[200px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-black/30 px-3 py-2.5 text-xs text-[var(--text-muted)]">
        <Film className="h-4 w-4 shrink-0" />
        <span className="truncate">{msg.fileName || 'Video'}</span>
        {msg.fileSize ? <span className="shrink-0">{formatBytes(msg.fileSize)}</span> : null}
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-black">
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        className="max-h-64 w-64 max-w-full"
      />
      {msg.fileName && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1 text-[10.5px] text-[var(--text-muted)]">
          <span className="truncate">{msg.fileName}</span>
          {msg.fileSize ? <span className="shrink-0">{formatBytes(msg.fileSize)}</span> : null}
        </div>
      )}
    </div>
  );
}

function MessageFileCard({ msg }: { msg: LocalMessage }) {
  const src = useResolvedMediaUrl(msg.fileDataUrl, msg.fileBlobKey, msg.storageKey, msg.storageProvider);
  const ext = msg.fileName?.split('.').pop()?.toUpperCase() || 'FILE';
  return (
    <a
      href={src || undefined}
      download={src ? msg.fileName || 'file' : undefined}
      onClick={(e) => {
        if (!src) e.preventDefault();
      }}
      className={cn(
        'flex min-w-[200px] max-w-full items-center gap-2.5 rounded-lg bg-black/25 px-2.5 py-2 transition-colors',
        src ? 'hover:bg-black/35' : 'opacity-70'
      )}
    >
      <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg bg-black/30 text-[0.58rem] font-bold">
        <FileText className="h-4 w-4" />
        <span>{ext.slice(0, 4)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.82rem] font-medium">{msg.fileName || 'Document'}</p>
        <p className="text-[0.68rem] opacity-75">
          {msg.fileSize ? formatBytes(msg.fileSize) : ext}
          {!src ? ' · Local only' : ''}
        </p>
      </div>
      {src && <Download className="h-4 w-4 shrink-0 opacity-80" />}
    </a>
  );
}

function MediaDrawerPhotoTile({
  msg,
  onPreview,
}: {
  msg: LocalMessage;
  onPreview: (url: string, msg: LocalMessage) => void;
}) {
  const src = useResolvedMediaUrl(
    msg.mediaUrl || msg.mediaDataUrl,
    msg.mediaBlobKey,
    msg.storageKey,
    msg.storageProvider
  );
  if (!src) return null;
  return (
    <button
      type="button"
      onClick={() => onPreview(src, msg)}
      className="aspect-square overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]"
    >
      <img src={src} alt={msg.fileName || 'Photo'} className="h-full w-full object-cover" />
    </button>
  );
}

function MediaDrawerVideoItem({ msg }: { msg: LocalMessage }) {
  const src = useResolvedMediaUrl(
    msg.mediaUrl || msg.mediaDataUrl,
    msg.mediaBlobKey,
    msg.storageKey,
    msg.storageProvider
  );
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
      {src ? (
        <video src={src} controls playsInline preload="metadata" className="max-h-48 w-full bg-black" />
      ) : (
        <div className="flex h-20 items-center justify-center text-xs text-[var(--text-muted)]">
          <Film className="mr-1.5 h-4 w-4" />
          Video unavailable locally
        </div>
      )}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
        <span className="truncate font-medium text-[var(--text-primary)]">
          {msg.fileName || 'Video'}
        </span>
        <span className="shrink-0">{msg.fileSize ? formatBytes(msg.fileSize) : ''}</span>
      </div>
    </div>
  );
}

function MediaDrawerFileItem({ msg }: { msg: LocalMessage }) {
  const src = useResolvedMediaUrl(msg.fileDataUrl, msg.fileBlobKey, msg.storageKey, msg.storageProvider);
  const ext = msg.fileName?.split('.').pop()?.toUpperCase() || 'FILE';
  return (
    <a
      href={src || undefined}
      download={src ? msg.fileName || 'file' : undefined}
      onClick={(e) => {
        if (!src) e.preventDefault();
      }}
      className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-2 text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
    >
      <div className="flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-lg bg-[var(--bg-surface-hover)] text-[9px] font-bold text-[var(--accent-2)]">
        {ext.slice(0, 4)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-medium">{msg.fileName || 'Document'}</p>
        <p className="text-[10.5px] text-[var(--text-muted)]">
          {msg.fileSize ? formatBytes(msg.fileSize) : 'File'}
        </p>
      </div>
      {src && <Download className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />}
    </a>
  );
}

function FullscreenSnapViewer({
  msg,
  overrideUrl,
  onClose,
}: {
  msg: LocalMessage;
  overrideUrl?: string;
  onClose: () => void;
}) {
  const resolved = useResolvedMediaUrl(
    overrideUrl || msg.mediaUrl || msg.mediaDataUrl,
    msg.mediaBlobKey,
    msg.storageKey,
    msg.storageProvider
  );
  if (!resolved) return null;
  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/95 p-4"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 rounded-full bg-[#18181b] p-2 text-white"
        aria-label="Close preview"
      >
        <X className="h-5 w-5" />
      </button>
      <div className="max-h-[88vh] max-w-lg overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <img
          src={resolved}
          alt={msg.text || msg.fileName || 'Photo'}
          className="max-h-[76vh] w-full object-contain"
        />
        {(msg.text || msg.viewOnce) && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-[0.85rem]">
            <span className="text-[var(--text-primary)]">{msg.text || msg.fileName || 'Photo'}</span>
            {msg.viewOnce && (
              <span className="shrink-0 text-xs text-[var(--text-muted)]">View once</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatWindow({
  conversation,
  messages,
  myEmail,
  peerPresence,
  isOnline,
  chatTheme,
  onChangeChatTheme,
  onBack,
  onSendText,
  onSendSnap,
  onSendAttachment,
  onTogglePin,
  onOpenSnap,
  onDeleteMessage,
  onDeleteConversation,
  onToast,
}: ChatWindowProps) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<LocalMessage | null>(null);
  const [showSnapModal, setShowSnapModal] = useState(false);
  const [viewingSnap, setViewingSnap] = useState<{ msg: LocalMessage; url?: string } | null>(null);
  const [showMediaDrawer, setShowMediaDrawer] = useState(false);
  const [mediaTab, setMediaTab] = useState<MediaDrawerTab>('photos');
  const [menuOpen, setMenuOpen] = useState(false);
  const [themesSubmenuOpen, setThemesSubmenuOpen] = useState(false);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [uploadState, setUploadState] = useState<{ label: string; progress: number } | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isSending, setIsSending] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const uploadCancelRef = useRef<AbortController | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  const me = normalizeEmail(myEmail);
  const grouped = useMemo(() => groupMessages(messages), [messages]);
  const canSend = Boolean(draft.trim()) || pendingAttachments.length > 0;

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current = [];
    };
  }, []);

  const photoItems = useMemo(
    () =>
      messages.filter((m) => {
        if (m.type !== 'snap') return false;
        const isMine = normalizeEmail(m.senderEmail) === me;
        const isExpiredViewOnce = Boolean(m.viewOnce && m.viewedAt && !isMine);
        return !isExpiredViewOnce && hasStoredMedia(m);
      }),
    [messages, me]
  );

  const videoItems = useMemo(
    () =>
      messages.filter(
        (m) => m.type === 'video' && hasStoredMedia(m)
      ),
    [messages]
  );

  const fileItems = useMemo(
    () => messages.filter((m) => m.type === 'file' && hasStoredMedia(m)),
    [messages]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation?.id]);

  useEffect(() => {
    setMenuOpen(false);
    setThemesSubmenuOpen(false);
    setAttachmentMenuOpen(false);
    setReplyTo(null);
    setDraft('');
    setShowMediaDrawer(false);
  }, [conversation?.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setThemesSubmenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  if (!conversation) {
    return (
      <div className="themed-surface hidden h-full min-w-0 flex-1 flex-col items-center justify-center bg-[var(--bg-app)] px-6 text-center md:flex">
        <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <Send className="h-7 w-7 text-[var(--accent-2)]" strokeWidth={1.7} />
        </div>
        <h2 className="text-[1.2rem] font-semibold text-[var(--text-primary)]">Your messages</h2>
        <p className="mt-1 max-w-xs text-[0.875rem] text-[var(--text-muted)]">
          Select a conversation, channel, or Saved Messages to begin.
        </p>
      </div>
    );
  }

  const isSaved = Boolean(conversation.isSavedMessages);
  const online = !isSaved && isPresenceOnline(peerPresence);

  const addPendingFiles = (files: File[]) => {
    if (isSending) {
      onToast('Please wait for the current upload to finish.', 'warning');
      return;
    }

    const valid = files.filter((file) => file.size <= MAX_UPLOAD_BYTES);
    if (valid.length === 0) {
      onToast('All selected files exceed the 250 MB limit.', 'warning');
      return;
    }
    if (valid.length !== files.length) {
      onToast(
        `Skipped ${files.length - valid.length} file(s) over the 250 MB limit.`,
        'warning'
      );
    }

    const additions = valid.map((file) => {
      const id = `${Date.now()}-${file.name}-${file.size}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      return { id, file, previewUrl };
    });

    setPendingAttachments((prev) => [...prev, ...additions]);
  };

  const removePendingAttachment = (id: string) => {
    const item = pendingAttachments.find((p) => p.id === id);
    if (!item) return;
    previewUrlsRef.current = previewUrlsRef.current.filter(
      (url) => url !== item.previewUrl
    );
    URL.revokeObjectURL(item.previewUrl);
    setPendingAttachments((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSend = async () => {
    if (isSending) return;
    const clean = draft.trim();
    if (!clean && pendingAttachments.length === 0) return;

    setIsSending(true);
    setDraft('');
    const currentReply = replyTo;
    setReplyTo(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    const attachments = pendingAttachments;
    let textSent = false;

    try {
      if (clean) {
        try {
          await onSendText(clean, currentReply);
          textSent = true;
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Could not send message', 'warning');
        }
      }

      if (clean && !textSent) return;
      if (attachments.length === 0) return;

      const controller = new AbortController();
      uploadCancelRef.current = controller;

      try {
        for (const item of attachments) {
          if (controller.signal.aborted) break;
          setUploadState({ label: item.file.name, progress: 8 });
          const prepared = await prepareUploadAttachment(
            item.file,
            (pct) => setUploadState({ label: item.file.name, progress: pct }),
            conversation.id,
            controller.signal
          );
          await onSendAttachment(prepared);
          removePendingAttachment(item.id);
        }
        onToast(
          attachments.length === 1
            ? `Sent ${attachments[0].file.name}`
            : `Sent ${attachments.length} files`,
          'success'
        );
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          onToast('Upload cancelled.', 'neutral');
        } else {
          onToast(err instanceof Error ? err.message : 'Could not send file', 'warning');
        }
      } finally {
        uploadCancelRef.current = null;
        window.setTimeout(() => setUploadState(null), 350);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleCopy = async (msg: LocalMessage) => {
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      onToast('Copied to clipboard');
    } catch {
      onToast('Copy failed', 'warning');
    }
  };

  const handleOpenSnapViewer = (msg: LocalMessage, url?: string) => {
    if (msg.viewOnce && msg.viewedAt && normalizeEmail(msg.senderEmail) !== me) return;
    setViewingSnap({ msg, url });
  };

  const closeSnapViewer = () => {
    if (
      viewingSnap &&
      normalizeEmail(viewingSnap.msg.senderEmail) !== me &&
      !viewingSnap.msg.viewedAt
    ) {
      void onOpenSnap(viewingSnap.msg.id);
    }
    setViewingSnap(null);
  };

  return (
    <div className="themed-surface flex h-full w-full min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)]">
      {/* Chat Header */}
      <header className="themed-surface relative z-20 flex h-[56px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pt-safe md:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] md:hidden"
            aria-label="Back to chats"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {isSaved ? (
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
              style={{ background: 'var(--accent-gradient)' }}
            >
              <Bookmark className="h-4.5 w-4.5" />
            </div>
          ) : (
            <Avatar
              name={peerPresence?.displayName || conversation.peerDisplayName}
              color={conversation.peerAvatarColor}
              src={peerPresence?.avatarUrl || conversation.peerAvatarUrl}
              size="sm"
              online={online}
            />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[clamp(0.9rem,1.2vw,1rem)] font-semibold text-[var(--text-primary)]">
                {isSaved
                  ? 'Saved Messages'
                  : peerPresence?.displayName || conversation.peerDisplayName}
              </h2>
              {!isSaved && peerPresence?.nameTag && (
                <span className="max-w-[80px] shrink-0 truncate rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-2)]">
                  {peerPresence.nameTag}
                </span>
              )}
            </div>
            <p
              className={cn(
                'truncate text-[0.72rem]',
                online ? 'text-[var(--accent-2)]' : 'text-[var(--text-muted)]'
              )}
            >
              {isSaved
                ? 'Personal notes, photos & files'
                : `${peerPresence?.username ? `@${peerPresence.username} · ` : ''}${formatLastSeen(peerPresence)}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSnapModal(true)}
            className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            title="Camera"
            aria-label="Open camera"
          >
            <Camera className="h-4.5 w-4.5" />
          </button>

          {/* Three-Dots Menu: Per-Chat Themes Dropdown & Media Drawer */}
          <div className="relative" ref={menuContainerRef}>
            <button
              type="button"
              onClick={() => {
                setMenuOpen((o) => !o);
                setThemesSubmenuOpen(false);
              }}
              className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              aria-label="Chat options"
            >
              <MoreVertical className="h-4.5 w-4.5" />
            </button>

            {menuOpen && (
              <div className="absolute top-11 right-0 z-40 w-56 rounded-2xl border border-[var(--border-subtle)] bg-[#141418] p-1.5 shadow-2xl shadow-black/60">
                {/* Themes submenu trigger */}
                <button
                  type="button"
                  onClick={() => setThemesSubmenuOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[0.84rem] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <Palette className="h-4 w-4 text-[var(--accent-2)]" />
                    Themes
                  </span>
                  <ChevronRight
                    className={cn(
                      'h-4 w-4 text-[var(--text-muted)] transition-transform',
                      themesSubmenuOpen && 'rotate-90'
                    )}
                  />
                </button>

                {themesSubmenuOpen && (
                  <div className="my-1 space-y-0.5 rounded-xl border border-[var(--border-subtle)] bg-black/40 p-1">
                    {CHAT_THEMES.map((theme) => {
                      const active = chatTheme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => {
                            onChangeChatTheme(theme.id);
                            onToast(`Theme set to ${theme.label}`);
                            setMenuOpen(false);
                            setThemesSubmenuOpen(false);
                          }}
                          className={cn(
                            'flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[0.8rem] font-medium transition-colors',
                            active
                              ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]'
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                              style={{ background: theme.swatch }}
                            />
                            <span className="truncate whitespace-nowrap">{theme.label}</span>
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Media tab option */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setThemesSubmenuOpen(false);
                    setShowMediaDrawer(true);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[0.84rem] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <ImageIcon className="h-4 w-4 text-[var(--accent-2)]" />
                    Media
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                    {photoItems.length + videoItems.length + fileItems.length}
                  </span>
                </button>

                <div className="my-1 h-px bg-[var(--border-subtle)]" />

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void onDeleteConversation(conversation.id);
                  }}
                  className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-[0.84rem] text-[#FCA5A5] transition-colors hover:bg-[#291216]"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  Delete chat locally
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Pinned Message Banner */}
      {conversation.pinnedMessagePreview && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1.5 text-[0.78rem]">
          <div className="flex min-w-0 items-center gap-2">
            <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />
            <span className="truncate text-[var(--text-primary)]">
              {conversation.pinnedMessagePreview}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void onTogglePin(null)}
            className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Unpin message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Offline Banner */}
      {!isOnline && (
        <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1.5 text-center text-xs text-[#FCD34D]">
          Offline — outgoing messages are queued locally and sync when reconnected.
        </div>
      )}

      {/* Message Canvas + Right-Side Media Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] px-3 py-4 md:px-6">
          {grouped.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 text-[0.84rem] text-[var(--text-muted)]">
                {isSaved
                  ? 'Drop notes, photos, videos, or documents here.'
                  : `Send a message to ${conversation.peerDisplayName} to get started.`}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col">
              {grouped.map((row) => {
                if (row.type === 'day') {
                  return (
                    <div key={row.key} className="my-3.5 flex justify-center">
                      <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[0.7rem] font-medium text-[var(--text-muted)]">
                        {row.label}
                      </span>
                    </div>
                  );
                }

                const msg = row.message!;
                const isMine = normalizeEmail(msg.senderEmail) === me;
                const snapExpired =
                  msg.type === 'snap' && msg.viewOnce && Boolean(msg.viewedAt) && !isMine;

                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'animate-msg-in group flex items-end gap-1.5',
                      isMine ? 'justify-end' : 'justify-start',
                      row.isFirstInGroup ? 'mt-2.5' : 'mt-0.5'
                    )}
                  >
                    {isMine && (
                      <div className="mb-1 hidden items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                        <button
                          type="button"
                          onClick={() => void onTogglePin(msg)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--accent-2)]"
                          title="Pin message"
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        {msg.text && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg)}
                            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            title="Copy text"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReplyTo(msg)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          title="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteMessage(msg.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[#FCA5A5]"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {!isMine && (
                      <Avatar
                        name={peerPresence?.displayName || conversation.peerDisplayName}
                        color={conversation.peerAvatarColor}
                        src={peerPresence?.avatarUrl || conversation.peerAvatarUrl}
                        size="xs"
                        className="mb-1 h-[26px] w-[26px]"
                      />
                    )}

                    <div
                      className={cn(
                        'max-w-[75%] px-3 py-2 text-[0.92rem] md:max-w-[65%]',
                        isMine ? 'rounded-2xl rounded-br-sm' : 'rounded-2xl rounded-bl-sm'
                      )}
                      style={
                        isMine
                          ? {
                              background: 'var(--accent-gradient)',
                              boxShadow: 'var(--accent-glow)',
                              color: '#ffffff',
                            }
                          : {
                              background: 'var(--bubble-in)',
                              color: 'var(--text-primary)',
                            }
                      }
                    >
                      {msg.replyPreview && (
                        <div className="mb-1.5 rounded-md border-l-2 border-white/60 bg-black/25 px-2.5 py-1 text-[0.74rem] opacity-85">
                          {msg.replyPreview}
                        </div>
                      )}

                      {msg.type === 'snap' ? (
                        <div className="space-y-1">
                          {snapExpired ? (
                            <div className="flex items-center gap-2 rounded-lg bg-black/25 px-3 py-2 text-[0.8rem] opacity-80">
                              <Eye className="h-4 w-4" />
                              <span>Snap opened</span>
                            </div>
                          ) : msg.viewOnce && !isMine ? (
                            <button
                              type="button"
                              onClick={() => handleOpenSnapViewer(msg)}
                              className="flex w-48 items-center justify-between gap-3 rounded-lg bg-black/25 px-3 py-2.5 text-left"
                            >
                              <span className="flex items-center gap-2 text-[0.82rem] font-semibold">
                                <Camera className="h-4 w-4" />
                                Tap to view
                              </span>
                              <span className="text-[0.7rem] opacity-75">1x</span>
                            </button>
                          ) : (
                            <MessageMediaImage
                              msg={msg}
                              onClick={() => handleOpenSnapViewer(msg)}
                            />
                          )}
                          {msg.text && <p className="text-[0.88rem] leading-snug">{msg.text}</p>}
                        </div>
                      ) : msg.type === 'video' ? (
                        <div className="space-y-1">
                          <MessageMediaVideo msg={msg} />
                          {msg.text && <p className="text-[0.88rem] leading-snug">{msg.text}</p>}
                        </div>
                      ) : msg.type === 'file' ? (
                        <MessageFileCard msg={msg} />
                      ) : msg.text?.startsWith('https://media.giphy.com/') ? (
                        <img
                          src={msg.text}
                          alt="GIF"
                          className="max-h-64 w-56 max-w-full rounded-lg object-cover"
                        />
                      ) : (
                        <p className="leading-[1.38] break-words whitespace-pre-wrap">{msg.text}</p>
                      )}

                      <div
                        className={cn(
                          'mt-0.5 flex items-center justify-end gap-1 text-[10.5px] tabular-nums',
                          isMine ? 'text-white/80' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <span>{formatMessageTime(msg.createdAt)}</span>
                        {isMine && <StatusTicks status={msg.status} />}
                      </div>
                    </div>

                    {!isMine && (
                      <div className="mb-1 hidden items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                        <button
                          type="button"
                          onClick={() => setReplyTo(msg)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          title="Reply"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onTogglePin(msg)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--accent-2)]"
                          title="Pin"
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        {msg.text && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg)}
                            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            title="Copy"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteMessage(msg.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[#FCA5A5]"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Media Drawer (Photos / Videos / Files) */}
        {showMediaDrawer && (
          <aside className="themed-surface absolute inset-y-0 right-0 z-30 flex w-full max-w-[320px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl shadow-black/50 sm:static sm:w-[290px] sm:shrink-0 sm:shadow-none">
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-3">
              <h3 className="text-[0.9rem] font-bold text-[var(--text-primary)]">Media</h3>
              <button
                type="button"
                onClick={() => setShowMediaDrawer(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                aria-label="Close media drawer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-[var(--border-subtle)] p-2">
              {(
                [
                  { id: 'photos', label: 'Photos', count: photoItems.length },
                  { id: 'videos', label: 'Videos', count: videoItems.length },
                  { id: 'files', label: 'Files', count: fileItems.length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMediaTab(tab.id)}
                  className={cn(
                    'whitespace-nowrap rounded-lg px-2 py-1.5 text-[11.5px] font-semibold transition-colors',
                    mediaTab === tab.id
                      ? 'bg-[var(--bg-surface-hover)] text-[var(--accent-2)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {mediaTab === 'photos' &&
                (photoItems.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No photos shared in this chat yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {photoItems.map((item) => (
                      <MediaDrawerPhotoTile
                        key={item.id}
                        msg={item}
                        onPreview={(url, msg) => handleOpenSnapViewer(msg, url)}
                      />
                    ))}
                  </div>
                ))}

              {mediaTab === 'videos' &&
                (videoItems.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No videos shared in this chat yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {videoItems.map((item) => (
                      <MediaDrawerVideoItem key={item.id} msg={item} />
                    ))}
                  </div>
                ))}

              {mediaTab === 'files' &&
                (fileItems.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No files shared in this chat yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {fileItems.map((item) => (
                      <MediaDrawerFileItem key={item.id} msg={item} />
                    ))}
                  </div>
                ))}
            </div>
          </aside>
        )}
      </div>

      {/* Composer */}
      <footer className="themed-surface shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 pb-safe">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.zip,.rar,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.json,.md"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length > 0) addPendingFiles(files);
          }}
        />
        <input
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length > 0) addPendingFiles(files);
          }}
        />

        <div className="mx-auto max-w-3xl">
          {pendingAttachments.length > 0 && (
            <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
              {pendingAttachments.map((item) => (
                <div
                  key={item.id}
                  title={`${item.file.name} (${formatBytes(item.file.size)})`}
                  className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]"
                >
                  {item.file.type.startsWith('image/') ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-center">
                      <FileText className="h-4 w-4 text-[var(--accent-2)]" />
                      <span className="truncate text-[9px] text-[var(--text-muted)]">
                        {formatBytes(item.file.size)}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removePendingAttachment(item.id)}
                    disabled={isSending}
                    className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black disabled:opacity-40"
                    aria-label={`Remove ${item.file.name}`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Upload Progress Bar */}
          {uploadState && (
            <div className="mb-2 space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2">
<div className="flex items-center justify-between gap-2 text-[11.5px]">
              <span className="truncate text-[var(--text-primary)]">
                Preparing {uploadState.label}…
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular-nums text-[var(--accent-2)]">
                  {uploadState.progress}%
                </span>
                <button
                  type="button"
                  onClick={() => uploadCancelRef.current?.abort()}
                  className="rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
              </div>
            </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${uploadState.progress}%`,
                    background: 'var(--accent-gradient)',
                  }}
                />
              </div>
            </div>
          )}

          {replyTo && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-1.5">
              <div className="min-w-0 border-l-2 border-[var(--accent-2)] pl-2">
                <p className="text-[0.7rem] font-semibold text-[var(--accent-2)]">
                  Replying to{' '}
                  {normalizeEmail(replyTo.senderEmail) === me
                    ? 'yourself'
                    : conversation.peerDisplayName}
                </p>
                <p className="truncate text-[0.8rem] text-[var(--text-primary)]">
                  {replyTo.type === 'snap'
                    ? 'Photo'
                    : replyTo.type === 'video'
                      ? 'Video'
                      : replyTo.type === 'file'
                        ? replyTo.fileName
                        : replyTo.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setAttachmentMenuOpen((open) => !open)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                title="Attach (up to 250 MB)"
                aria-label="Attachment menu"
              >
                <Paperclip className="h-4.5 w-4.5" />
              </button>
              {attachmentMenuOpen && (
                <div className="absolute bottom-11 left-0 z-40 w-48 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#141418] p-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      mediaInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.84rem] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <ImageIcon className="h-4 w-4 text-[var(--accent-2)]" />
                    Photo or Video
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.84rem] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <FileText className="h-4 w-4 text-[var(--accent-2)]" />
                    File (up to 250 MB)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      setShowSnapModal(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.84rem] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <Camera className="h-4 w-4 text-[var(--accent-2)]" />
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentMenuOpen(false);
                      setGifPickerOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.84rem] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <Film className="h-4 w-4 text-[var(--accent-2)]" />
                    GIF
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSnapModal(true)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              title="Open camera"
              aria-label="Open camera"
            >
              <Camera className="h-4.5 w-4.5" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(e.target.scrollHeight, 108)}px`;
              }}
              onKeyDown={handleKeyDown}
              placeholder={isSaved ? 'Save a note…' : 'Type a message'}
              className="max-h-[108px] min-h-[34px] flex-1 resize-none border-0 bg-transparent px-2 py-1.5 text-[0.9rem] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />

            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={isSending || (!draft.trim() && pendingAttachments.length === 0)}
              aria-busy={isSending}
              aria-label={isSending ? 'Sending message' : 'Send message'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              style={{
                background: canSend ? 'var(--accent-gradient)' : 'var(--bg-surface-hover)',
                boxShadow: canSend ? 'var(--accent-glow)' : 'none',
              }}
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>

          <p className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5" />
            End-to-End Encrypted
          </p>
        </div>
      </footer>

      {gifPickerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setGifPickerOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold text-[var(--text-primary)]">Choose a GIF</h3>
              <button
                type="button"
                onClick={() => setGifPickerOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close GIF picker"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                'https://media.giphy.com/media/26FLdmIp6wJr91JAI/giphy.gif',
                'https://media.giphy.com/media/l0HlBO7eyXzSZkJri/giphy.gif',
                'https://media.giphy.com/media/3o6Zt6KHxJTbXCnSvu/giphy.gif',
                'https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif',
                'https://media.giphy.com/media/GeimqsH0TLDt4tScGw/giphy.gif',
                'https://media.giphy.com/media/xT9IgG50Fb7Mi0prBC/giphy.gif',
              ].map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => {
                    void onSendText(url);
                    setGifPickerOpen(false);
                  }}
                  className="aspect-square overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]"
                >
                  <img src={url} alt="Animated GIF" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showSnapModal && (
        <SnapCaptureModal
          peerName={conversation.peerDisplayName}
          onClose={() => setShowSnapModal(false)}
          onSendSnap={onSendSnap}
        />
      )}

      {viewingSnap && (
        <FullscreenSnapViewer
          msg={viewingSnap.msg}
          overrideUrl={viewingSnap.url}
          onClose={closeSnapViewer}
        />
      )}
    </div>
  );
}
