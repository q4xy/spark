export const ADMIN_EMAIL = 'saravanan.dev77@gmail.com';

export const APP_NAME = 'Spark';
export const DEVELOPER_CREDIT_NAME = 'Saravanan';
export const DEVELOPER_CREDIT_URL = 'https://q4xy7.vercel.app';

export const SAVED_MESSAGES_PEER_EMAIL = '__saved_messages__@spark.local';

export const PRESENCE_HEARTBEAT_MS = 30_000;
export const ONLINE_THRESHOLD_MS = 75_000;

// Media & file upload limits (up to 250 MB per file via B2 presigned uploads)
export const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB
export const FIRESTORE_INLINE_MAX_CHARS = 680_000; // Safe inline cap under Firestore's 1 MB document limit
export const MAX_MEDIA_DIMENSION = 960;
export const MEDIA_JPEG_QUALITY = 0.7;
export const MAX_BASE64_DATA_URL_CHARS = 650_000;
export const AVATAR_MAX_DIMENSION = 320;
export const AVATAR_JPEG_QUALITY = 0.68;
export const MAX_AVATAR_DATA_URL_CHARS = 180_000;
export const MAX_MESSAGE_LENGTH = 4000;

export const DISPLAY_NAME_STORAGE_KEY = 'spark_display_name';
export const USERNAME_STORAGE_KEY = 'spark_username';
export const USERNAME_CONFIRMED_KEY = 'spark_username_confirmed';
export const BIO_STORAGE_KEY = 'spark_bio';
export const AVATAR_URL_STORAGE_KEY = 'spark_avatar_url';
export const SANDBOX_MODE_KEY = 'spark_sandbox_mode';
export const NOTIFICATIONS_ENABLED_KEY = 'spark_notifications_enabled';
export const THEME_STORAGE_KEY = 'spark_accent_theme';
export const CHAT_THEMES_STORAGE_KEY = 'spark_chat_themes';

export type SparkThemeId =
  | 'obsidian'
  | 'thor'
  | 'loki'
  | 'heart'
  | 'purple-neon';

export interface ChatThemeOption {
  id: SparkThemeId;
  label: string;
  swatch: string;
}

export const CHAT_THEMES: ChatThemeOption[] = [
  {
    id: 'obsidian',
    label: 'Dark Obsidian',
    swatch: 'linear-gradient(135deg, #15803d 0%, #22c55e 60%, #10b981 100%)',
  },
  {
    id: 'thor',
    label: 'Thor',
    swatch: 'linear-gradient(135deg, #0284c7 0%, #06b6d4 50%, #3b82f6 100%)',
  },
  {
    id: 'loki',
    label: 'Loki',
    swatch: 'linear-gradient(135deg, #059669 0%, #10b981 60%, #f59e0b 100%)',
  },
  {
    id: 'heart',
    label: 'Heart',
    swatch: 'linear-gradient(135deg, #db2777 0%, #f472b6 50%, #e11d48 100%)',
  },
  {
    id: 'purple-neon',
    label: 'Purple Neon',
    swatch: 'linear-gradient(135deg, #7e22ce 0%, #a855f7 50%, #ec4899 100%)',
  },
];

export const DEFAULT_CHANNELS = [
  { id: 'general', name: 'general', topic: 'Main group chat for everyone' },
  { id: 'study-notes', name: 'study-notes', topic: 'Homework help, formulas, and revision' },
  { id: 'files', name: 'files', topic: 'Shared PDFs, docs, and project zips' },
  { id: 'snaps', name: 'snaps', topic: 'Quick photos & moments from the week' },
] as const;

export const AVATAR_PALETTE = [
  '#15803d',
  '#0284c7',
  '#059669',
  '#7e22ce',
  '#db2777',
  '#0f766e',
  '#4338ca',
  '#3f3f46',
];
