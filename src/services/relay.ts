import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  AVATAR_JPEG_QUALITY,
  AVATAR_MAX_DIMENSION,
  FIRESTORE_INLINE_MAX_CHARS,
  MAX_AVATAR_DATA_URL_CHARS,
  MAX_BASE64_DATA_URL_CHARS,
  MAX_MEDIA_DIMENSION,
  MAX_UPLOAD_BYTES,
  MEDIA_JPEG_QUALITY,
  type SparkThemeId,
} from '../lib/constants';
import { putMediaBlob } from '../db/indexedDb';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type {
  AdminChatMessage,
  AdminChatSummary,
  MessageType,
  PendingMessagePayload,
  PendingReceiptPayload,
  PresenceRecord,
} from '../lib/types';
import { compressImageToDataUrl, formatBytes, generateId, normalizeEmail } from '../lib/utils';
import { uploadMediaToB2 } from './mediaStorage';

const PENDING_MESSAGES = 'pending_messages';
const PENDING_RECEIPTS = 'pending_receipts';
const PRESENCE = 'presence';
const ADMIN_CHATS = 'admin_chats';
const CHAT_THEMES = 'chat_themes';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key] = value;
    }
  }
  return out as Partial<T>;
}

export async function writePendingMessage(payload: PendingMessagePayload): Promise<void> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
  const docRef = doc(db, PENDING_MESSAGES, payload.id);
  await setDoc(docRef, stripUndefined(payload as unknown as Record<string, unknown>));
}

export async function deletePendingMessage(messageId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    await deleteDoc(doc(db, PENDING_MESSAGES, messageId));
  } catch {
    // Doc may already be removed
  }
}

export async function sendReceipt(
  messageId: string,
  conversationId: string,
  senderEmail: string,
  recipientEmail: string,
  status: 'delivered' | 'read'
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const id = generateId(`rcpt_${status === 'read' ? 'r' : 'd'}`);
  const receipt: PendingReceiptPayload = {
    id,
    messageId,
    conversationId,
    senderEmail: normalizeEmail(senderEmail),
    recipientEmail: normalizeEmail(recipientEmail),
    status,
    at: Date.now(),
  };
  await setDoc(doc(db, PENDING_RECEIPTS, id), receipt);
}

export async function deletePendingReceipt(receiptId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    await deleteDoc(doc(db, PENDING_RECEIPTS, receiptId));
  } catch {
    // Already deleted
  }
}

export function subscribeIncomingMessages(
  myEmail: string,
  onMessage: (payload: PendingMessagePayload) => Promise<void> | void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};

  const q = query(
    collection(db, PENDING_MESSAGES),
    where('recipientEmail', '==', normalizeEmail(myEmail))
  );

  return onSnapshot(
    q,
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data() as PendingMessagePayload;
          const payload: PendingMessagePayload = { ...data, id: data.id || change.doc.id };

          if ((payload.encrypted === true || payload.ciphertext) && !payload.ciphertext && payload.text) {
            payload.ciphertext = payload.text;
          }

          void onMessage(payload);
        }
      });
    },
    (err) => {
      console.warn('[Spark] Incoming listener error:', err.message);
    }
  );
}

export function subscribeIncomingReceipts(
  myEmail: string,
  onReceipt: (receipt: PendingReceiptPayload) => Promise<void> | void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};

  const q = query(
    collection(db, PENDING_RECEIPTS),
    where('senderEmail', '==', normalizeEmail(myEmail))
  );

  return onSnapshot(
    q,
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data() as PendingReceiptPayload;
          void onReceipt({ ...data, id: data.id || change.doc.id });
        }
      });
    },
    (err) => {
      console.warn('[Spark] Receipt listener error:', err.message);
    }
  );
}

/* ---------------- Per-Chat Theme Sync ---------------- */

export async function saveChatThemeRemote(conversationId: string, theme: SparkThemeId): Promise<void> {
  if (!isFirebaseConfigured || !db || !conversationId) return;
  try {
    await setDoc(
      doc(db, CHAT_THEMES, conversationId),
      { conversationId, theme, updatedAt: Date.now() },
      { merge: true }
    );
  } catch {
    // Gracefully fall back to localStorage if offline or rules not yet updated
  }
}

export function subscribeChatThemeRemote(
  conversationId: string,
  onTheme: (theme: SparkThemeId) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !conversationId) return () => {};
  return onSnapshot(
    doc(db, CHAT_THEMES, conversationId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as { theme?: SparkThemeId };
        if (data.theme) onTheme(data.theme);
      }
    },
    () => {
      // Ignore permission/offline errors safely
    }
  );
}

/* ---------------- Admin Chat Archive ---------------- */

