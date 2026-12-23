import { AVATAR_PALETTE, ONLINE_THRESHOLD_MS } from './constants';
import type { LocalMessage, PresenceRecord } from './types';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 20);
}

export function isValidUsername(raw: string): boolean {
  const clean = normalizeUsername(raw);
  return clean.length >= 3 && clean.length <= 20;
}

export function getDefaultUsernameFromEmail(email: string): string {
  const local = normalizeEmail(email).split('@')[0] || 'user';
  const cleaned = local.replace(/[^a-z0-9._]/g, '').slice(0, 18);
  return cleaned.length >= 3 ? cleaned : `${cleaned}user`.slice(0, 12);
}

export function getDisplayNameFromEmail(email: string): string {
  const local = normalizeEmail(email).split('@')[0] || 'User';
  return local
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 28);
}

export function getAvatarColor(email: string): string {
  const normalized = normalizeEmail(email);
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function getInitials(nameOrEmail: string): string {
  const clean = nameOrEmail.trim();
  if (!clean) return '?';
  const base = clean.includes('@') ? getDisplayNameFromEmail(clean) : clean;
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function getConversationId(emailA: string, emailB: string): string {
  const sorted = [normalizeEmail(emailA), normalizeEmail(emailB)].sort();
  return `${sorted[0]}__${sorted[1]}`;
}

export function sanitizeEmailForPath(email: string): string {
  return normalizeEmail(email).replace(/[^a-z0-9]/g, '_');
}

export function generateId(prefix = 'msg'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function formatMessageTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatConversationTime(ts: number): string {
  if (!ts) return '';
  const now = new Date();
  const date = new Date(ts);
  const diffDays = Math.floor(
    (startOfLocalDay(now).getTime() - startOfLocalDay(date).getTime()) / 86_400_000
  );

  if (diffDays <= 0) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function formatDaySeparator(ts: number): string {
  const now = new Date();
  const date = new Date(ts);
  const diffDays = Math.floor(
    (startOfLocalDay(now).getTime() - startOfLocalDay(date).getTime()) / 86_400_000
  );
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return date.toLocaleDateString([], { weekday: 'long' });
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatLastSeen(presence?: PresenceRecord): string {
  if (!presence) return 'Offline';
  const now = Date.now();
  if (presence.online && now - presence.lastSeen < ONLINE_THRESHOLD_MS) {
    return 'Online';
  }
  if (!presence.lastSeen) return 'Offline';
  const diffMs = now - presence.lastSeen;
  if (diffMs < 60_000) return 'Last seen just now';
  if (diffMs < 3_600_000) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return `Last seen ${mins}m ago`;
  }
  const date = new Date(presence.lastSeen);
  const today = startOfLocalDay(new Date()).getTime();
  const seenDay = startOfLocalDay(date).getTime();
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  if (seenDay === today) return `Last seen today at ${timeStr}`;
  if (today - seenDay === 86_400_000) return `Last seen yesterday at ${timeStr}`;
  return `Last seen ${date.toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}

export function isPresenceOnline(presence?: PresenceRecord): boolean {
  if (!presence) return false;
  return presence.online && Date.now() - presence.lastSeen < ONLINE_THRESHOLD_MS;
}

export function formatRelativeAge(ts: number): string {
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getLocalDayKey(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface GroupedMessageRow {
  type: 'day' | 'message';
  key: string;
  label?: string;
  message?: LocalMessage;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
}

export function groupMessages(messages: LocalMessage[]): GroupedMessageRow[] {
  const rows: GroupedMessageRow[] = [];
  let lastDay = '';

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const dayKey = getLocalDayKey(msg.createdAt);
    if (dayKey !== lastDay) {
      rows.push({
        type: 'day',
        key: `day_${dayKey}`,
        label: formatDaySeparator(msg.createdAt),
      });
      lastDay = dayKey;
    }

    const prev = messages[i - 1];
    const next = messages[i + 1];
    const prevSameDay = prev && getLocalDayKey(prev.createdAt) === dayKey;
    const nextSameDay = next && getLocalDayKey(next.createdAt) === dayKey;

    const isFirstInGroup =
      !prevSameDay ||
      prev.senderEmail !== msg.senderEmail ||
      msg.createdAt - prev.createdAt > 3 * 60_000;

    const isLastInGroup =
      !nextSameDay ||
      next.senderEmail !== msg.senderEmail ||
      next.createdAt - msg.createdAt > 3 * 60_000;

    rows.push({
      type: 'message',
      key: msg.id,
      message: msg,
      isFirstInGroup,
      isLastInGroup,
    });
  }

  return rows;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Client-side Canvas image compression to a compact JPEG Base64 data URL.
 * Adaptively reduces quality/dimensions if needed so the preview stays well
 * under Firestore's 1 MB document limit.
 */
export async function compressImageToDataUrl(
  source: File | Blob,
  maxDimension = 960,
  quality = 0.7,
  maxChars = 650_000
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(source);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(url);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode selected image.'));
    };
    el.src = url;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const attempts: Array<{ dim: number; q: number }> = [
    { dim: maxDimension, q: quality },
    { dim: Math.min(maxDimension, 720), q: 0.62 },
    { dim: Math.min(maxDimension, 560), q: 0.52 },
    { dim: Math.min(maxDimension, 420), q: 0.42 },
  ];

  let lastResult = { dataUrl: '', width: 0, height: 0 };

  for (const { dim, q } of attempts) {
    let { width, height } = img;
    if (width > dim || height > dim) {
      const ratio = Math.min(dim / width, dim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', q);
    lastResult = { dataUrl, width, height };
    if (dataUrl.length <= maxChars) {
      return lastResult;
    }
  }

  if (lastResult.dataUrl.length > maxChars) {
    throw new Error('Image could not be compressed under the message preview limit.');
  }

  return lastResult;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
