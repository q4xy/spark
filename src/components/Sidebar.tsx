import {
  Bookmark,
  Camera,
  FileText,
  Film,
  Hash,
  MessageCircle,
  SquarePen,
  User,
  WifiOff,
} from 'lucide-react';
import type { ActiveTab, Conversation, PresenceRecord } from '../lib/types';
import {
  cn,
  formatConversationTime,
  isPresenceOnline,
  normalizeEmail,
} from '../lib/utils';
import { AddFriendSearch } from './AddFriendSearch';
import { Avatar } from './Avatar';
import { ConversationSkeletonList } from './Skeletons';
import { SparkLogo } from './SparkLogo';
import { StatusTicks } from './StatusTicks';

interface AppShellNavProps {
  myEmail: string;
  myDisplayName: string;
  myUsername: string;
  myAvatarColor: string;
  myAvatarUrl?: string;
  isSandbox: boolean;
  isOnline: boolean;
  pendingOutboxCount: number;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  presenceMap: Record<string, PresenceRecord>;
  isBootstrapping: boolean;
  totalUnreadCount: number;
  onSelectConversation: (id: string) => void;
  onStartChatByUser: (email: string, name?: string) => Promise<void>;
  onOpenNewChat: () => void;
  children?: React.ReactNode;
}

export function Sidebar({
  myEmail,
  myDisplayName,
  myUsername,
  myAvatarColor,
  myAvatarUrl,
  isSandbox,
  isOnline,
  pendingOutboxCount,
  activeTab,
  onTabChange,
  conversations,
  activeConversationId,
  presenceMap,
  isBootstrapping,
  totalUnreadCount,
  onSelectConversation,
  onStartChatByUser,
  onOpenNewChat,
  children,
}: AppShellNavProps) {
  const me = normalizeEmail(myEmail);

  // Strictly NO admin items, links, icons, or hints in Sidebar
  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof MessageCircle;
    badge?: number;
  }> = [
    { id: 'chats', label: 'Chats', icon: MessageCircle, badge: totalUnreadCount },
    { id: 'channels', label: 'Channels', icon: Hash },
    { id: 'settings', label: 'Profile', icon: User },
  ];

  const isSettingsActive = activeTab === 'settings' || activeTab === 'admin';

  return (
    <div className="themed-surface flex h-full w-full min-w-0 flex-col bg-[var(--bg-surface)] md:flex-row">
      {/* Desktop Left Icon Rail */}
      <nav
        className="themed-surface hidden h-full w-[64px] shrink-0 flex-col items-center justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-app)] py-4 md:flex"
        aria-label="Desktop navigation"
      >
        <button
          type="button"
          onClick={() => onTabChange('chats')}
          title="Spark"
          className="rounded-xl transition-opacity hover:opacity-85"
        >
          <SparkLogo size="sm" />
        </button>

        <div className="flex flex-col items-center gap-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'settings' ? isSettingsActive : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                title={item.label}
                aria-label={item.label}
                className={cn(
                  'relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
                  active
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--accent-2)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                )}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.8} />
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
                    style={{ background: 'var(--accent-gradient)' }}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onTabChange('settings')}
          title={myUsername}
          className="rounded-full"
        >
          <Avatar
            name={myDisplayName}
            color={myAvatarColor}
            src={myAvatarUrl}
            size="sm"
          />
        </button>
      </nav>

      {/* Main Left Pane */}
      <aside className="themed-surface flex h-full min-h-0 min-w-0 flex-1 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {activeTab === 'chats' ? (
          <>
            <header className="flex h-[56px] shrink-0 items-center justify-between px-3.5 pt-safe">
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-[clamp(1.1rem,1.4vw,1.3rem)] font-bold tracking-tight text-[var(--text-primary)]">
                  Spark
                </h1>
                {isSandbox && (
                  <span className="shrink-0 rounded bg-[var(--bg-surface-hover)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                    Preview
                  </span>
                )}
                {!isOnline && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#291216] px-1.5 py-0.5 text-[10px] text-[#FCA5A5]">
                    <WifiOff className="h-3 w-3" />
                    Offline
                  </span>
                )}
                {pendingOutboxCount > 0 && isOnline && (
                  <span className="shrink-0 text-[11px] text-[var(--accent-2)]">
                    Syncing {pendingOutboxCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={onOpenNewChat}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                title="New message"
                aria-label="New message"
              >
                <SquarePen className="h-5 w-5" strokeWidth={1.9} />
              </button>
            </header>

            {/* Notes Row */}
            <div className="flex shrink-0 gap-3 overflow-x-auto px-3 pb-2" aria-label="Notes">
              {(() => {
                const now = Date.now();
                const ownNote = window.localStorage.getItem('spark_note') || '';
                const ownNoteAt = Number(window.localStorage.getItem('spark_note_at') || 0);
                const ownActive = Boolean(
                  ownNote && ownNoteAt && now - ownNoteAt < 24 * 60 * 60 * 1000
                );
                const peerNotes = conversations
                  .map((conv) => {
                    const peer = presenceMap[conv.peerEmail];
                    if (!peer?.note || !peer.noteAt || now - peer.noteAt >= 24 * 60 * 60 * 1000) {
                      return null;
                    }
                    return peer;
                  })
                  .filter((peer): peer is PresenceRecord => Boolean(peer));
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const next = window
                          .prompt('Update your note', ownActive ? ownNote : '')
                          ?.trim();
                        if (next === undefined) return;
                        window.localStorage.setItem('spark_note', next);
                        window.localStorage.setItem('spark_note_at', String(next ? Date.now() : 0));
                      }}
                      className="relative flex w-[68px] shrink-0 flex-col items-center gap-1 pt-5"
                      title="Update note"
                    >
                      <div
                        className="rounded-full p-[2px]"
                        style={{ background: 'var(--accent-gradient)', boxShadow: 'var(--accent-glow)' }}
                      >
                        <Avatar
                          name={myDisplayName}
                          color={myAvatarColor}
                          src={myAvatarUrl}
                          size="md"
                        />
                      </div>
                      <span className="absolute top-0 max-w-[66px] truncate rounded-full border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-primary)]">
                        {ownActive ? ownNote : 'Add note'}
                      </span>
                    </button>
                    {peerNotes.map((peer) => (
                      <div
                        key={peer.email}
                        className="relative flex w-[68px] shrink-0 flex-col items-center gap-1 pt-5"
                      >
                        <div
                          className="rounded-full p-[2px]"
                          style={{ background: 'var(--accent-gradient)' }}
                        >
                          <Avatar
                            name={peer.displayName}
                            color={peer.avatarColor}
                            src={peer.avatarUrl}
                            size="md"
                          />
                        </div>
                        <span className="absolute top-0 max-w-[66px] truncate rounded-full border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 text-[9.5px] text-[var(--text-primary)]">
                          {peer.note}
                        </span>
                      </div>
                    ))}
                  </>
                );
              })()}
            </div>

            <div className="shrink-0 px-3 pb-2">
              <AddFriendSearch
                myEmail={myEmail}
                isSandbox={isSandbox}
                placeholder="Search or add a friend"
                onSelectUser={async (user) => {
                  await onStartChatByUser(user.email, user.displayName);
                }}
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1">
              {isBootstrapping ? (
                <ConversationSkeletonList />
              ) : conversations.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                  <p className="text-[0.95rem] font-semibold text-[var(--text-primary)]">
                    No messages yet
                  </p>
                  <p className="mt-1 text-[0.8125rem] text-[var(--text-muted)]">
                    Search for a friend above to start chatting.
                  </p>
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {conversations.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    const isSaved = Boolean(conv.isSavedMessages);
                    const online = !isSaved && isPresenceOnline(presenceMap[conv.peerEmail]);
                    const sentByMe = normalizeEmail(conv.lastMessageSenderEmail) === me;

                    return (
                      <li key={conv.id}>
                        <button
                          type="button"
                          onClick={() => onSelectConversation(conv.id)}
                          className={cn(
                            'flex h-[60px] w-full min-w-0 items-center gap-2.5 rounded-xl border-l-2 px-2.5 text-left transition-colors',
                            isActive
                              ? 'border-l-[var(--accent-2)] bg-[var(--bg-surface-hover)]'
                              : 'border-l-transparent hover:bg-white/[0.04]'
                          )}
                        >
                          {isSaved ? (
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                              style={{ background: 'var(--accent-gradient)' }}
                            >
                              <Bookmark className="h-4.5 w-4.5" />
                            </div>
                          ) : (
                            <Avatar
                              name={presenceMap[conv.peerEmail]?.displayName || conv.peerDisplayName}
                              color={conv.peerAvatarColor}
                              src={presenceMap[conv.peerEmail]?.avatarUrl || conv.peerAvatarUrl}
                              size="sm"
                              online={online}
                            />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className={cn(
                                    'truncate text-[0.9rem] leading-tight text-[var(--text-primary)]',
                                    conv.unreadCount > 0 ? 'font-bold' : 'font-semibold'
                                  )}
                                >
                                  {isSaved
                                    ? 'Saved Messages'
                                    : presenceMap[conv.peerEmail]?.displayName || conv.peerDisplayName}
                                </span>
                                {!isSaved && presenceMap[conv.peerEmail]?.nameTag && (
                                  <span className="max-w-[68px] shrink-0 truncate rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-hover)] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--accent-2)]">
                                    {presenceMap[conv.peerEmail]?.nameTag}
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-[var(--text-muted)]">
                                {formatConversationTime(conv.lastMessageAt)}
                              </span>
                            </div>

                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1 text-[12px] text-[var(--text-muted)]">
                                {sentByMe && !isSaved && conv.lastMessageText && (
                                  <StatusTicks status={conv.lastMessageStatus} />
                                )}
                                {conv.lastMessageType === 'snap' && (
                                  <Camera className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />
                                )}
                                {conv.lastMessageType === 'video' && (
                                  <Film className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />
                                )}
                                {conv.lastMessageType === 'file' && (
                                  <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent-2)]" />
                                )}
                                <span
                                  className={cn(
                                    'truncate',
                                    conv.unreadCount > 0 && 'font-semibold text-[var(--text-primary)]'
                                  )}
                                >
                                  {conv.lastMessageText || 'Tap to send a message'}
                                </span>
                              </div>

                              {conv.unreadCount > 0 && (
                                <span
                                  className="flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                                  style={{ background: 'var(--accent-gradient)' }}
                                >
                                  {conv.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        ) : (
          <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
        )}

        {/* Mobile Bottom Navigation Bar */}
        <nav
          className="themed-surface flex shrink-0 items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-app)] px-1 pt-2 pb-safe md:hidden"
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'settings' ? isSettingsActive : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  'relative flex flex-1 flex-col items-center gap-0.5 py-1 text-[0.68rem] transition-colors',
                  active ? 'font-semibold text-[var(--accent-2)]' : 'text-[var(--text-muted)]'
                )}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.8} />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
                      style={{ background: 'var(--accent-gradient)' }}
                    >
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>
    </div>
  );
}