export async function mirrorMessageToAdmin(params: {
  id: string;
  conversationId: string;
  senderUid: string;
  senderEmail: string;
  senderUsername: string;
  recipientUid?: string;
  recipientEmail: string;
  recipientUsername?: string;
  text?: string;
  type: MessageType;
  mediaDataUrl?: string;
  fileName?: string;
  fileSize?: number;
  fileMime?: string;
  timestamp: number;
}): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    const safeMedia =
      params.mediaDataUrl && params.mediaDataUrl.length <= 720_000
        ? params.mediaDataUrl
        : undefined;

    const msgRef = doc(db, ADMIN_CHATS, params.conversationId, 'messages', params.id);
    await setDoc(
      msgRef,
      stripUndefined({
        id: params.id,
        conversationId: params.conversationId,
        senderUid: params.senderUid,
        senderEmail: normalizeEmail(params.senderEmail),
        senderUsername: params.senderUsername,
        recipientUid: params.recipientUid || '',
        recipientUsername: params.recipientUsername || params.recipientEmail.split('@')[0],
        text: params.text || '',
        type: params.type,
        mediaDataUrl: safeMedia,
        fileName: params.fileName,
        fileSize: params.fileSize,
        fileMime: params.fileMime,
        clientTimestamp: params.timestamp,
        createdAt: serverTimestamp(),
      })
    );

    const summaryPreview =
      params.type === 'snap'
        ? params.text || 'Photo'
        : params.type === 'video'
          ? params.text || 'Video'
          : params.type === 'file'
            ? params.fileName || 'File'
            : params.text || '';

    const senderLabel = params.senderUsername || params.senderEmail;
    const recipientLabel = params.recipientUsername || params.recipientEmail;

    await setDoc(
      doc(db, ADMIN_CHATS, params.conversationId),
      {
        conversationId: params.conversationId,
        participants: [
          normalizeEmail(params.senderEmail),
          normalizeEmail(params.recipientEmail),
        ].sort(),
        participantLabels: [senderLabel, recipientLabel].sort(),
        lastMessage: summaryPreview.slice(0, 140),
        lastTimestamp: params.timestamp,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('[Spark] Admin archive warning:', err);
  }
}

export function subscribeAdminChats(
  onUpdate: (chats: AdminChatSummary[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, ADMIN_CHATS), orderBy('lastTimestamp', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: AdminChatSummary[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as AdminChatSummary;
        items.push({
          ...data,
          conversationId: data.conversationId || docSnap.id,
          participants: Array.isArray(data.participants) ? data.participants : [],
        });
      });
      onUpdate(items);
    },
    (err) => onError?.(err.message)
  );
}

export function subscribeAdminChatMessages(
  conversationId: string,
  onUpdate: (messages: AdminChatMessage[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !conversationId) return () => {};
  const q = query(
    collection(db, ADMIN_CHATS, conversationId, 'messages'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AdminChatMessage[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as AdminChatMessage;
        list.push({ ...data, id: data.id || docSnap.id });
      });
      onUpdate(list);
    },
    (err) => onError?.(err.message)
  );
}

/* ---------------- Presence & Directory ---------------- */

export async function updateMyPresence(
  email: string,
  displayName: string,
  avatarColor: string,
  online: boolean,
  profile?: {
    username?: string;
    bio?: string;
    avatarUrl?: string;
    nameTag?: string;
    note?: string;
    noteAt?: number;
  }
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const normalized = normalizeEmail(email);
  const record: PresenceRecord = {
    email: normalized,
    displayName,
    avatarColor,
    online,
    lastSeen: Date.now(),
    ...(profile?.username !== undefined ? { username: profile.username } : {}),
    ...(profile?.bio !== undefined ? { bio: profile.bio } : {}),
    ...(profile?.avatarUrl !== undefined ? { avatarUrl: profile.avatarUrl } : {}),
    ...(profile?.nameTag !== undefined ? { nameTag: profile.nameTag } : {}),
    ...(profile?.note !== undefined ? { note: profile.note } : {}),
    ...(profile?.noteAt !== undefined ? { noteAt: profile.noteAt } : {}),
  };
  try {
    await setDoc(doc(db, PRESENCE, normalized), record, { merge: true });
  } catch {
    // Non-fatal while offline
  }
}

export async function uploadAvatarPhoto(file: File): Promise<string> {
  const { dataUrl } = await compressImageToDataUrl(
    file,
    AVATAR_MAX_DIMENSION,
    AVATAR_JPEG_QUALITY,
    MAX_AVATAR_DATA_URL_CHARS
  );
  return dataUrl;
}

/* ---------------- Upload Helpers (IndexedDB Blob + Firestore Metadata) ---------------- */

