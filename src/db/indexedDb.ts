import type {
  Conversation,
  LocalBackupBundle,
  LocalMessage,
  MessageStatus,
  OutboxEntry,
} from '../lib/types';
import { deleteB2Object } from '../services/mediaStorage';

const DB_NAME = 'spark_local_messenger_v1';
const DB_VERSION = 2;

const STORES = {
  conversations: 'conversations',
  messages: 'messages',
  outbox: 'outbox',
  meta: 'meta',
  mediaBlobs: 'mediaBlobs',
} as const;

export interface StoredMediaBlob {
  key: string;
  blob: Blob;
  mime: string;
  name?: string;
  size: number;
  createdAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
const objectUrlCache = new Map<string, string>();

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const database = req.result;

      if (!database.objectStoreNames.contains(STORES.conversations)) {
        database.createObjectStore(STORES.conversations, { keyPath: 'id' });
      }

      if (!database.objectStoreNames.contains(STORES.messages)) {
        const msgStore = database.createObjectStore(STORES.messages, { keyPath: 'id' });
        msgStore.createIndex('conversationId', 'conversationId', { unique: false });
        msgStore.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!database.objectStoreNames.contains(STORES.outbox)) {
        database.createObjectStore(STORES.outbox, { keyPath: 'id' });
      }

      if (!database.objectStoreNames.contains(STORES.meta)) {
        database.createObjectStore(STORES.meta, { keyPath: 'key' });
      }

      if (!database.objectStoreNames.contains(STORES.mediaBlobs)) {
        database.createObjectStore(STORES.mediaBlobs, { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open local IndexedDB database.'));
    };
  });

  return dbPromise;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed.'));
  });
}

/* ---------------- Media Blob Storage (up to 25 MB per file) ---------------- */

export async function putMediaBlob(
  key: string,
  blob: Blob,
  meta?: { name?: string; mime?: string }
): Promise<string> {
  const database = await openDb();
  const tx = database.transaction(STORES.mediaBlobs, 'readwrite');
  const record: StoredMediaBlob = {
    key,
    blob,
    mime: meta?.mime || blob.type || 'application/octet-stream',
    name: meta?.name,
    size: blob.size,
    createdAt: Date.now(),
  };
  tx.objectStore(STORES.mediaBlobs).put(record);
  await txDone(tx);

  const existingUrl = objectUrlCache.get(key);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
  }
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(key, url);
  return url;
}

export async function getMediaBlob(key: string): Promise<StoredMediaBlob | undefined> {
  const database = await openDb();
  const tx = database.transaction(STORES.mediaBlobs, 'readonly');
  return (await requestToPromise(tx.objectStore(STORES.mediaBlobs).get(key))) as
    | StoredMediaBlob
    | undefined;
}

export async function getMediaObjectUrl(key: string): Promise<string | undefined> {
  const cached = objectUrlCache.get(key);
  if (cached) return cached;
  const record = await getMediaBlob(key);
  if (!record?.blob) return undefined;
  const url = URL.createObjectURL(record.blob);
  objectUrlCache.set(key, url);
  return url;
}

export async function deleteMediaBlob(key: string): Promise<void> {
  const existingUrl = objectUrlCache.get(key);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    objectUrlCache.delete(key);
  }
  const database = await openDb();
  const tx = database.transaction(STORES.mediaBlobs, 'readwrite');
  tx.objectStore(STORES.mediaBlobs).delete(key);
  await txDone(tx);
}

/* ---------------- Conversations ---------------- */

export async function getAllConversations(): Promise<Conversation[]> {
  const database = await openDb();
  const tx = database.transaction(STORES.conversations, 'readonly');
  const items = await requestToPromise(tx.objectStore(STORES.conversations).getAll());
  return (items as Conversation[]).sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.lastMessageAt - a.lastMessageAt;
  });
}

export async function getConversation(id: string): Promise<Conversation | undefined> {
  const database = await openDb();
  const tx = database.transaction(STORES.conversations, 'readonly');
  return (await requestToPromise(tx.objectStore(STORES.conversations).get(id))) as
    | Conversation
    | undefined;
}

export async function putConversation(conv: Conversation): Promise<void> {
  const database = await openDb();
  const tx = database.transaction(STORES.conversations, 'readwrite');
  tx.objectStore(STORES.conversations).put(conv);
  await txDone(tx);
}

