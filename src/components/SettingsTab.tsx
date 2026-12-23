import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Camera,
  Check,
  ChevronRight,
  Database,
  Download,
  LogOut,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ProfileUpdatePayload } from '../hooks/useAuth';
import { cn, formatBytes, isValidUsername, normalizeUsername } from '../lib/utils';
import {
  disablePushNotifications,
  enablePushNotifications,
  getSavedNotificationPreference,
} from '../services/notifications';
import { uploadAvatarPhoto } from '../services/relay';
import { Avatar } from './Avatar';
import { DeveloperFooter } from './DeveloperFooter';

interface SettingsTabProps {
  email: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
  avatarColor: string;
  isAdmin: boolean;
  isSandbox: boolean;
  onUpdateProfile: (updates: ProfileUpdatePayload) => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: (
    file: File
  ) => Promise<{ conversationsImported: number; messagesImported: number }>;
  onWipeLocalData: () => Promise<void>;
  getLocalStorageStats: () => Promise<{
    conversationCount: number;
    messageCount: number;
    outboxCount: number;
    approxBytes: number;
  }>;
  onSignOut: () => Promise<void>;
  onOpenAdmin: () => void;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'warning' | 'danger') => void;
}

export function SettingsTab({
  email,
  displayName,
  username,
  bio,
  avatarUrl,
  avatarColor,
  isAdmin,
  isSandbox,
  onUpdateProfile,
  onExportBackup,
  onImportBackup,
  onWipeLocalData,
  getLocalStorageStats,
  onSignOut,
  onOpenAdmin,
  onToast,
}: SettingsTabProps) {
  const [nameInput, setNameInput] = useState(displayName);
  const [usernameInput, setUsernameInput] = useState(username);
  const [bioInput, setBioInput] = useState(bio);
  const [nameTagInput, setNameTagInput] = useState(
    () => window.localStorage.getItem('spark_name_tag') || ''
  );
  const [noteInput, setNoteInput] = useState(
    () => window.localStorage.getItem('spark_note') || ''
  );
  const [uploadingDp, setUploadingDp] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(() => getSavedNotificationPreference());
  const [stats, setStats] = useState({
    conversationCount: 0,
    messageCount: 0,
    outboxCount: 0,
    approxBytes: 0,
  });
  const [confirmWipe, setConfirmWipe] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const dpInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setNameInput(displayName), [displayName]);
  useEffect(() => setUsernameInput(username), [username]);
  useEffect(() => setBioInput(bio), [bio]);
  useEffect(() => {
    void getLocalStorageStats().then(setStats);
  }, [getLocalStorageStats]);

  const cleanHandle = normalizeUsername(usernameInput);
  const usernameValid = isValidUsername(cleanHandle);
  const hasProfileChanges =
    nameInput.trim() !== displayName ||
    cleanHandle !== username ||
    bioInput.trim() !== bio ||
    nameTagInput !== (window.localStorage.getItem('spark_name_tag') || '') ||
    noteInput !== (window.localStorage.getItem('spark_note') || '');

  const handleDpUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('Choose an image file', 'warning');
      return;
    }
    setUploadingDp(true);
    try {
      const url = await uploadAvatarPhoto(file);
      onUpdateProfile({ avatarUrl: url });
      onToast('Profile photo updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update photo', 'danger');
    } finally {
      setUploadingDp(false);
    }
  };

  const handleSaveProfile = () => {
    if (!nameInput.trim() || !usernameValid) {
      onToast('Check your display name and username', 'warning');
      return;
    }
    onUpdateProfile({
      displayName: nameInput,
      username: cleanHandle,
      bio: bioInput,
      nameTag: nameTagInput,
      note: noteInput,
    });
    setUsernameInput(cleanHandle);
    onToast('Profile saved');
  };

  const handleToggleNotif = async () => {
    if (notifEnabled) {
      await disablePushNotifications();
      setNotifEnabled(false);
      onToast('Notifications off');
      return;
    }
    const res = await enablePushNotifications(email);
    setNotifEnabled(res.ok);
    onToast(res.message, res.ok ? 'success' : 'warning');
  };

  return (
    <div className="themed-surface flex h-full flex-col overflow-hidden bg-[var(--bg-surface)]">
      <header className="flex h-[56px] shrink-0 items-center border-b border-[var(--border-subtle)] px-4 pt-safe">
        <h1 className="truncate text-[1.1rem] font-bold text-[var(--text-primary)]">
          Profile & Settings
        </h1>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {/* Profile Card */}
        <section className="themed-surface space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <input
            ref={dpInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleDpUpload(e)}
          />

          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => dpInputRef.current?.click()}
                disabled={uploadingDp}
                className="block rounded-full"
                aria-label="Change profile photo"
              >
                <Avatar name={displayName} color={avatarColor} src={avatarUrl} size="xl" />
              </button>
              <button
                type="button"
                onClick={() => dpInputRef.current?.click()}
                disabled={uploadingDp}
                className="absolute right-0 bottom-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--bg-app)] text-white"
                style={{ background: 'var(--accent-gradient)' }}
                aria-label="Upload photo"
              >
                <Camera className="h-3 w-3" />
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[1rem] font-bold text-[var(--text-primary)]">
                {displayName}
              </p>
              <p className="truncate text-[0.8rem] text-[var(--accent-2)]">@{username}</p>
              <p className="truncate text-[0.75rem] text-[var(--text-muted)]">{email}</p>
              <div className="mt-1.5 flex gap-3 text-[0.75rem]">
                <button
                  type="button"
                  onClick={() => dpInputRef.current?.click()}
                  disabled={uploadingDp}
                  className="font-semibold text-[var(--accent-2)]"
                >
                  {uploadingDp ? 'Saving…' : avatarUrl ? 'Change photo' : 'Add photo'}
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateProfile({ avatarUrl: '' });
                      onToast('Photo removed');
                    }}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Remove
                  </button>
                )}
              </div>
              {isSandbox && (
                <p className="mt-1 text-[0.7rem] text-[var(--text-muted)]">Local preview mode</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 text-center">
            <div>
              <p className="text-[0.95rem] font-bold tabular-nums text-[var(--text-primary)]">
                {stats.conversationCount}
              </p>
              <p className="text-[0.7rem] text-[var(--text-muted)]">Chats</p>
            </div>
            <div>
              <p className="text-[0.95rem] font-bold tabular-nums text-[var(--text-primary)]">
                {stats.messageCount}
              </p>
              <p className="text-[0.7rem] text-[var(--text-muted)]">Messages</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={32}
              placeholder="Display name"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
            />
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(normalizeUsername(e.target.value))}
              maxLength={20}
              placeholder="username"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
            />
            <input
              type="text"
              value={bioInput}
              onChange={(e) => setBioInput(e.target.value)}
              maxLength={120}
              placeholder="Bio"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
            />
            <input
              type="text"
              value={nameTagInput}
              onChange={(e) => setNameTagInput(e.target.value)}
              maxLength={24}
              placeholder="Name tag"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
            />
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              maxLength={80}
              placeholder="Status note"
              className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-2)] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveProfile}
              disabled={!hasProfileChanges || !nameInput.trim() || !usernameValid}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[0.875rem] font-semibold text-white transition-opacity hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-40"
              style={{
                background: 'var(--accent-gradient)',
                boxShadow: hasProfileChanges ? 'var(--accent-glow)' : 'none',
              }}
            >
              <Check className="h-4 w-4" />
              Save profile
            </button>
          </div>
        </section>

        {/* Admin Console — strictly rendered only for saravanan.dev77@gmail.com */}
        {isAdmin && (
          <section className="themed-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1.5">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface-hover)] text-[var(--accent-2)]">
                  <Shield className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[0.9rem] font-semibold text-[var(--text-primary)]">
                    Admin
                  </p>
                  <p className="truncate text-[0.72rem] text-[var(--text-muted)]">
                    Users & conversations
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            </button>
          </section>
        )}

        {/* Notifications & Local Storage */}
        <section className="themed-surface space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-[0.875rem] text-[var(--text-primary)]">
              {notifEnabled ? (
                <Bell className="h-4 w-4 text-[var(--accent-2)]" />
              ) : (
                <BellOff className="h-4 w-4 text-[var(--text-muted)]" />
              )}
              <span className="whitespace-nowrap">Notifications</span>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleNotif()}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                notifEnabled
                  ? 'text-white'
                  : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
              )}
              style={notifEnabled ? { background: 'var(--accent-gradient)' } : undefined}
            >
              {notifEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[0.8rem] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-2">
              <Database className="h-4 w-4" />
              Local storage
            </span>
            <span className="tabular-nums text-[var(--text-primary)]">
              {formatBytes(stats.approxBytes)}
            </span>
          </div>

          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                await onImportBackup(file);
                setStats(await getLocalStorageStats());
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Invalid file', 'danger');
              }
            }}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void onExportBackup()}
              className="flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[0.8rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[0.8rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Import JSON</span>
            </button>
          </div>

          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="flex h-8 w-full items-center justify-center gap-1.5 text-[0.78rem] text-[var(--text-muted)] hover:text-[#FCA5A5]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear local messages
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-[#5C262E] bg-[#291216] px-3 py-2 text-xs text-[#FCA5A5]">
              <span>Delete local history?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onWipeLocalData();
                    setConfirmWipe(false);
                    setStats(await getLocalStorageStats());
                  }}
                  className="font-semibold text-[#FCA5A5]"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </section>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[0.875rem] font-semibold text-[#FCA5A5] transition-colors hover:bg-[#291216]"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>

        <DeveloperFooter className="pt-1 pb-2" />
      </div>
    </div>
  );
}