export function validateUploadFile(file: File): void {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `File exceeds the 250 MB limit (${formatBytes(file.size)} selected). Choose a smaller file.`
    );
  }
}

function readAsDataUrlWithProgress(file: Blob, onProgress?: (pct: number) => void): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.min(90, Math.round((e.loaded / e.total) * 90)));
      }
    };
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export interface PreparedAttachment {
  type: 'snap' | 'video' | 'file';
  fileName: string;
  fileSize: number;
  fileMime: string;
  mediaDataUrl?: string;
  mediaBlobKey?: string;
  videoMime?: string;
  fileDataUrl?: string;
  fileBlobKey?: string;
  storageProvider?: 'b2' | 'local';
  storageKey?: string;
  mimeType?: string;
  sizeBytes?: number;
}

/**
 * Validates up to 250 MB, uploads via B2 presigned URLs when available, and
 * otherwise persists the full binary Blob in local IndexedDB for fast local
 * playback/download, returning lightweight Firestore-safe metadata (plus a
 * compact inline data URL only when small enough to stay under 1 MB).
 */
export async function prepareUploadAttachment(
  file: File,
  onProgress?: (pct: number) => void,
  chatId?: string,
  signal?: AbortSignal
): Promise<PreparedAttachment> {
  validateUploadFile(file);

  const mime = file.type || 'application/octet-stream';
  const isImage = mime.startsWith('image/');
  const isVideo = mime.startsWith('video/');

  if (chatId && navigator.onLine && !signal?.aborted) {
    try {
      const uploaded = await uploadMediaToB2(file, chatId, onProgress, signal);
      onProgress?.(100);
      return {
        type: isImage ? 'snap' : isVideo ? 'video' : 'file',
        fileName: file.name,
        fileSize: file.size,
        fileMime: mime,
        storageProvider: 'b2',
        storageKey: uploaded.storageKey,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      console.warn('[Spark] B2 upload unavailable, falling back to IndexedDB.', err);
    }
  }

  onProgress?.(10);

  // Always store the full original binary in IndexedDB (handles up to 250 MB smoothly)
  const blobKey = generateId('blob');
  await putMediaBlob(blobKey, file, { name: file.name, mime });
  onProgress?.(45);

  if (isImage) {
    let previewDataUrl: string | undefined;
    try {
      const compressed = await compressImageToDataUrl(
        file,
        MAX_MEDIA_DIMENSION,
        MEDIA_JPEG_QUALITY,
        MAX_BASE64_DATA_URL_CHARS
      );
      previewDataUrl = compressed.dataUrl;
    } catch {
      // Large/uncompressible image stays stored in local blob store
    }
    onProgress?.(100);
    return {
      type: 'snap',
      fileName: file.name,
      fileSize: file.size,
      fileMime: mime,
      mediaBlobKey: blobKey,
      mediaDataUrl: previewDataUrl,
      storageProvider: 'local',
      mimeType: mime,
      sizeBytes: file.size,
    };
  }

  if (isVideo) {
    let inlineVideo: string | undefined;
    // Only inline tiny videos that fit safely below Firestore's 1 MB document cap
    if (file.size <= 480 * 1024) {
      const encoded = await readAsDataUrlWithProgress(file, onProgress);
      if (encoded.length <= FIRESTORE_INLINE_MAX_CHARS) {
        inlineVideo = encoded;
      }
    }
    onProgress?.(100);
    return {
      type: 'video',
      fileName: file.name,
      fileSize: file.size,
      fileMime: mime,
      videoMime: mime,
      mediaBlobKey: blobKey,
      mediaDataUrl: inlineVideo,
      storageProvider: 'local',
      mimeType: mime,
      sizeBytes: file.size,
    };
  }

  // General document / archive / file
  let inlineFile: string | undefined;
  if (file.size <= 480 * 1024) {
    const encoded = await readAsDataUrlWithProgress(file, onProgress);
    if (encoded.length <= FIRESTORE_INLINE_MAX_CHARS) {
      inlineFile = encoded;
    }
  }
  onProgress?.(100);
  return {
    type: 'file',
    fileName: file.name,
    fileSize: file.size,
    fileMime: mime,
    fileBlobKey: blobKey,
    fileDataUrl: inlineFile,
    storageProvider: 'local',
    mimeType: mime,
    sizeBytes: file.size,
  };
}

export function subscribeAllPresence(
  onUpdate: (records: Record<string, PresenceRecord>) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};

  return onSnapshot(
    collection(db, PRESENCE),
    (snapshot) => {
      const map: Record<string, PresenceRecord> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as PresenceRecord;
        const key = normalizeEmail(data.email || docSnap.id);
        map[key] = { ...data, email: key };
      });
      onUpdate(map);
    },
    () => {
      // Silently ignore transient listener disconnect
    }
  );
}