export async function deleteConversation(id: string): Promise<void> {
  const database = await openDb();
  const tx = database.transaction(
    [STORES.conversations, STORES.messages, STORES.outbox, STORES.mediaBlobs],
    'readwrite'
  );
  tx.objectStore(STORES.conversations).delete(id);

  const msgStore = tx.objectStore(STORES.messages);
  const blobStore = tx.objectStore(STORES.mediaBlobs);
  const idx = msgStore.index('conversationId');
  const msgs = (await requestToPromise(idx.getAll(id))) as LocalMessage[];
  for (const m of msgs) {
    if (m.mediaBlobKey) {
      blobStore.delete(m.mediaBlobKey);
      const u = objectUrlCache.get(m.mediaBlobKey);
      if (u) {
        URL.revokeObjectURL(u);
        objectUrlCache.delete(m.mediaBlobKey);
      }
    }
    if (m.fileBlobKey) {
      blobStore.delete(m.fileBlobKey);
      const u = objectUrlCache.get(m.fileBlobKey);
      if (u) {
        URL.revokeObjectURL(u);
        objectUrlCache.delete(m.fileBlobKey);
      }
    }
    msgStore.delete(m.id);
  }

  const outboxStore = tx.objectStore(STORES.outbox);
  const outboxItems = (await requestToPromise(outboxStore.getAll())) as OutboxEntry[];
  for (const item of outboxItems) {
    if (item.conversationId === id) {
      outboxStore.delete(item.id);
    }
  }

  await txDone(tx);
}

/* ---------------- Messages ---------------- */

export async function getMessagesForConversation(conversationId: string): Promise<LocalMessage[]> {
  const database = await openDb();
  const tx = database.transaction(STORES.messages, 'readonly');
  const idx = tx.objectStore(STORES.messages).index('conversationId');
  const items = (await requestToPromise(idx.getAll(conversationId))) as LocalMessage[];
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getMessageById(id: string): Promise<LocalMessage | undefined> {
  const database = await openDb();
  const tx = database.transaction(STORES.messages, 'readonly');
  return (await requestToPromise(tx.objectStore(STORES.messages).get(id))) as
    | LocalMessage
    | undefined;
}

export async function putMessage(msg: LocalMessage): Promise<void> {
  const database = await openDb();
  const tx = database.transaction(STORES.messages, 'readwrite');
  tx.objectStore(STORES.messages).put(msg);
  await txDone(tx);
}

export async function updateMessageStatus(
  messageId: string,
  status: MessageStatus
): Promise<LocalMessage | undefined> {
  const database = await openDb();
  const tx = database.transaction(STORES.messages, 'readwrite');
  const store = tx.objectStore(STORES.messages);
  const existing = (await requestToPromise(store.get(messageId))) as LocalMessage | undefined;
  if (!existing) {
    await txDone(tx);
    return undefined;
  }

  const rank: Record<MessageStatus, number> = {
    queued: 0,
    sent: 1,
    delivered: 2,
    read: 3,
  };
  if (rank[status] < rank[existing.status]) {
    await txDone(tx);
    return existing;
  }

  const updated: LocalMessage = { ...existing, status };
  store.put(updated);
  await txDone(tx);
  return updated;
}

export async function markSnapViewed(messageId: string): Promise<LocalMessage | undefined> {
  const database = await openDb();
  const tx = database.transaction([STORES.messages, STORES.mediaBlobs], 'readwrite');
  const store = tx.objectStore(STORES.messages);
  const existing = (await requestToPromise(store.get(messageId))) as LocalMessage | undefined;
  if (!existing) {
    await txDone(tx);
    return undefined;
  }
  if (existing.viewOnce) {
    if (existing.storageProvider === 'b2' && existing.storageKey) {
      void deleteB2Object(existing.storageKey).catch((err) => {
        console.warn('[Spark] Failed to revoke view-once object:', err);
      });
    } else if (existing.mediaBlobKey) {
      tx.objectStore(STORES.mediaBlobs).delete(existing.mediaBlobKey);
      const u = objectUrlCache.get(existing.mediaBlobKey);
      if (u) {
        URL.revokeObjectURL(u);
        objectUrlCache.delete(existing.mediaBlobKey);
      }
    }
  }
  const updated: LocalMessage = {
    ...existing,
    viewedAt: Date.now(),
    opened: true,
    mediaDataUrl: existing.viewOnce ? undefined : existing.mediaDataUrl,
    mediaUrl: existing.viewOnce ? undefined : existing.mediaUrl,
    mediaBlobKey: existing.viewOnce ? undefined : existing.mediaBlobKey,
    storageKey: existing.viewOnce ? undefined : existing.storageKey,
    storageProvider: existing.viewOnce ? undefined : existing.storageProvider,
  };
  store.put(updated);
  await txDone(tx);
  return updated;
}

export async function deleteLocalMessage(messageId: string): Promise<void> {
  const database = await openDb();
  const tx = database.transaction([STORES.messages, STORES.outbox, STORES.mediaBlobs], 'readwrite');
  const msgStore = tx.objectStore(STORES.messages);
  const existing = (await requestToPromise(msgStore.get(messageId))) as LocalMessage | undefined;
  if (existing?.mediaBlobKey) {
    tx.objectStore(STORES.mediaBlobs).delete(existing.mediaBlobKey);
  }
  if (existing?.fileBlobKey) {
    tx.objectStore(STORES.mediaBlobs).delete(existing.fileBlobKey);
  }
  msgStore.delete(messageId);
  tx.objectStore(STORES.outbox).delete(messageId);
  await txDone(tx);
}

/* ---------------- Offline Outbox Queue ---------------- */

export async function getOutboxEntries(): Promise<OutboxEntry[]> {
  const database = await openDb();
  const tx = database.transaction(STORES.outbox, 'readonly');
  const items = (await requestToPromise(tx.objectStore(STORES.outbox).getAll())) as OutboxEntry[];
  return items.sort((a, b) => a.queuedAt - b.queuedAt);
}

export async function putOutboxEntry(entry: OutboxEntry): Promise<void> {
  const database = await openDb();
  const tx = database.transaction(STORES.outbox, 'readwrite');
  tx.objectStore(STORES.outbox).put(entry);
  await txDone(tx);
}

export async function deleteOutboxEntry(id: string): Promise<void> {
  const database = await openDb();
  const tx = database.transaction(STORES.outbox, 'readwrite');
  tx.objectStore(STORES.outbox).delete(id);
  await txDone(tx);
}

/* ---------------- Meta ---------------- */

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const database = await openDb();
  const tx = database.transaction(STORES.meta, 'readonly');
  const record = (await requestToPromise(tx.objectStore(STORES.meta).get(key))) as
    | { key: string; value: T }
    | undefined;
  return record?.value;
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const database = await openDb();
  const tx = database.transaction(STORES.meta, 'readwrite');
  tx.objectStore(STORES.meta).put({ key, value });
  await txDone(tx);
}

