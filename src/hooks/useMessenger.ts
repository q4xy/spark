import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearAllLocalData,
  deleteConversation,
  deleteLocalMessage,
  deleteOutboxEntry,
  exportBackupBundle,
  getAllConversations,
  getConversation,
  getLocalStorageStats,
  getMessageById,
  getMessagesForConversation,
  getOutboxEntries,
  importBackupBundle,
  markSnapViewed,
  putConversation,
  putMessage,
  putOutboxEntry,
  updateMessageStatus,
} from '../db/indexedDb';
import {
  SANDBOX_CONVERSATIONS,
  SANDBOX_MESSAGES,
  SANDBOX_PRESENCE,
} from '../data/sandboxData';
import {
  CHAT_THEMES_STORAGE_KEY,
  PRESENCE_HEARTBEAT_MS,
  SAVED_MESSAGES_PEER_EMAIL,
  type SparkThemeId,
} from '../lib/constants';
import { isFirebaseConfigured } from '../lib/firebase';
import type {
  Conversation,
  LocalMessage,
  MessageType,
  PendingMessagePayload,
  PresenceRecord,
  ToastItem,
} from '../lib/types';
import {
  generateId,
  getAvatarColor,
  getConversationId,
  getDisplayNameFromEmail,
  normalizeEmail,
} from '../lib/utils';
import {
  deletePendingMessage,
  deletePendingReceipt,
  mirrorMessageToAdmin,
  saveChatThemeRemote,
  sendReceipt,
  subscribeAllPresence,
  subscribeChatThemeRemote,
  subscribeIncomingMessages,
  subscribeIncomingReceipts,
  updateMyPresence,
  writePendingMessage,
} from '../services/relay';
import { showLocalNotification, subscribeForegroundPush } from '../services/notifications';
import {
  decryptIncomingPayload,
  isEncryptedPayload,
  publishEncryptedMessage,
} from '../services/encryptedMessages';
import { getUserIdByEmail } from '../services/users';

