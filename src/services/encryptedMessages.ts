import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type { MessageType, PendingMessagePayload } from '../lib/types';
import { decryptMessage, encryptMessage, deriveConversationKey } from '../utils/crypto.js';

export const ENCRYPTED_MESSAGES = 'encrypted_messages';

export interface EncryptedMessageRecord {
  id: string;
  chatId: string;
  senderId: string;
  receiverId: string;
  ciphertext: string;
  iv: string;
  encrypted: boolean;
  createdAt: number;
  type?: MessageType;
  senderEmail?: string;
  receiverEmail?: string;
  fileName?: string;
  fileSize?: number;
  fileMime?: string;
}

function logCryptoError(action: string, context: Record<string, unknown>, err: unknown): void {
  console.error(`[Spark] FAILED to ${action}`, {
    ...context,
    code: (err as { code?: string })?.code,
    message: err instanceof Error ? err.message : String(err),
  });
}

export async function publishEncryptedMessage(params: {
  messageId: string;
  chatId: string;
  senderId: string;
  receiverId: string;
  text: string;
  type: MessageType;
  senderEmail: string;
  receiverEmail: string;
  createdAt: number;
  fileName?: string;
  fileSize?: number;
  fileMime?: string;
}): Promise<{ ciphertext: string; iv: string }> {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured; cannot write encrypted_messages.');
  }

  const key = await deriveConversationKey(params.senderId, params.receiverId);
  const { ciphertext, iv } = await encryptMessage(params.text || '', key);

  const data = {
    chatId: params.chatId,
    senderId: params.senderId,
    receiverId: params.receiverId,
    ciphertext,
    iv,
    encrypted: true,
    createdAt: params.createdAt,
    type: params.type,
    senderEmail: params.senderEmail,
    receiverEmail: params.receiverEmail,
    ...(params.fileName !== undefined ? { fileName: params.fileName } : {}),
    ...(params.fileSize !== undefined ? { fileSize: params.fileSize } : {}),
    ...(params.fileMime !== undefined ? { fileMime: params.fileMime } : {}),
  };

  try {
    await setDoc(doc(db, ENCRYPTED_MESSAGES, params.messageId), data);
  } catch (err) {
    logCryptoError('write encrypted_messages document', {
      messageId: params.messageId,
      chatId: params.chatId,
      senderId: params.senderId,
      receiverId: params.receiverId,
      createdAt: params.createdAt,
    }, err);
    throw err;
  }

  return { ciphertext, iv };
}

function mapDoc(docId: string, data: Record<string, unknown>): EncryptedMessageRecord {
  return {
    id: docId,
    chatId: String(data.chatId || ''),
    senderId: String(data.senderId || ''),
    receiverId: String(data.receiverId || ''),
    ciphertext: String(data.ciphertext || ''),
    iv: String(data.iv || ''),
    encrypted: data.encrypted === true,
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
    type: (data.type as MessageType | undefined) || 'text',
    senderEmail: data.senderEmail ? String(data.senderEmail) : undefined,
    receiverEmail: data.receiverEmail ? String(data.receiverEmail) : undefined,
    fileName: data.fileName ? String(data.fileName) : undefined,
    fileSize: typeof data.fileSize === 'number' ? data.fileSize : undefined,
    fileMime: data.fileMime ? String(data.fileMime) : undefined,
  };
}

export function subscribeEncryptedMessages(
  onUpdate: (messages: EncryptedMessageRecord[]) => void,
  onError?: (message: string) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};

  const q = query(
    collection(db, ENCRYPTED_MESSAGES),
    orderBy('createdAt', 'desc'),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: EncryptedMessageRecord[] = [];
      snapshot.forEach((docSnap) => {
        list.push(mapDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      onUpdate(list);
    },
    (err) => {
      console.error('[Spark] encrypted_messages subscription error:', err.message);
      onError?.(err.message);
    }
  );
}

export function subscribeEncryptedThread(
  chatId: string,
  onUpdate: (messages: EncryptedMessageRecord[]) => void,
  onError?: (message: string) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !chatId) return () => {};

  const q = query(
    collection(db, ENCRYPTED_MESSAGES),
    where('chatId', '==', chatId),
    orderBy('createdAt', 'asc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: EncryptedMessageRecord[] = [];
      snapshot.forEach((docSnap) => {
        list.push(mapDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      onUpdate(list);
    },
    (err) => {
      console.error('[Spark] encrypted_messages thread subscription error:', err.message);
      onError?.(err.message);
    }
  );
}

export async function decryptEncryptedMessage(
  record: EncryptedMessageRecord
): Promise<string | null> {
  if (!record.ciphertext || !record.iv) return null;

  try {
    const key = await deriveConversationKey(record.senderId, record.receiverId);
    return await decryptMessage({ ciphertext: record.ciphertext, iv: record.iv }, key);
  } catch (err) {
    logCryptoError('decrypt encrypted_messages document', {
      messageId: record.id,
      chatId: record.chatId,
    }, err);
    return null;
  }
}

export function isEncryptedPayload(payload: PendingMessagePayload): boolean {
  return payload.encrypted === true || (!!payload.ciphertext && !!payload.iv);
}

export async function decryptIncomingPayload(
  payload: PendingMessagePayload
): Promise<string | undefined> {
  if (!isEncryptedPayload(payload)) return payload.text;

  const ciphertext = payload.ciphertext || payload.text;
  const { iv, senderId, receiverId } = payload;

  if (!ciphertext || !iv || !senderId || !receiverId) {
    const err = new Error('Encrypted pending message is missing ciphertext, IV, or participant UIDs');
    console.error('[Spark] Decrypt failed:', { messageId: payload.id, senderId, receiverId, err });
    return undefined;
  }

  try {
    const key = await deriveConversationKey(senderId, receiverId);
    return await decryptMessage({ ciphertext, iv }, key);
  } catch (err) {
    console.error('[Spark] Decrypt failed:', { messageId: payload.id, senderId, receiverId, err });
    return undefined;
  }
}