/* ---------------- Storage Stats & Backup / Restore ---------------- */

export async function getLocalStorageStats(): Promise<{
  conversationCount: number;
  messageCount: number;
  outboxCount: number;
  approxBytes: number;
}> {
  const database = await openDb();
  const tx = database.transaction(
    [STORES.conversations, STORES.messages, STORES.outbox, STORES.mediaBlobs],
    'readonly'
  );
  const [conversations, messages, outbox, blobs] = await Promise.all([
    requestToPromise(tx.objectStore(STORES.conversations).getAll()),
    requestToPromise(tx.objectStore(STORES.messages).getAll()),
    requestToPromise(tx.objectStore(STORES.outbox).getAll()),
    requestToPromise(tx.objectStore(STORES.mediaBlobs).getAll()),
  ]);

  const jsonLen = JSON.stringify({ conversations, messages, outbox }).length;
  const blobBytes = (blobs as StoredMediaBlob[]).reduce((sum, b) => sum + (b.size || 0), 0);
  return {
    conversationCount: conversations.length,
    messageCount: messages.length,
    outboxCount: outbox.length,
    approxBytes: jsonLen + blobBytes,
  };
}

export async function exportBackupBundle(
  ownerEmail: string,
  displayName?: string
): Promise<LocalBackupBundle> {
  const database = await openDb();
  const tx = database.transaction([STORES.conversations, STORES.messages, STORES.outbox], 'readonly');
  const [conversations, messages, outbox] = await Promise.all([
    requestToPromise(tx.objectStore(STORES.conversations).getAll()),
    requestToPromise(tx.objectStore(STORES.messages).getAll()),
    requestToPromise(tx.objectStore(STORES.outbox).getAll()),
  ]);

  return {
    version: 1,
    exportedAt: Date.now(),
    ownerEmail,
    displayName,
    conversations: conversations as Conversation[],
    messages: messages as LocalMessage[],
    outbox: outbox as OutboxEntry[],
  };
}

export async function importBackupBundle(
  bundle: unknown
): Promise<{ conversationsImported: number; messagesImported: number }> {
  if (!bundle || typeof bundle !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  const data = bundle as Partial<LocalBackupBundle>;
  if (!Array.isArray(data.conversations) || !Array.isArray(data.messages)) {
    throw new Error('Backup file is missing conversations or messages arrays.');
  }

  const database = await openDb();
  const tx = database.transaction([STORES.conversations, STORES.messages, STORES.outbox], 'readwrite');
  const convStore = tx.objectStore(STORES.conversations);
  const msgStore = tx.objectStore(STORES.messages);
  const outboxStore = tx.objectStore(STORES.outbox);

  for (const c of data.conversations) {
    if (c && typeof c.id === 'string' && typeof c.peerEmail === 'string') {
      convStore.put(c);
    }
  }
  for (const m of data.messages) {
    if (m && typeof m.id === 'string' && typeof m.conversationId === 'string') {
      msgStore.put(m);
    }
  }
  if (Array.isArray(data.outbox)) {
    for (const o of data.outbox) {
      if (o && typeof o.id === 'string' && o.payload) {
        outboxStore.put(o);
      }
    }
  }

  await txDone(tx);
  return {
    conversationsImported: data.conversations.length,
    messagesImported: data.messages.length,
  };
}

export async function clearAllLocalData(): Promise<void> {
  objectUrlCache.forEach((url) => URL.revokeObjectURL(url));
  objectUrlCache.clear();
  const database = await openDb();
  const tx = database.transaction(
    [STORES.conversations, STORES.messages, STORES.outbox, STORES.meta, STORES.mediaBlobs],
    'readwrite'
  );
  tx.objectStore(STORES.conversations).clear();
  tx.objectStore(STORES.messages).clear();
  tx.objectStore(STORES.outbox).clear();
  tx.objectStore(STORES.meta).clear();
  tx.objectStore(STORES.mediaBlobs).clear();
  await txDone(tx);
}