function loadSavedChatThemes(): Record<string, SparkThemeId> {
  try {
    const raw = window.localStorage.getItem(CHAT_THEMES_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, SparkThemeId>;
  } catch {
    return {};
  }
}

interface UseMessengerOptions {
  enabled: boolean;
  myUid: string;
  myEmail: string;
  myDisplayName: string;
  myUsername: string;
  myBio: string;
  myAvatarColor: string;
  myAvatarUrl: string;
  isSandbox: boolean;
}

export function useMessenger({
  enabled,
  myUid,
  myEmail,
  myDisplayName,
  myUsername,
  myBio,
  myAvatarColor,
  myAvatarUrl,
  isSandbox,
}: UseMessengerOptions) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, LocalMessage[]>>({});
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceRecord>>({});
  const [chatThemes, setChatThemes] = useState<Record<string, SparkThemeId>>(loadSavedChatThemes);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(true);
  const [pendingOutboxCount, setPendingOutboxCount] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const activeConvRef = useRef<string | null>(null);
  activeConvRef.current = activeConversationId;

  const isFlushingRef = useRef(false);
  const me = normalizeEmail(myEmail);
  const savedConvId = me ? `saved__${me}` : 'saved__local';

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'neutral') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshConversations = useCallback(async () => {
    const list = await getAllConversations();
    setConversations(list);
    return list;
  }, []);

  const refreshOutboxCount = useCallback(async () => {
    const items = await getOutboxEntries();
    setPendingOutboxCount(items.length);
  }, []);

  /* ---------------- Per-Chat Theme Selection ---------------- */
  const setChatTheme = useCallback(
    (conversationId: string, theme: SparkThemeId) => {
      setChatThemes((prev) => {
        const next = { ...prev, [conversationId]: theme };
        try {
          window.localStorage.setItem(CHAT_THEMES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      if (!isSandbox && isFirebaseConfigured) {
        void saveChatThemeRemote(conversationId, theme);
      }
    },
    [isSandbox]
  );

  // Sync active conversation's theme from Firestore when available
  useEffect(() => {
    if (!enabled || !activeConversationId || isSandbox || !isFirebaseConfigured) return;
    return subscribeChatThemeRemote(activeConversationId, (remoteTheme) => {
      setChatThemes((prev) => {
        if (prev[activeConversationId] === remoteTheme) return prev;
        const next = { ...prev, [activeConversationId]: remoteTheme };
        try {
          window.localStorage.setItem(CHAT_THEMES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    });
  }, [activeConversationId, enabled, isSandbox]);

  /* ---------------- Initial Local Load (IndexedDB) + Saved Messages ---------------- */
  useEffect(() => {
    if (!enabled || !me) return;
    let cancelled = false;

    async function bootstrap() {
      setIsBootstrapping(true);
      try {
        const existingSaved = await getConversation(savedConvId);
        if (!existingSaved) {
          await putConversation({
            id: savedConvId,
            peerEmail: SAVED_MESSAGES_PEER_EMAIL,
            peerDisplayName: 'Saved Messages',
            peerUsername: 'you',
            peerAvatarColor: '#15803d',
            lastMessageText: 'Save notes, photos, videos, and files',
            lastMessageType: 'text',
            lastMessageSenderEmail: me,
            lastMessageAt: Date.now() - 1000,
            unreadCount: 0,
            pinned: true,
            isSavedMessages: true,
          });
        }

        let convs = await getAllConversations();

        if (isSandbox && convs.length <= 1) {
          for (const c of SANDBOX_CONVERSATIONS) {
            await putConversation(c);
            const msgs = SANDBOX_MESSAGES[c.id] || [];
            for (const m of msgs) {
              await putMessage(m);
            }
          }
          convs = await getAllConversations();
        }

        if (isSandbox) {
          setPresenceMap(SANDBOX_PRESENCE);
        }

        if (!cancelled) {
          setConversations(convs);
          await refreshOutboxCount();
          if (convs.length > 0 && window.innerWidth >= 768 && !activeConvRef.current) {
            const preferred = convs.find((c) => !c.isSavedMessages) || convs[0];
            setActiveConversationId(preferred.id);
            const msgs = await getMessagesForConversation(preferred.id);
            if (!cancelled) {
              setMessagesByConv((prev) => ({ ...prev, [preferred.id]: msgs }));
            }
          }
        }
      } catch (err) {
        console.error('[Spark] Local DB init failed:', err);
      } finally {
        if (!cancelled) setIsBootstrapping(false);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [enabled, me, isSandbox, savedConvId, refreshOutboxCount]);

  /* ---------------- Open Conversation ---------------- */
  const openConversation = useCallback(
    async (conversationId: string | null) => {
      setActiveConversationId(conversationId);
      if (!conversationId) return;

      const msgs = await getMessagesForConversation(conversationId);
      setMessagesByConv((prev) => ({ ...prev, [conversationId]: msgs }));

      const conv = await getConversation(conversationId);
      if (conv && conv.unreadCount > 0) {
        await putConversation({ ...conv, unreadCount: 0 });
        await refreshConversations();
      }

      if (!isSandbox && isFirebaseConfigured && conv && !conv.isSavedMessages) {
        const unreadIncoming = msgs.filter(
          (m) => m.senderEmail !== me && m.status !== 'read'
        );
        for (const msg of unreadIncoming) {
          await updateMessageStatus(msg.id, 'read');
          void sendReceipt(msg.id, conversationId, msg.senderEmail, me, 'read');
        }
        if (unreadIncoming.length > 0) {
          const refreshed = await getMessagesForConversation(conversationId);
          setMessagesByConv((prev) => ({ ...prev, [conversationId]: refreshed }));
        }
      }
    },
    [isSandbox, me, refreshConversations]
  );

  /* ---------------- Flush Offline Outbox Queue ---------------- */
  const flushOutbox = useCallback(async () => {
    if (isSandbox || !isFirebaseConfigured || !navigator.onLine || isFlushingRef.current) return;
    isFlushingRef.current = true;
    try {
      const entries = await getOutboxEntries();
      if (entries.length === 0) return;

      let sentAny = false;
      for (const entry of entries) {
        try {
          await writePendingMessage(entry.payload);
          await deleteOutboxEntry(entry.id);
          const updatedMsg = await updateMessageStatus(entry.id, 'sent');
          const localMessage = await getMessageById(entry.id);

          void mirrorMessageToAdmin({
            id: entry.payload.id,
            conversationId: entry.payload.conversationId,
            senderUid: myUid,
            senderEmail: entry.payload.senderEmail,
            senderUsername: myUsername,
            recipientEmail: entry.payload.recipientEmail,
            recipientUsername: presenceMap[entry.payload.recipientEmail]?.username,
            text: localMessage?.text ?? (entry.payload.encrypted ? '' : entry.payload.text),
            type: entry.payload.type,
            mediaDataUrl: entry.payload.mediaDataUrl || entry.payload.fileDataUrl,
            fileName: entry.payload.fileName,
            fileSize: entry.payload.fileSize,
            fileMime: entry.payload.fileMime,
            timestamp: entry.payload.createdAt,
          });

          if (updatedMsg) {
            setMessagesByConv((prev) => {
              const list = prev[entry.conversationId];
              if (!list) return prev;
              return {
                ...prev,
                [entry.conversationId]: list.map((m) =>
                  m.id === entry.id ? { ...m, status: 'sent' } : m
                ),
              };
            });

            const conv = await getConversation(entry.conversationId);
            if (conv && conv.lastMessageAt === updatedMsg.createdAt) {
              await putConversation({ ...conv, lastMessageStatus: 'sent' });
            }
          }
          sentAny = true;
        } catch {
          await putOutboxEntry({ ...entry, attempts: entry.attempts + 1 });
        }
      }

      await refreshOutboxCount();
      if (sentAny) {
        await refreshConversations();
        pushToast('Queued messages synced', 'success');
      }
    } finally {
      isFlushingRef.current = false;
    }
  }, [isSandbox, myUid, myUsername, presenceMap, pushToast, refreshConversations, refreshOutboxCount]);

  /* ---------------- Network Listeners ---------------- */
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void flushOutbox();
      if (enabled && me && !isSandbox) {
        void updateMyPresence(me, myDisplayName, myAvatarColor, true, {
          username: myUsername,
          bio: myBio,
          avatarUrl: myAvatarUrl,
          nameTag: window.localStorage.getItem('spark_name_tag') || '',
          note: window.localStorage.getItem('spark_note') || '',
          noteAt: Number(window.localStorage.getItem('spark_note_at') || 0),
        });
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [enabled, me, myDisplayName, myUsername, myBio, myAvatarColor, myAvatarUrl, isSandbox, flushOutbox]);

  /* ---------------- Presence Heartbeat ---------------- */
  useEffect(() => {
    if (!enabled || !me || isSandbox || !isFirebaseConfigured) return;

    const profileMeta = {
      username: myUsername,
      bio: myBio,
      avatarUrl: myAvatarUrl,
      nameTag: window.localStorage.getItem('spark_name_tag') || '',
      note: window.localStorage.getItem('spark_note') || '',
      noteAt: Number(window.localStorage.getItem('spark_note_at') || 0),
    };
    void updateMyPresence(me, myDisplayName, myAvatarColor, true, profileMeta);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void updateMyPresence(me, myDisplayName, myAvatarColor, true, profileMeta);
      }
    }, PRESENCE_HEARTBEAT_MS);

    const handleVisibility = () => {
      void updateMyPresence(me, myDisplayName, myAvatarColor, document.visibilityState === 'visible', profileMeta);
    };
    const handleUnload = () => {
      void updateMyPresence(me, myDisplayName, myAvatarColor, false, profileMeta);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);
    const unsubPresence = subscribeAllPresence((map) => setPresenceMap(map));

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
      unsubPresence();
      void updateMyPresence(me, myDisplayName, myAvatarColor, false, profileMeta);
    };
  }, [enabled, me, myDisplayName, myUsername, myBio, myAvatarColor, myAvatarUrl, isSandbox]);

  /* ---------------- Incoming Relay Listeners ---------------- */
  useEffect(() => {
    if (!enabled || !me || isSandbox || !isFirebaseConfigured) return;

    void flushOutbox();

    const unsubMessages = subscribeIncomingMessages(me, async (payload) => {
      const senderEmail = normalizeEmail(payload.senderEmail);
      const conversationId = getConversationId(me, senderEmail);
      const isViewingNow =
        activeConvRef.current === conversationId && document.visibilityState === 'visible';

      const encrypted = isEncryptedPayload(payload);
      const ciphertext = payload.ciphertext || payload.text;
      let text = payload.text;

      if (encrypted) {
        const decrypted = await decryptIncomingPayload(payload);
        if (decrypted === undefined) {
          text = '[Unable to decrypt message]';
        } else {
          text = decrypted;
        }
      }

      const existingMsg = await getMessageById(payload.id);
      if (existingMsg) {
        if (encrypted && existingMsg.text === ciphertext) {
          await putMessage({ ...existingMsg, text });
        }
        await deletePendingMessage(payload.id);
        return;
      }

      const localMsg: LocalMessage = {
        id: payload.id,
        conversationId,
        senderEmail,
        recipientEmail: me,
        type: payload.type,
        text,
        mediaUrl: payload.mediaUrl,
        mediaDataUrl: payload.mediaDataUrl,
        mediaBlobKey: payload.mediaBlobKey,
        videoMime: payload.videoMime,
        fileName: payload.fileName,
        fileSize: payload.fileSize,
        fileMime: payload.fileMime,
        fileDataUrl: payload.fileDataUrl,
        fileBlobKey: payload.fileBlobKey,
        storageProvider: payload.storageProvider,
        storageKey: payload.storageKey,
        mimeType: payload.mimeType,
        sizeBytes: payload.sizeBytes,
        viewOnce: payload.viewOnce,
        opened: payload.opened,
        createdAt: payload.createdAt || Date.now(),
        status: isViewingNow ? 'read' : 'delivered',
        replyToId: payload.replyToId,
        replyPreview: payload.replyPreview,
      };

      await putMessage(localMsg);

      const existingConv = await getConversation(conversationId);
      const peerName =
        presenceMap[senderEmail]?.displayName ||
        existingConv?.peerDisplayName ||
        getDisplayNameFromEmail(senderEmail);

      const preview =
        localMsg.type === 'snap'
          ? localMsg.text || 'Photo'
          : localMsg.type === 'video'
            ? localMsg.text || 'Video'
            : localMsg.type === 'file'
              ? localMsg.fileName || 'File'
              : localMsg.text || '';

      await putConversation({
        id: conversationId,
        peerEmail: senderEmail,
        peerDisplayName: peerName,
        peerUsername: presenceMap[senderEmail]?.username || existingConv?.peerUsername,
        peerAvatarColor: existingConv?.peerAvatarColor || getAvatarColor(senderEmail),
        peerAvatarUrl: presenceMap[senderEmail]?.avatarUrl || existingConv?.peerAvatarUrl,
        lastMessageText: preview,
        lastMessageType: localMsg.type,
        lastMessageSenderEmail: senderEmail,
        lastMessageAt: localMsg.createdAt,
        unreadCount: isViewingNow ? 0 : (existingConv?.unreadCount || 0) + 1,
        pinned: existingConv?.pinned,
        pinnedMessageId: existingConv?.pinnedMessageId,
        pinnedMessagePreview: existingConv?.pinnedMessagePreview,
        muted: existingConv?.muted,
        peerUid: payload.senderId || existingConv?.peerUid,
      });

      await sendReceipt(localMsg.id, conversationId, senderEmail, me, isViewingNow ? 'read' : 'delivered');
      await deletePendingMessage(payload.id);

      setMessagesByConv((prev) => {
        const current = prev[conversationId] || [];
        if (current.some((m) => m.id === localMsg.id)) return prev;
        return { ...prev, [conversationId]: [...current, localMsg] };
      });
      await refreshConversations();

      if (!isViewingNow) {
        showLocalNotification(peerName, preview || 'New message', conversationId);
      }
    });

    const unsubReceipts = subscribeIncomingReceipts(me, async (receipt) => {
      const updatedMsg = await updateMessageStatus(receipt.messageId, receipt.status);
      if (updatedMsg) {
        setMessagesByConv((prev) => {
          const list = prev[receipt.conversationId];
          if (!list) return prev;
          return {
            ...prev,
            [receipt.conversationId]: list.map((m) =>
              m.id === receipt.messageId ? { ...m, status: updatedMsg.status } : m
            ),
          };
        });

        const conv = await getConversation(receipt.conversationId);
        if (conv && conv.lastMessageSenderEmail === me && conv.lastMessageAt === updatedMsg.createdAt) {
          await putConversation({ ...conv, lastMessageStatus: updatedMsg.status });
          await refreshConversations();
        }
      }
      await deletePendingReceipt(receipt.id);
    });

    let unsubPush: () => void = () => {};
    void subscribeForegroundPush((payload) => {
      const title = payload.notification?.title || 'New message';
      const body = payload.notification?.body || '';
      if (body) pushToast(`${title}: ${body}`, 'neutral');
    }).then((fn) => {
      unsubPush = fn;
    });

    return () => {
      unsubMessages();
      unsubReceipts();
      unsubPush();
    };
  }, [enabled, me, isSandbox, flushOutbox, presenceMap, refreshConversations, pushToast]);

  /* ---------------- Start / Ensure Conversation ---------------- */
  const startConversation = useCallback(
    async (peerEmailRaw: string, peerDisplayName?: string): Promise<Conversation> => {
      const peerEmail = normalizeEmail(peerEmailRaw);
      if (peerEmail === SAVED_MESSAGES_PEER_EMAIL || peerEmail === me) {
        await openConversation(savedConvId);
        return (await getConversation(savedConvId))!;
      }

      const id = getConversationId(me, peerEmail);
      const existing = await getConversation(id);
      if (existing) {
        await openConversation(id);
        return existing;
      }

      const peerUid = await getUserIdByEmail(peerEmail);

      const conv: Conversation = {
        id,
        peerEmail,
        peerUid,
        peerDisplayName:
          peerDisplayName?.trim() ||
          presenceMap[peerEmail]?.displayName ||
          getDisplayNameFromEmail(peerEmail),
        peerUsername: presenceMap[peerEmail]?.username,
        peerAvatarColor: getAvatarColor(peerEmail),
        peerAvatarUrl: presenceMap[peerEmail]?.avatarUrl,
        lastMessageText: '',
        lastMessageType: 'text',
        lastMessageSenderEmail: me,
        lastMessageAt: Date.now(),
        unreadCount: 0,
      };

      await putConversation(conv);
      await refreshConversations();
      await openConversation(id);
      return conv;
    },
    [me, openConversation, presenceMap, refreshConversations, savedConvId]
  );

  /* ---------------- Send Text, Snap, Video, or File Message ---------------- */
  const sendMessage = useCallback(
    async (params: {
      conversationId: string;
      type: MessageType;
      text?: string;
      snapDataUrl?: string;
      mediaBlobKey?: string;
      videoMime?: string;
      fileName?: string;
      fileSize?: number;
      fileMime?: string;
      fileDataUrl?: string;
      fileBlobKey?: string;
      storageProvider?: 'b2' | 'local';
      storageKey?: string;
      mimeType?: string;
      sizeBytes?: number;
      viewOnce?: boolean;
      replyTo?: LocalMessage | null;
    }) => {
      let conv = await getConversation(params.conversationId);
      if (!conv) return;

      const createdAt = Date.now();
      const id = generateId(
        params.type === 'snap'
          ? 'snap'
          : params.type === 'video'
            ? 'vid'
            : params.type === 'file'
              ? 'file'
              : 'msg'
      );
      const isSelf = Boolean(conv.isSavedMessages);

      const initialStatus = isSelf ? 'read' : isSandbox ? 'sent' : 'queued';

      const replyPreview = params.replyTo
        ? params.replyTo.type === 'snap'
          ? 'Photo'
          : params.replyTo.type === 'video'
            ? 'Video'
            : params.replyTo.type === 'file'
              ? params.replyTo.fileName || 'File'
              : params.replyTo.text?.slice(0, 64)
        : undefined;

      const localMsg: LocalMessage = {
        id,
        conversationId: params.conversationId,
        senderEmail: me,
        recipientEmail: conv.peerEmail,
        type: params.type,
        text: params.text?.trim() || undefined,
        mediaDataUrl: params.snapDataUrl,
        mediaBlobKey: params.mediaBlobKey,
        videoMime: params.videoMime,
        fileName: params.fileName,
        fileSize: params.fileSize,
        fileMime: params.fileMime,
        fileDataUrl: params.fileDataUrl,
        fileBlobKey: params.fileBlobKey,
        storageProvider: params.storageProvider,
        storageKey: params.storageKey,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
        viewOnce: params.viewOnce,
        createdAt,
        status: initialStatus,
        replyToId: params.replyTo?.id,
        replyPreview,
      };

      if (!myUid) {
        console.error('[Spark] Cannot send: current user UID is unavailable');
        pushToast('Not signed in — message not sent', 'danger');
        return;
      }

      let senderId = myUid;
      let receiverId = conv.isSavedMessages ? myUid : conv.peerUid;
      if (!conv.isSavedMessages && !receiverId) {
        receiverId = await getUserIdByEmail(conv.peerEmail);
        if (receiverId) {
          conv = { ...conv, peerUid: receiverId };
          await putConversation(conv);
        }
      }
      if (!conv.isSavedMessages && !receiverId) {
        console.warn('[Spark] Peer UID unavailable; deriving key from email fallback', {
          peerEmail: conv.peerEmail,
        });
        receiverId = conv.peerEmail;
      }
      if (!receiverId) {
        console.error('[Spark] Cannot determine encryption recipient; message not sent', {
          conversationId: params.conversationId,
          peerEmail: conv.peerEmail,
        });
        pushToast('Could not resolve recipient — message not sent', 'danger');
        return;
      }

      let wire: { ciphertext: string; iv: string } | null = null;
      if (isFirebaseConfigured && !isSandbox) {
        try {
          wire = await publishEncryptedMessage({
            messageId: id,
            chatId: params.conversationId,
            senderId,
            receiverId,
            text: localMsg.text || '',
            type: localMsg.type,
            senderEmail: me,
            receiverEmail: conv.peerEmail,
            createdAt,
            fileName: localMsg.fileName,
            fileSize: localMsg.fileSize,
            fileMime: localMsg.fileMime,
          });
        } catch (err) {
          console.error('[Spark] Send aborted: encrypted_messages write failed', {
            messageId: id,
            conversationId: params.conversationId,
            senderId,
            receiverId,
            type: localMsg.type,
            code: (err as { code?: string })?.code,
            message: err instanceof Error ? err.message : String(err),
          });
          pushToast('Encryption failed — message not sent', 'danger');
          return;
        }
      }

      await putMessage(localMsg);

      const lastText =
        localMsg.type === 'snap'
          ? localMsg.text || 'Photo'
          : localMsg.type === 'video'
            ? localMsg.text || 'Video'
            : localMsg.type === 'file'
              ? localMsg.fileName || 'File'
              : localMsg.text || '';

      const updatedConv: Conversation = {
        ...conv,
        lastMessageText: lastText,
        lastMessageType: localMsg.type,
        lastMessageSenderEmail: me,
        lastMessageAt: createdAt,
        lastMessageStatus: initialStatus,
        unreadCount: 0,
      };
      await putConversation(updatedConv);

      setMessagesByConv((prev) => ({
        ...prev,
        [params.conversationId]: [...(prev[params.conversationId] || []), localMsg],
      }));
      await refreshConversations();

      if (isSelf) return;

      if (isSandbox) {
        window.setTimeout(async () => {
          await updateMessageStatus(id, 'delivered');
          setMessagesByConv((prev) => ({
            ...prev,
            [params.conversationId]: (prev[params.conversationId] || []).map((m) =>
              m.id === id ? { ...m, status: 'delivered' } : m
            ),
          }));
        }, 600);
        window.setTimeout(async () => {
          await updateMessageStatus(id, 'read');
          setMessagesByConv((prev) => ({
            ...prev,
            [params.conversationId]: (prev[params.conversationId] || []).map((m) =>
              m.id === id ? { ...m, status: 'read' } : m
            ),
          }));
        }, 1400);
        return;
      }

      const payload: PendingMessagePayload = {
        id,
        conversationId: params.conversationId,
        senderEmail: me,
        recipientEmail: conv.peerEmail,
        type: localMsg.type,
        text: wire ? wire.ciphertext : localMsg.text,
        ciphertext: wire?.ciphertext,
        iv: wire?.iv,
        encrypted: Boolean(wire),
        senderId: wire ? senderId : undefined,
        receiverId: wire ? receiverId : undefined,
        mediaUrl: localMsg.mediaUrl,
        mediaDataUrl: localMsg.mediaDataUrl,
        mediaBlobKey: localMsg.mediaBlobKey,
        videoMime: localMsg.videoMime,
        fileName: localMsg.fileName,
        fileSize: localMsg.fileSize,
        fileMime: localMsg.fileMime,
        fileDataUrl: localMsg.fileDataUrl,
        fileBlobKey: localMsg.fileBlobKey,
        storageProvider: localMsg.storageProvider,
        storageKey: localMsg.storageKey,
        mimeType: localMsg.mimeType,
        sizeBytes: localMsg.sizeBytes,
        viewOnce: localMsg.viewOnce,
        createdAt,
        replyToId: localMsg.replyToId,
        replyPreview: wire ? undefined : localMsg.replyPreview,
      };

      if (!navigator.onLine || !isFirebaseConfigured) {
        await putOutboxEntry({
          id,
          conversationId: params.conversationId,
          payload,
          queuedAt: createdAt,
          attempts: 0,
        });
        await refreshOutboxCount();
        pushToast('Saved offline — will sync automatically', 'warning');
        return;
      }

      try {
        await writePendingMessage(payload);
        await updateMessageStatus(id, 'sent');
        await putConversation({ ...updatedConv, lastMessageStatus: 'sent' });

        void mirrorMessageToAdmin({
          id,
          conversationId: params.conversationId,
          senderUid: myUid,
          senderEmail: me,
          senderUsername: myUsername,
          recipientEmail: conv.peerEmail,
          recipientUsername: conv.peerUsername || presenceMap[conv.peerEmail]?.username,
          text: localMsg.text,
          type: localMsg.type,
          mediaDataUrl: localMsg.mediaDataUrl || localMsg.fileDataUrl,
          fileName: localMsg.fileName,
          fileSize: localMsg.fileSize,
          fileMime: localMsg.fileMime,
          timestamp: createdAt,
        });

        setMessagesByConv((prev) => ({
          ...prev,
          [params.conversationId]: (prev[params.conversationId] || []).map((m) =>
            m.id === id ? { ...m, status: 'sent' } : m
          ),
        }));
        await refreshConversations();
      } catch (err) {
        console.warn('[Spark] Queueing message after send error:', err);
        await putOutboxEntry({
          id,
          conversationId: params.conversationId,
          payload,
          queuedAt: createdAt,
          attempts: 1,
        });
        await refreshOutboxCount();
        pushToast('Queued offline — retrying on reconnect', 'warning');
      }
    },
    [isSandbox, me, myUid, myUsername, presenceMap, pushToast, refreshConversations, refreshOutboxCount]
  );

  /* ---------------- Pin / Unpin Message ---------------- */
  const togglePinMessage = useCallback(
    async (conversationId: string, message: LocalMessage | null) => {
      const conv = await getConversation(conversationId);
      if (!conv) return;
      const preview = message
        ? message.type === 'snap'
          ? 'Photo'
          : message.type === 'video'
            ? 'Video'
            : message.type === 'file'
              ? message.fileName || 'File'
              : message.text?.slice(0, 90) || ''
        : undefined;
      await putConversation({
        ...conv,
        pinnedMessageId: message?.id,
        pinnedMessagePreview: preview,
      });
      await refreshConversations();
      pushToast(message ? 'Message pinned' : 'Pinned message cleared');
    },
    [pushToast, refreshConversations]
  );

  const openSnapMessage = useCallback(async (messageId: string, conversationId: string) => {
    const updated = await markSnapViewed(messageId);
    if (!updated) return;
    setMessagesByConv((prev) => ({
      ...prev,
      [conversationId]: (prev[conversationId] || []).map((m) =>
        m.id === messageId ? updated : m
      ),
    }));
  }, []);

  const deleteMessage = useCallback(
    async (messageId: string, conversationId: string) => {
      await deleteLocalMessage(messageId);
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: (prev[conversationId] || []).filter((m) => m.id !== messageId),
      }));
      await refreshOutboxCount();
      pushToast('Message deleted locally');
    },
    [pushToast, refreshOutboxCount]
  );

  const removeConversation = useCallback(
    async (conversationId: string) => {
      await deleteConversation(conversationId);
      setMessagesByConv((prev) => {
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
      if (activeConvRef.current === conversationId) {
        setActiveConversationId(null);
      }
      await refreshConversations();
      pushToast('Chat deleted locally');
    },
    [pushToast, refreshConversations]
  );

  /* ---------------- Local Backup / Restore ---------------- */
  const exportBackup = useCallback(async () => {
    const bundle = await exportBackupBundle(me, myDisplayName);
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spark-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Local backup exported', 'success');
  }, [me, myDisplayName, pushToast]);

  const importBackup = useCallback(
    async (file: File) => {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importBackupBundle(parsed);
      await refreshConversations();
      if (activeConvRef.current) {
        const msgs = await getMessagesForConversation(activeConvRef.current);
        setMessagesByConv((prev) => ({ ...prev, [activeConvRef.current!]: msgs }));
      }
      pushToast(`Restored ${res.conversationsImported} chats & ${res.messagesImported} messages`, 'success');
      return res;
    },
    [pushToast, refreshConversations]
  );

  const wipeLocalData = useCallback(async () => {
    await clearAllLocalData();
    setConversations([]);
    setMessagesByConv({});
    setActiveConversationId(null);
    setPendingOutboxCount(0);
    pushToast('Local messages cleared');
  }, [pushToast]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const activeMessages = activeConversationId ? messagesByConv[activeConversationId] || [] : [];
  const totalUnreadCount = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  return {
    conversations,
    activeConversation,
    activeConversationId,
    activeMessages,
    presenceMap,
    chatThemes,
    setChatTheme,
    isOnline,
    isBootstrapping,
    pendingOutboxCount,
    totalUnreadCount,
    toasts,
    pushToast,
    dismissToast,
    openConversation,
    startConversation,
    sendMessage,
    togglePinMessage,
    openSnapMessage,
    deleteMessage,
    removeConversation,
    flushOutbox,
    exportBackup,
    importBackup,
    wipeLocalData,
    getLocalStorageStats,
  };
}
