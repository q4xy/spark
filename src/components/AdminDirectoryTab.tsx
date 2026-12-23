import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Film,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  Paperclip,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { SANDBOX_USERS } from '../data/sandboxData';
import type { AdminChatMessage, AdminChatSummary, RegisteredUserLog } from '../lib/types';
import { cn, formatBytes, formatMessageTime, formatRelativeAge, getAvatarColor, normalizeEmail } from '../lib/utils';
import { subscribeAdminChatMessages, subscribeAdminChats } from '../services/relay';
import { subscribeEncryptedMessages, type EncryptedMessageRecord } from '../services/encryptedMessages';
import { EncryptedAdminThread } from './EncryptedAdminThread';
import { isAdminEmail, listRegisteredUsers, timestampToMs } from '../services/users';
import { Avatar } from './Avatar';

interface AdminDirectoryTabProps {
  myEmail: string;
  isSandbox: boolean;
  onBack: () => void;
  onStartChat: (email: string, name?: string) => Promise<void>;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'warning' | 'danger') => void;
}

function formatDate(ts: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

export function AdminDirectoryTab({
  myEmail,
  isSandbox,
  onBack,
  onStartChat,
  onToast,
}: AdminDirectoryTabProps) {
  const [section, setSection] = useState<'chats' | 'users' | 'encrypted'>('chats');
  const [users, setUsers] = useState<RegisteredUserLog[]>([]);
  const [chats, setChats] = useState<AdminChatSummary[]>([]);
  const [selectedChat, setSelectedChat] = useState<AdminChatSummary | null>(null);
  const [threadMessages, setThreadMessages] = useState<AdminChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [encryptedDocs, setEncryptedDocs] = useState<EncryptedMessageRecord[]>([]);
  const [selectedEncryptedChatId, setSelectedEncryptedChatId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(isSandbox ? SANDBOX_USERS : await listRegisteredUsers());
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load users', 'danger');
    } finally {
      setLoading(false);
    }
  }, [isSandbox, onToast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!isAdminEmail(myEmail) || isSandbox) return;
    return subscribeAdminChats(
      (list) => setChats(list),
      (msg) => onToast(`Admin chats error: ${msg}`, 'warning')
    );
  }, [isSandbox, myEmail, onToast]);

  useEffect(() => {
    if (!isAdminEmail(myEmail) || isSandbox) return;
    return subscribeEncryptedMessages(
      (docs) => setEncryptedDocs(docs),
      (msg) => onToast(`Encrypted messages error: ${msg}`, 'warning')
    );
  }, [isSandbox, myEmail, onToast]);

  useEffect(() => {
    if (!selectedChat || isSandbox) {
      setThreadMessages([]);
      return;
    }
    return subscribeAdminChatMessages(
      selectedChat.conversationId,
      (list) => setThreadMessages(list),
      (msg) => onToast(`Could not load messages: ${msg}`, 'warning')
    );
  }, [isSandbox, onToast, selectedChat]);

  if (!isAdminEmail(myEmail)) return null;

  const me = normalizeEmail(myEmail);
  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q)
    );
  });

  const filteredChats = chats.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.participants.join(' ').toLowerCase().includes(q) ||
      (c.participantLabels || []).join(' ').toLowerCase().includes(q) ||
      c.lastMessage.toLowerCase().includes(q)
    );
  });

  const encryptedThreads = useMemo(() => {
    const map = new Map<string, { chatId: string; participants: string[]; lastTimestamp: number }>();
    for (const doc of encryptedDocs) {
      const ts = timestampToMs(doc.createdAt);
      const existing = map.get(doc.chatId);
      if (!existing || ts > existing.lastTimestamp) {
        map.set(doc.chatId, {
          chatId: doc.chatId,
          participants: Array.from(
            new Set([doc.senderEmail, doc.receiverEmail].filter(Boolean) as string[])
          ),
          lastTimestamp: ts,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.lastTimestamp - a.lastTimestamp);
  }, [encryptedDocs]);

  const filteredEncryptedThreads = encryptedThreads.filter((thread) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      thread.participants.join(' ').toLowerCase().includes(q) ||
      thread.chatId.toLowerCase().includes(q)
    );
  });

  const selectedEncryptedThread = selectedEncryptedChatId
    ? encryptedThreads.find((thread) => thread.chatId === selectedEncryptedChatId) || null
    : null;

  if (selectedEncryptedThread) {
    return (
      <EncryptedAdminThread
        chatId={selectedEncryptedThread.chatId}
        participantEmails={selectedEncryptedThread.participants}
        onBack={() => setSelectedEncryptedChatId(null)}
        onToast={onToast}
      />
    );
  }

  if (selectedChat) {
    const title =
      selectedChat.participantLabels?.join(' ↔ ') ||
      selectedChat.participants.join(' ↔ ') ||
      selectedChat.conversationId;

    return (
      <div className="themed-surface flex h-full flex-col overflow-hidden bg-[var(--bg-app)]">
        <header className="flex h-[56px] shrink-0 items-center gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pt-safe">
          <button
            type="button"
            onClick={() => setSelectedChat(null)}
            className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            aria-label="Back to chats"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[0.9rem] font-semibold text-[var(--text-primary)]">
              {title}
            </h2>
            <p className="text-[0.7rem] text-[var(--text-muted)]">Thread viewer</p>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          {threadMessages.length === 0 ? (
            <p className="py-10 text-center text-[0.82rem] text-[var(--text-muted)]">
              No messages in this thread yet.
            </p>
          ) : (
            <div className="space-y-2">
              {threadMessages.map((msg) => {
                const ts = timestampToMs(msg.createdAt) || msg.clientTimestamp || Date.now();
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[var(--text-primary)]"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[0.72rem]">
                      <span className="truncate font-semibold text-[var(--accent-2)]">
                        {msg.senderUsername || msg.senderEmail.split('@')[0]}{' '}
                        <span className="font-normal text-[var(--text-muted)]">
                          ({msg.senderEmail})
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
                        {formatMessageTime(ts)}
                      </span>
                    </div>

                    {msg.type === 'snap' && msg.mediaDataUrl && (
                      <img
                        src={msg.mediaDataUrl}
                        alt={msg.text || 'Photo'}
                        className="mb-1.5 max-h-56 rounded-lg border border-[var(--border-subtle)] object-cover"
                      />
                    )}

                    {msg.type === 'video' && (
                      <div className="mb-1 flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-2 text-[0.78rem]">
                        <Film className="h-3.5 w-3.5 text-[var(--accent-2)]" />
                        <span className="truncate">{msg.fileName || 'Video'}</span>
                        {msg.fileSize && (
                          <span className="shrink-0 text-[var(--text-muted)]">
                            {formatBytes(msg.fileSize)}
                          </span>
                        )}
                      </div>
                    )}

                    {msg.type === 'file' && (
                      <div className="mb-1 flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-2 text-[0.78rem]">
                        <Paperclip className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        <span className="truncate">{msg.fileName || 'Attachment'}</span>
                        {msg.fileSize && (
                          <span className="shrink-0 text-[var(--text-muted)]">
                            {formatBytes(msg.fileSize)}
                          </span>
                        )}
                      </div>
                    )}

                    {msg.text && (
                      <p className="text-[0.87rem] leading-snug break-words whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="themed-surface flex h-full flex-col overflow-hidden bg-[var(--bg-surface)]">
      <header className="shrink-0 border-b border-[var(--border-subtle)] px-3 py-3 pt-safe">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              aria-label="Back to settings"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[1.05rem] font-bold text-[var(--text-primary)]">
                Admin
              </h1>
              <p className="truncate text-[0.7rem] text-[var(--text-muted)]">
                {chats.length} chats · {encryptedThreads.length} encrypted · {users.length} users
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            aria-label="Refresh admin data"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1">
          <button
            type="button"
            onClick={() => setSection('chats')}
            className={cn(
              'flex items-center justify-center gap-1 whitespace-nowrap rounded-lg py-1.5 text-[0.8rem] font-semibold transition-colors',
              section === 'chats'
                ? 'bg-[var(--bg-surface-hover)] text-[var(--accent-2)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chats
          </button>
          <button
            type="button"
            onClick={() => setSection('users')}
            className={cn(
              'flex items-center justify-center gap-1 whitespace-nowrap rounded-lg py-1.5 text-[0.8rem] font-semibold transition-colors',
              section === 'users'
                ? 'bg-[var(--bg-surface-hover)] text-[var(--accent-2)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Users
          </button>
          <button
            type="button"
            onClick={() => setSection('encrypted')}
            className={cn(
              'flex items-center justify-center gap-1 whitespace-nowrap rounded-lg py-1.5 text-[0.8rem] font-semibold transition-colors',
              section === 'encrypted'
                ? 'bg-[var(--bg-surface-hover)] text-[var(--accent-2)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            <Lock className="h-3.5 w-3.5" />
            Encrypted
          </button>
        </div>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              section === 'users'
                ? 'Filter by username or email'
                : section === 'encrypted'
                  ? 'Search encrypted threads…'
                  : 'Search conversations…'
            }
            className="h-9.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] pr-3 pl-9 text-[0.85rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
          />
        </div>

        {section === 'encrypted' ? (
          filteredEncryptedThreads.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-6 text-center text-[0.84rem] text-[var(--text-muted)]">
              No encrypted messages yet.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
              {filteredEncryptedThreads.map((thread) => (
                <li key={thread.chatId}>
                  <button
                    type="button"
                    onClick={() => setSelectedEncryptedChatId(thread.chatId)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.85rem] font-semibold text-[var(--text-primary)]">
                        {thread.participants.join(' ↔ ')}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[0.78rem] text-[var(--text-muted)]">
                        <Lock className="h-3 w-3" />
                        Encrypted · AES-GCM 256
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[0.7rem] tabular-nums text-[var(--text-muted)]">
                      {thread.lastTimestamp ? formatRelativeAge(thread.lastTimestamp) : '—'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : section === 'chats' ? (
          filteredChats.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-6 text-center text-[0.84rem] text-[var(--text-muted)]">
              {isSandbox
                ? 'Chats appear here when connected to Firebase.'
                : 'No conversations recorded yet.'}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
              {filteredChats.map((chat) => (
                <li key={chat.conversationId}>
                  <button
                    type="button"
                    onClick={() => setSelectedChat(chat)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.85rem] font-semibold text-[var(--text-primary)]">
                        {chat.participantLabels?.join(' ↔ ') || chat.participants.join(' ↔ ')}
                      </p>
                      <p className="mt-0.5 truncate text-[0.78rem] text-[var(--text-muted)]">
                        {chat.lastMessage || 'No messages'}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[0.7rem] tabular-nums text-[var(--text-muted)]">
                      {chat.lastTimestamp ? formatRelativeAge(chat.lastTimestamp) : '—'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-18 animate-pulse rounded-xl bg-[var(--bg-app)]" />
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <p className="py-10 text-center text-[0.85rem] text-[var(--text-muted)]">
            No users match.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
            {filteredUsers.map((user) => {
              const joined = timestampToMs(user.createdAt);
              const seen = timestampToMs(user.lastSeen);
              return (
                <li key={user.uid} className="flex items-center gap-3 px-3 py-3">
                  <Avatar
                    name={user.displayName}
                    color={getAvatarColor(user.email)}
                    src={user.photoURL}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[0.875rem] font-semibold text-[var(--text-primary)]">
                        {user.displayName}
                      </p>
                      <span className="truncate text-[0.75rem] text-[var(--accent-2)]">
                        @{user.username}
                      </span>
                    </div>
                    <p className="truncate text-[0.75rem] text-[var(--text-muted)]">{user.email}</p>
                    <p className="mt-0.5 text-[0.68rem] text-[var(--text-muted)] opacity-75">
                      Joined {formatDate(joined)} · Seen {seen ? formatRelativeAge(seen) : '—'}
                    </p>
                  </div>
                  {user.email !== me && (
                    <button
                      type="button"
                      onClick={() => void onStartChat(user.email, user.displayName)}
                      className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                      aria-label={`Message ${user.email}`}
                    >
                      <MessageSquarePlus className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
