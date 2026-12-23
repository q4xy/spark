import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_CHANNELS } from '../lib/constants';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type { ChannelInfo, ChannelMessage } from '../lib/types';
import { generateId } from '../lib/utils';

const CHANNELS = 'channels';

export function subscribeChannels(onUpdate: (channels: ChannelInfo[]) => void): Unsubscribe {
  if (!isFirebaseConfigured || !db) {
    onUpdate(DEFAULT_CHANNELS.map((c) => ({ ...c })));
    return () => {};
  }

  return onSnapshot(
    collection(db, CHANNELS),
    (snapshot) => {
      const byId = new Map<string, ChannelInfo>();
      for (const def of DEFAULT_CHANNELS) {
        byId.set(def.id, { ...def });
      }
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<ChannelInfo>;
        const id = data.id || docSnap.id;
        byId.set(id, {
          id,
          name: data.name || id,
          topic: data.topic || 'Group channel',
          createdBy: data.createdBy,
          createdAt: data.createdAt,
        });
      });
      onUpdate(Array.from(byId.values()));
    },
    () => {
      onUpdate(DEFAULT_CHANNELS.map((c) => ({ ...c })));
    }
  );
}

export async function createChannel(name: string, topic: string, createdBy: string): Promise<ChannelInfo> {
  const cleanName = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_ ]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 24);
  if (!cleanName) throw new Error('Enter a valid channel name.');

  const channel: ChannelInfo = {
    id: cleanName,
    name: cleanName,
    topic: topic.trim().slice(0, 80) || 'Group channel',
    createdBy,
    createdAt: Date.now(),
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, CHANNELS, channel.id), channel);
  }
  return channel;
}

export function subscribeChannelMessages(
  channelId: string,
  onUpdate: (messages: ChannelMessage[]) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db || !channelId) return () => {};

  const q = query(
    collection(db, CHANNELS, channelId, 'messages'),
    orderBy('createdAt', 'asc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChannelMessage[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as ChannelMessage;
        list.push({ ...data, id: data.id || docSnap.id });
      });
      onUpdate(list);
    },
    (err) => {
      console.warn('[Spark] Channel listener warning:', err.message);
    }
  );
}

export async function sendChannelMessage(
  msg: Omit<ChannelMessage, 'id' | 'createdAt'>
): Promise<ChannelMessage> {
  const id = generateId('chmsg');
  const full: ChannelMessage = {
    ...msg,
    id,
    createdAt: Date.now(),
  };

  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(full)) {
    if (v !== undefined) cleaned[k] = v;
  }

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, CHANNELS, msg.channelId, 'messages', id), cleaned);
  }
  return full;
}

export async function deleteChannelMessage(channelId: string, messageId: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  try {
    await deleteDoc(doc(db, CHANNELS, channelId, 'messages', messageId));
  } catch {
    // Ignore if already deleted
  }
}
