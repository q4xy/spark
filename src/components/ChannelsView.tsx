import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Film,
  FolderOpen,
  Hash,
  ImagePlus,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { MAX_UPLOAD_BYTES } from '../lib/constants';
import type { ChannelInfo, ChannelMessage } from '../lib/types';
import { cn, formatBytes, formatMessageTime, normalizeEmail } from '../lib/utils';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import {
  createChannel,
  deleteChannelMessage,
  sendChannelMessage,
  subscribeChannelMessages,
  subscribeChannels,
} from '../services/channels';
import { prepareUploadAttachment } from '../services/relay';
import { Avatar } from './Avatar';

function ChannelMediaImage({ msg }: { msg: ChannelMessage }) {
  const src = useResolvedMediaUrl(msg.mediaDataUrl, msg.mediaBlobKey, msg.storageKey, msg.storageProvider);
  if (!src) return null;
  return (
    <img
      src={src}
      alt={msg.fileName || 'Photo'}
      className="mt-1 max-h-64 rounded-lg border border-[var(--border-subtle)] object-cover"
    />
  );
}

function ChannelMediaVideo({ msg }: { msg: ChannelMessage }) {
  const src = useResolvedMediaUrl(msg.mediaDataUrl, msg.mediaBlobKey, msg.storageKey, msg.storageProvider);
  if (!src) {
    return (
      <div className="mt-1 flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-xs text-[var(--text-muted)]">
        <Film className="h-4 w-4" />
        <span className="truncate">{msg.fileName || 'Video'}</span>
      </div>
    );
  }
  return (
    <video
      src={src}
      controls
      playsInline
      preload="metadata"
      className="mt-1 max-h-64 w-full max-w-sm rounded-lg border border-[var(--border-subtle)] bg-black"
    />
  );
}

function ChannelFileCard({ msg }: { msg: ChannelMessage }) {
  const src = useResolvedMediaUrl(msg.fileDataUrl, msg.fileBlobKey, msg.storageKey, msg.storageProvider);
  return (
    <a
      href={src || undefined}
      download={src ? msg.fileName || 'file' : undefined}
      onClick={(e) => {
        if (!src) e.preventDefault();
      }}
      className="mt-1 flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2.5 hover:bg-[var(--bg-surface-hover)]"
    >
      <FileText className="h-5 w-5 shrink-0 text-[var(--accent-2)]" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.84rem] font-medium text-[var(--text-primary)]">
          {msg.fileName}
        </p>
        <p className="text-[0.7rem] text-[var(--text-muted)]">
          {msg.fileSize ? formatBytes(msg.fileSize) : 'Document'}
        </p>
      </div>
      {src && <Download className="h-4 w-4 text-[var(--text-muted)]" />}
    </a>
  );
}

interface ChannelsTabListProps {
  activeChannelId: string | null;
  onSelectChannel: (channel: ChannelInfo) => void;
  myEmail: string;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'warning' | 'danger') => void;
}

