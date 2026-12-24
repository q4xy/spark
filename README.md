# Spark

All-in-one private social & messaging PWA combining **Discord channels, WhatsApp DMs & doodle wallpaper, Instagram 24h stories & profiles, Snapchat snaps & streaks, and Telegram Saved Messages & file sharing** — with zero Reels and zero ads.

Runs **100% on the free Firebase Spark plan** (no Firebase Storage, no billing account, no backend servers). Images are compressed client-side (`max 720px`, JPEG quality `0.65`) and documents are capped at `480 KB` raw (`~640 KB` Base64) to stay safely under Firestore's 1 MB document limit.

## Key Features

- **Split-Screen Auth:** Zoom-safe `100dvh` login card with Email + Password (with Forgot Password reset email and mandatory email verification), 1-click Google Sign-In, unique `@username` onboarding, and feature showcase panel.
- **Offline-First Engine:** Instant startup from **IndexedDB** + Firestore persistent local cache. Outgoing offline messages save with status `queued` and auto-sync when the browser fires `online`.
- **DMs & Saved Messages:** Pinned personal **Saved Messages** self-chat, `@username` friend search, reply-to quotes, pin/unpin message banner, copy/delete actions, and a **Shared Files & Media** drawer.
- **Discord-Style Channels:** Collapsible text channels (`#general`, `#study-notes`, `#files`, `#snaps`) with ability to create new channels and share photos/files.
- **24h Stories, Editor & Highlights:** Full-screen 9:16 HTML5 `<canvas>` Story Editor (filters, zoom, fit/cover, draggable text, doodles, emoji stickers), segmented Story Viewer, **Weekly Recap** video generator (`<canvas>` + `MediaRecorder`), and **Download Album (`.zip`)** via `jszip`.
- **Streak Milestone Rewards:** Unlock flat dark accent themes (`Teal Dark`, `Blue`, `Violet`, `Coral`) and snap border frames at 7, 30, and 100 days.
- **Admin Monitor (`saravanan.dev77@gmail.com`):** **Users** directory + real-time **Chats** moderation viewer reading from `admin_chats`.
- **Transparent Privacy Notice:** `"End-to-End Encrypted • Moderated by admin (school project demo)"` shown on Login, Chat, and Settings.

## Firebase Setup (Free Spark Plan)

1. Copy [`.env.example`](.env.example) to `.env` and paste your Firebase Web App keys.
2. In **Firebase Console → Authentication → Sign-in method**, enable **Google** and **Email/Password**. Add `localhost` (and your deployed domain) under **Authorized domains**.
3. In **Firestore Database → Rules**, paste [`firestore.rules`](firestore.rules) and click **Publish**.
4. *(Optional)* Add the composite indexes from [`firestore.indexes.json`](firestore.indexes.json).
5. *(Optional)* Place your custom logo image at `public/spark-logo.png`.

## Backblaze B2 Media Storage

Online uploads (photos, videos, and files up to 250 MB each, including multi-file selection) are sent directly to the `spark-app` Backblaze B2 bucket through a Vercel serverless presigned-URL route (`api/upload-url.ts`). Firestore stores only lightweight metadata (`storageProvider: 'b2'`, `storageKey`, `fileName`, `mimeType`, `sizeBytes`); media is fetched through short-lived presigned GET URLs (cached ~50 minutes in memory) for rendering and playback. If `/api/upload-url` is unreachable, uploads fall back to the existing IndexedDB local path.

1. Create a private B2 bucket named `spark-app` and an application key scoped to that bucket.
2. Add the B2 variables to `.env` and to **Vercel → Project Settings → Environment Variables** (server-side only, no `VITE_` prefix):
   - `B2_ENDPOINT` — your bucket's S3-compatible endpoint, e.g. `https://s3.us-west-004.backblazeb2.com`
   - `B2_REGION` — your bucket's region, e.g. `us-west-004`
   - `B2_KEY_ID` — B2 key ID
   - `B2_APP_KEY` — B2 application key
   - `B2_BUCKET_NAME=spark-app`
   - `VITE_UPLOAD_API_URL=/api/upload-url`
3. Configure the bucket's CORS rules to allow `PUT`, `GET`, and `HEAD` from your app's origin, allow the `Content-Type` request header, and expose `ETag`.
4. Deploy to Vercel. The `api/upload-url.ts` function is detected automatically and handles `POST` (upload URL), `GET` (view URL), and `DELETE` (view-once revocation).

## Run & Deploy

```bash
npm install
npm run dev      # Local development
npm run build    # Production build (outputs to dist/)
```

Deploy `dist/` to **Vercel**, **Netlify**, or **Firebase Hosting**, then add your live URL to **Firebase Authentication → Settings → Authorized domains**.

---

Developed by [Saravanan](https://q4xy7.vercel.app)
