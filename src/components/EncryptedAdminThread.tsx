import { useEffect, useState } from 'react';
import { ArrowLeft, AlertCircle, FileText, Film, Image as ImageIcon, Lock } from 'lucide-react';
import type { EncryptedMessageRecord } from '../services/encryptedMessages';
import {
  decryptEncryptedMessage,
  subscribeEncryptedThread,
} from '../services/encryptedMessages';
import { formatBytes, formatMessageTime } from '../lib/utils';
import { timestampToMs } from '../services/users';

interface EncryptedAdminThreadProps {
  chatId: string;
  participantEmails: string[];
  onBack: () => void;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'warning' | 'danger') => void;
}

function senderLabel(email?: string): string {
  if (!email) return 'Unknown sender';
  const [local, domain] = email.split('@');
  return domain ? `${local}@${domain}` : local;
}

function MediaRow({ msg }: { msg: EncryptedMessageRecord }) {
  const Icon = msg.type === 'snap'
    ? ImageIcon
    : msg.type === 'video'
      ? Film
      : FileText;

  return (
    <div className="mb-1.5 flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-2 text-[0.78rem]">
      <Icon className="h-4 w-4 shrink-0 text-[var(--accent-2)]" />
      <span className="min-w-0 truncate">{msg.fileName || (msg.type === 'snap' ? 'Photo' : msg.type === 'video' ? 'Video' : 'File')}</span>
      {msg.fileSize ? (
        <span className="shrink-0 text-[var(--text-muted)]">{formatBytes(msg.fileSize)}</span>
      ) : null}
    </div>
  );
}

export function EncryptedAdminThread({
  chatId,
  participantEmails,
  onBack,
  onToast,
}: EncryptedAdminThreadProps) {
  const [messages, setMessages] = useState<EncryptedMessageRecord[]>([]);
  const [decrypted, setDecrypted] = useState<Record<string, string | null>>({});

  useEffect(() => {
    setMessages([]);
    setDecrypted({});
    return subscribeEncryptedThread(
      chatId,
      setMessages,
      (message) => onToast(`Could not load encrypted thread: ${message}`, 'warning')
    );
  }, [chatId, onToast]);

  useEffect(() => {
    let cancelled = false;
    setDecrypted({});

    async function decryptAll() {
      const next: Record<string, string | null> = {};
      await Promise.all(
        messages.map(async (message) => {
          next[message.id] = await decryptEncryptedMessage(message);
        })
      );
      if (!cancelled) setDecrypted(next);
    }

    void decryptAll();
    return () => {
      cancelled = true;
    };
  }, [messages]);

  return (
    <div className="themed-surface flex h-full flex-col overflow-hidden bg-[var(--bg-app)]">
      <header className="flex h-[56px] shrink-0 items-center gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pt-safe">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          aria-label="Back to encrypted threads"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[0.9rem] font-semibold text-[var(--text-primary)]">
            {participantEmails.join(' ↔ ')}
          </h2>
          <p className="flex items-center gap-1 text-[0.7rem] text-[var(--text-muted)]">
            <Lock className="h-3 w-3" /> Encrypted · AES-GCM 256 · decrypted locally
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-[0.82rem] text-[var(--text-muted)]">
            No encrypted messages in this thread yet.
          </p>
        ) : (
          <div className="space-y-2">
            {messages.map((msg) => {
              const text = decrypted[msg.id];
              return (
                <div
                  key={msg.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[var(--text-primary)]"
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[0.72rem]">
                    <span className="truncate font-semibold text-[var(--accent-2)]">
                      {senderLabel(msg.senderEmail)}
                    </span>
                    <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                      {formatMessageTime(timestampToMs(msg.createdAt))}
                    </span>
                  </div>

                  {msg.type === 'snap' || msg.type === 'video' || msg.type === 'file' ? (
                    <MediaRow msg={msg} />
                  ) : null}

                  {text === null ? (
                    <p className="flex items-center gap-1.5 text-[0.8rem] text-[#FCD34D]">
                      <AlertCircle className="h-3.5 w-3.5" /> Unable to decrypt this message.
                    </p>
                  ) : text ? (
                    <p className="whitespace-pre-wrap text-[0.87rem] leading-snug">{text}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}