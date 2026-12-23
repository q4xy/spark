export type MessageStatus = 'queued' | 'sent' | 'delivered' | 'read';

export type MessageType = 'text' | 'snap' | 'video' | 'file';

export interface LocalMessage {
  id: string;
  conversationId: string;
  senderEmail: string;
  recipientEmail: string;
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  mediaDataUrl?: string;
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
  opened?: boolean;
  viewedAt?: number;
  uploadProgress?: number;
  createdAt: number;
  status: MessageStatus;
  replyToId?: string;
  replyPreview?: string;
  isDeleted?: boolean;
}

export interface Conversation {
  id: string;
  peerEmail: string;
  peerDisplayName: string;
  peerUsername?: string;
  peerAvatarColor: string;
  peerAvatarUrl?: string;
  lastMessageText: string;
  lastMessageType: MessageType;
  lastMessageSenderEmail: string;
  lastMessageAt: number;
  lastMessageStatus?: MessageStatus;
  unreadCount: number;
  pinned?: boolean;
  pinnedMessageId?: string;
  pinnedMessagePreview?: string;
  muted?: boolean;
  isSavedMessages?: boolean;
  chatTheme?: string;
  peerUid?: string;
}

export interface OutboxEntry {
  id: string;
  conversationId: string;
  payload: PendingMessagePayload;
  queuedAt: number;
  attempts: number;
}

export interface PendingMessagePayload {
  id: string;
  conversationId: string;
  senderEmail: string;
  recipientEmail: string;
  type: MessageType;
  text?: string;
  mediaUrl?: string;
  mediaDataUrl?: string;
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
  opened?: boolean;
  createdAt: number;
  replyToId?: string;
  replyPreview?: string;
  ciphertext?: string;
  senderId?: string;
  receiverId?: string;
  iv?: string;
  encrypted?: boolean;
}

export interface PendingReceiptPayload {
  id: string;
  messageId: string;
  conversationId: string;
  senderEmail: string;
  recipientEmail: string;
  status: 'delivered' | 'read';
  at: number;
}

export interface PresenceRecord {
  email: string;
  displayName: string;
  username?: string;
  bio?: string;
  nameTag?: string;
  note?: string;
  noteAt?: number;
  avatarColor: string;
  avatarUrl?: string;
  online: boolean;
  lastSeen: number;
}

export interface RegisteredUserLog {
  uid: string;
  email: string;
  displayName: string;
  displayNameLower?: string;
  username: string;
  photoURL?: string;
  profileCompleted?: boolean;
  bio?: string;
  description?: string;
  nameTag?: string;
  createdAt?: number | { toMillis?: () => number } | null;
  lastSeen?: number | { toMillis?: () => number } | null;
  provider?: string;
}

export interface ChannelInfo {
  id: string;
  name: string;
  topic: string;
  createdBy?: string;
  createdAt?: number;
}

export interface ChannelMessage {
  id: string;
  channelId: string;
  senderUid: string;
  senderEmail: string;
  senderName: string;
  senderUsername: string;
  senderAvatarColor: string;
  senderAvatarUrl?: string;
  type: MessageType;
  text?: string;
  mediaDataUrl?: string;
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
  createdAt: number;
  replyPreview?: string;
}

export interface AdminChatSummary {
  conversationId: string;
  participants: string[];
  participantLabels?: string[];
  lastMessage: string;
  lastTimestamp: number;
  updatedAt?: number | { toMillis?: () => number } | null;
}

export interface AdminChatMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderEmail: string;
  senderUsername: string;
  recipientUid?: string;
  recipientUsername?: string;
  text?: string;
  type: MessageType;
  mediaDataUrl?: string;
  fileName?: string;
  fileSize?: number;
  fileMime?: string;
  createdAt?: number | { toMillis?: () => number } | null;
  clientTimestamp?: number;
}

export interface LocalBackupBundle {
  version: 1;
  exportedAt: number;
  ownerEmail: string;
  displayName?: string;
  conversations: Conversation[];
  messages: LocalMessage[];
  outbox: OutboxEntry[];
}

export type ActiveTab = 'chats' | 'channels' | 'admin' | 'settings';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'verify-email'
  | 'password-setup'
  | 'username-setup'
  | 'authorized';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
}