export function ChannelsTabList({
  activeChannelId,
  onSelectChannel,
  myEmail,
  onToast,
}: ChannelsTabListProps) {
  const [channels, setChannels] = useState<ChannelInfo[]>([]);
  const [expanded, setExpanded] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');

  useEffect(() => subscribeChannels((list) => setChannels(list)), []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const ch = await createChannel(name, topic, myEmail);
      setName('');
      setTopic('');
      setCreating(false);
      onSelectChannel(ch);
      onToast(`Created #${ch.name}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not create channel', 'warning');
    }
  };

  return (
    <div className="themed-surface flex h-full flex-col overflow-hidden bg-[var(--bg-surface)]">
      <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 pt-safe">
        <div className="min-w-0">
          <h1 className="truncate text-[1.1rem] font-bold text-[var(--text-primary)]">Channels</h1>
          <p className="truncate text-[0.7rem] text-[var(--text-muted)]">Group rooms & files</p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          title="Create channel"
          aria-label="Create channel"
        >
          <Plus className="h-5 w-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        {creating && (
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="mx-1 mb-3 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="channel-name"
              maxLength={24}
              className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[0.82rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
            />
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Short topic (optional)"
              maxLength={80}
              className="h-8.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[0.78rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded-lg px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg px-3 py-1 text-xs font-semibold text-white"
                style={{ background: 'var(--accent-gradient)' }}
              >
                Create
              </button>
            </div>
          </form>
        )}

        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="flex w-full items-center gap-1 px-2 py-1.5 text-[0.72rem] font-semibold tracking-wider text-[var(--text-muted)] uppercase hover:text-[var(--text-primary)]"
        >
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          Text Channels
        </button>

        {expanded && (
          <ul className="mt-1 space-y-0.5">
            {channels.map((ch) => {
              const active = activeChannelId === ch.id;
              return (
                <li key={ch.id}>
                  <button
                    type="button"
                    onClick={() => onSelectChannel(ch)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors',
                      active
                        ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]'
                    )}
                  >
                    <Hash className="h-4 w-4 shrink-0 text-[var(--accent-2)]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.9rem] font-medium">{ch.name}</p>
                      <p className="truncate text-[0.7rem] text-[var(--text-muted)]">{ch.topic}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

interface ChannelChatViewProps {
  channel: ChannelInfo;
  myUid: string;
  myEmail: string;
  myDisplayName: string;
  myUsername: string;
  myAvatarColor: string;
  myAvatarUrl?: string;
  isSandbox: boolean;
  onBack: () => void;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'warning' | 'danger') => void;
}

export function ChannelChatView({
  channel,
  myUid,
  myEmail,
  myDisplayName,
  myUsername,
  myAvatarColor,
  myAvatarUrl,
  isSandbox,
  onBack,
  onToast,
}: ChannelChatViewProps) {
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [showFiles, setShowFiles] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const me = normalizeEmail(myEmail);

  useEffect(() => {
    if (isSandbox) {
      setMessages([
        {
          id: 'demo_ch_1',
          channelId: channel.id,
          senderUid: 'sandbox',
          senderEmail: 'loki.laufey@gmail.com',
          senderName: 'Loki',
          senderUsername: 'loki',
          senderAvatarColor: '#059669',
          type: 'text',
          text: `Welcome to #${channel.name}! Share photos, videos, and files up to 25 MB.`,
          createdAt: Date.now() - 3600_000,
        },
      ]);
      return;
    }
    return subscribeChannelMessages(channel.id, (list) => setMessages(list));
  }, [channel.id, channel.name, isSandbox]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendPayload = async (
    payload: Partial<ChannelMessage> & { type: ChannelMessage['type'] }
  ) => {
    const base = {
      channelId: channel.id,
      senderUid: myUid,
      senderEmail: me,
      senderName: myDisplayName,
      senderUsername: myUsername,
      senderAvatarColor: myAvatarColor,
      senderAvatarUrl: myAvatarUrl || '',
      ...payload,
    };
    if (isSandbox) {
      setMessages((prev) => [
        ...prev,
        { ...base, id: `local_${Date.now()}`, createdAt: Date.now() },
      ]);
      return;
    }
    await sendChannelMessage(base);
  };

  const handleSendText = async () => {
    const clean = draft.trim();
    if (!clean) return;
    setDraft('');
    await sendPayload({ type: 'text', text: clean });
  };

  const uploadCancelRef = useRef<AbortController | null>(null);

  const handleUploadFiles = async (files: File[]) => {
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

    const controller = new AbortController();
    uploadCancelRef.current = controller;

    try {
      for (const file of valid) {
        if (controller.signal.aborted) break;
        setUploadProgress(8);
        const prepared = await prepareUploadAttachment(
          file,
          (pct) => setUploadProgress(pct),
          channel.id,
          controller.signal
        );
        await sendPayload({
          type: prepared.type,
          mediaDataUrl: prepared.mediaDataUrl,
          mediaBlobKey: prepared.mediaBlobKey,
          videoMime: prepared.videoMime,
          fileName: prepared.fileName,
          fileSize: prepared.fileSize,
          fileMime: prepared.fileMime,
          fileDataUrl: prepared.fileDataUrl,
          fileBlobKey: prepared.fileBlobKey,
          storageProvider: prepared.storageProvider,
          storageKey: prepared.storageKey,
          mimeType: prepared.mimeType,
          sizeBytes: prepared.sizeBytes,
        });
      }
      onToast(
        valid.length === 1 ? `Shared ${valid[0].name}` : `Shared ${valid.length} files`,
        'success'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        onToast('Upload cancelled.', 'neutral');
      } else {
        onToast(err instanceof Error ? err.message : 'Upload failed', 'warning');
      }
    } finally {
      uploadCancelRef.current = null;
      window.setTimeout(() => setUploadProgress(null), 300);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
    }
  };

  const sharedFiles = messages.filter(
    (m) => m.type === 'file' || m.type === 'snap' || m.type === 'video'
  );

  return (
    <div className="themed-surface flex h-full w-full min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)]">
      <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pt-safe md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] md:hidden"
            aria-label="Back to channels"
          >
            <ChevronRight className="h-5 w-5 rotate-180" />
          </button>
          <Hash className="h-5 w-5 shrink-0 text-[var(--accent-2)]" />
          <div className="min-w-0">
            <h2 className="truncate text-[0.95rem] font-bold text-[var(--text-primary)]">
              {channel.name}
            </h2>
            <p className="truncate text-[0.72rem] text-[var(--text-muted)]">{channel.topic}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowFiles((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[0.78rem] font-medium transition-colors',
            showFiles
              ? 'bg-[var(--bg-surface-hover)] text-[var(--accent-2)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
          )}
        >
          <FolderOpen className="h-4 w-4" />
          <span className="hidden sm:inline">Media ({sharedFiles.length})</span>
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto bg-[var(--bg-app)] px-3 py-4 md:px-6">
          <div className="mx-auto max-w-3xl space-y-3">
            {messages.map((msg) => {
              const isMine = normalizeEmail(msg.senderEmail) === me;
              return (
                <div key={msg.id} className="group flex items-start gap-2.5">
                  <Avatar
                    name={msg.senderName}
                    color={msg.senderAvatarColor}
                    src={msg.senderAvatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1 rounded-xl rounded-tl-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                    <div className="mb-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[0.8rem] font-semibold text-[var(--accent-2)]">
                        {msg.senderName}{' '}
                        <span className="font-normal text-[var(--text-muted)]">
                          @{msg.senderUsername}
                        </span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-[0.68rem] tabular-nums text-[var(--text-muted)]">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => {
                              setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                              if (!isSandbox) void deleteChannelMessage(channel.id, msg.id);
                            }}
                            className="text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[#FCA5A5] group-hover:opacity-100"
                            aria-label="Delete message"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.type === 'snap' && <ChannelMediaImage msg={msg} />}
                    {msg.type === 'video' && <ChannelMediaVideo msg={msg} />}
                    {msg.type === 'file' && <ChannelFileCard msg={msg} />}

                    {msg.text && (
                      <p className="text-[0.9rem] leading-snug text-[var(--text-primary)] break-words whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        </div>

        {showFiles && (
          <aside className="w-72 shrink-0 overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[0.85rem] font-bold text-[var(--text-primary)]">
                Shared Media ({sharedFiles.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowFiles(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {sharedFiles.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No shared media yet.
              </p>
            ) : (
              <div className="space-y-2">
                {sharedFiles.map((item) =>
                  item.type === 'snap' ? (
                    <ChannelMediaImage key={item.id} msg={item} />
                  ) : item.type === 'video' ? (
                    <ChannelMediaVideo key={item.id} msg={item} />
                  ) : (
                    <ChannelFileCard key={item.id} msg={item} />
                  )
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 pb-safe md:px-4">
        <input
          ref={imgRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length > 0) void handleUploadFiles(files);
          }}
        />
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.txt,.zip,.rar,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.json,.md"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length > 0) void handleUploadFiles(files);
          }}
        />

        {uploadProgress !== null && (
          <div className="mx-auto mb-2 max-w-3xl">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span>Uploading…</span>
              <div className="flex items-center gap-2">
                <span className="tabular-nums">{uploadProgress}%</span>
                <button
                  type="button"
                  onClick={() => uploadCancelRef.current?.abort()}
                  className="rounded px-1.5 py-0.5 font-medium text-[var(--text-muted)] transition-colors hover:bg-white/10 hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full transition-all duration-150"
                style={{ width: `${uploadProgress}%`, background: 'var(--accent-gradient)' }}
              />
            </div>
          </div>
        )}

        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="Attach file (up to 250 MB)"
            aria-label="Attach file"
          >
            <Paperclip className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={() => imgRef.current?.click()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="Share photo or video"
            aria-label="Share media"
          >
            <ImagePlus className="h-4.5 w-4.5" />
          </button>
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Message #${channel.name}`}
            className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2.5 text-[0.9rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleSendText()}
            disabled={!draft.trim()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40"
            style={{
              background: draft.trim() ? 'var(--accent-gradient)' : 'var(--bg-surface-hover)',
            }}
            aria-label="Send"
          >
            <Send className="h-4.5 w-4.5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
