import { ADMIN_EMAIL } from '../lib/constants';
import type {
  Conversation,
  LocalMessage,
  PresenceRecord,
  RegisteredUserLog,
} from '../lib/types';
import { getAvatarColor, getConversationId } from '../lib/utils';

const now = Date.now();

function svgCardDataUrl(bgTop: string, bgBottom: string, glowColor: string, title: string, subtitle: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 900">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBottom}"/>
      </linearGradient>
    </defs>
    <rect width="720" height="900" fill="url(#g)"/>
    <circle cx="520" cy="220" r="190" fill="${glowColor}" fill-opacity="0.16"/>
    <rect x="64" y="650" width="592" height="2" fill="#F4F4F5" fill-opacity="0.16"/>
    <text x="64" y="720" font-family="system-ui, sans-serif" font-size="44" font-weight="700" fill="#F4F4F5">${title}</text>
    <text x="64" y="772" font-family="system-ui, sans-serif" font-size="24" fill="#A1A1AA">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const SANDBOX_ME = ADMIN_EMAIL;

export const SANDBOX_USERS: RegisteredUserLog[] = [
  {
    uid: 'sandbox_admin_uid',
    email: ADMIN_EMAIL,
    displayName: 'Saravanan',
    username: 'saravanan',
    createdAt: now - 32 * 86_400_000,
    lastSeen: now,
    provider: 'google.com',
  },
  {
    uid: 'u_thor',
    email: 'thor.odinson@gmail.com',
    displayName: 'Thor',
    username: 'thor',
    createdAt: now - 18 * 86_400_000,
    lastSeen: now - 60_000,
    provider: 'google.com',
  },
  {
    uid: 'u_loki',
    email: 'loki.laufey@gmail.com',
    displayName: 'Loki',
    username: 'loki',
    createdAt: now - 11 * 86_400_000,
    lastSeen: now - 18 * 60_000,
    provider: 'password',
  },
  {
    uid: 'u_meera',
    email: 'meera.n@gmail.com',
    displayName: 'Meera',
    username: 'meera.n',
    createdAt: now - 4 * 86_400_000,
    lastSeen: now - 15_000,
    provider: 'google.com',
  },
];

export const SANDBOX_PRESENCE: Record<string, PresenceRecord> = {
  'thor.odinson@gmail.com': {
    email: 'thor.odinson@gmail.com',
    displayName: 'Thor',
    username: 'thor',
    bio: 'Lightning & coffee',
    avatarColor: getAvatarColor('thor.odinson@gmail.com'),
    online: true,
    lastSeen: now,
  },
  'loki.laufey@gmail.com': {
    email: 'loki.laufey@gmail.com',
    displayName: 'Loki',
    username: 'loki',
    bio: 'Shipping side projects',
    avatarColor: getAvatarColor('loki.laufey@gmail.com'),
    online: false,
    lastSeen: now - 18 * 60_000,
  },
  'meera.n@gmail.com': {
    email: 'meera.n@gmail.com',
    displayName: 'Meera',
    username: 'meera.n',
    bio: 'Always up for evening walks',
    avatarColor: getAvatarColor('meera.n@gmail.com'),
    online: true,
    lastSeen: now - 15_000,
  },
};

export const SANDBOX_CONVERSATIONS: Conversation[] = [
  {
    id: getConversationId(SANDBOX_ME, 'thor.odinson@gmail.com'),
    peerEmail: 'thor.odinson@gmail.com',
    peerDisplayName: 'Thor',
    peerUsername: 'thor',
    peerAvatarColor: getAvatarColor('thor.odinson@gmail.com'),
    lastMessageText: 'Evening lights from the terrace',
    lastMessageType: 'snap',
    lastMessageSenderEmail: 'thor.odinson@gmail.com',
    lastMessageAt: now - 4 * 60_000,
    unreadCount: 1,
    pinned: true,
  },
  {
    id: getConversationId(SANDBOX_ME, 'loki.laufey@gmail.com'),
    peerEmail: 'loki.laufey@gmail.com',
    peerDisplayName: 'Loki',
    peerUsername: 'loki',
    peerAvatarColor: getAvatarColor('loki.laufey@gmail.com'),
    lastMessageText: 'Uploaded the project zip — try opening Media tab.',
    lastMessageType: 'text',
    lastMessageSenderEmail: SANDBOX_ME,
    lastMessageAt: now - 52 * 60_000,
    lastMessageStatus: 'read',
    unreadCount: 0,
  },
  {
    id: getConversationId(SANDBOX_ME, 'meera.n@gmail.com'),
    peerEmail: 'meera.n@gmail.com',
    peerDisplayName: 'Meera',
    peerUsername: 'meera.n',
    peerAvatarColor: getAvatarColor('meera.n@gmail.com'),
    lastMessageText: 'Obsidian green looks super sharp.',
    lastMessageType: 'text',
    lastMessageSenderEmail: 'meera.n@gmail.com',
    lastMessageAt: now - 4 * 3_600_000,
    unreadCount: 0,
  },
];

export const SANDBOX_MESSAGES: Record<string, LocalMessage[]> = {
  [getConversationId(SANDBOX_ME, 'thor.odinson@gmail.com')]: [
    {
      id: 'sb_1',
      conversationId: getConversationId(SANDBOX_ME, 'thor.odinson@gmail.com'),
      senderEmail: 'thor.odinson@gmail.com',
      recipientEmail: SANDBOX_ME,
      type: 'text',
      text: 'Try switching this chat to the Thor theme from the three-dots menu!',
      createdAt: now - 38 * 60_000,
      status: 'read',
    },
    {
      id: 'sb_2',
      conversationId: getConversationId(SANDBOX_ME, 'thor.odinson@gmail.com'),
      senderEmail: SANDBOX_ME,
      recipientEmail: 'thor.odinson@gmail.com',
      type: 'text',
      text: 'And each conversation saves its own theme separately.',
      createdAt: now - 35 * 60_000,
      status: 'read',
    },
    {
      id: 'sb_3',
      conversationId: getConversationId(SANDBOX_ME, 'thor.odinson@gmail.com'),
      senderEmail: 'thor.odinson@gmail.com',
      recipientEmail: SANDBOX_ME,
      type: 'snap',
      text: 'Evening lights from the terrace',
      mediaDataUrl: svgCardDataUrl(
        '#0c1a2e',
        '#070b14',
        '#22d3ee',
        'Terrace lights',
        'Tap to view full screen'
      ),
      viewOnce: false,
      createdAt: now - 4 * 60_000,
      status: 'delivered',
    },
  ],
  [getConversationId(SANDBOX_ME, 'loki.laufey@gmail.com')]: [
    {
      id: 'sb_4',
      conversationId: getConversationId(SANDBOX_ME, 'loki.laufey@gmail.com'),
      senderEmail: 'loki.laufey@gmail.com',
      recipientEmail: SANDBOX_ME,
      type: 'text',
      text: 'Up to 25 MB uploads now work seamlessly.',
      createdAt: now - 68 * 60_000,
      status: 'read',
    },
    {
      id: 'sb_5',
      conversationId: getConversationId(SANDBOX_ME, 'loki.laufey@gmail.com'),
      senderEmail: SANDBOX_ME,
      recipientEmail: 'loki.laufey@gmail.com',
      type: 'text',
      text: 'Uploaded the project zip — try opening Media tab.',
      createdAt: now - 52 * 60_000,
      status: 'read',
    },
  ],
  [getConversationId(SANDBOX_ME, 'meera.n@gmail.com')]: [
    {
      id: 'sb_6',
      conversationId: getConversationId(SANDBOX_ME, 'meera.n@gmail.com'),
      senderEmail: 'meera.n@gmail.com',
      recipientEmail: SANDBOX_ME,
      type: 'text',
      text: 'Obsidian green looks super sharp.',
      createdAt: now - 4 * 3_600_000,
      status: 'delivered',
    },
  ],
};
