import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;
const UPLOAD_URL_TTL_SECONDS = 900;
const VIEW_URL_TTL_SECONDS = 3600;

const endpoint = process.env.B2_ENDPOINT;
const region = process.env.B2_REGION;
const keyId = process.env.B2_KEY_ID;
const appKey = process.env.B2_APP_KEY;

if (!endpoint || !region || !keyId || !appKey) {
  throw new Error('Missing Backblaze B2 environment configuration.');
}

const s3 = new S3Client({
  endpoint,
  region,
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
  credentials: {
    accessKeyId: keyId,
    secretAccessKey: appKey,
  },
});

const bucket = process.env.B2_BUCKET_NAME || 'spark-app';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function badRequest(message: string): Response {
  return json(400, { error: message });
}

function safeChatId(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .replace(/[/\\\r\n\t]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 100);
  return cleaned || fallback;
}

function safeFileName(fileName: unknown): string {
  if (typeof fileName !== 'string') return 'file';
  const base = fileName.split(/[\\/]/).pop() || 'file';
  const cleaned = base
    .replace(/[^\w.-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120);
  return cleaned || 'file';
}

function isValidKey(key: string): boolean {
  return key.startsWith('chats/') && key.length > 6 && key.length <= 1024;
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const key = url.searchParams.get('key') || '';
    if (!isValidKey(key)) {
      return badRequest('A valid key starting with "chats/" is required.');
    }

    try {
      const viewUrl = await getSignedUrl(
        s3,
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: VIEW_URL_TTL_SECONDS }
      );
      return json(200, { viewUrl, key, expiresIn: VIEW_URL_TTL_SECONDS });
    } catch (err) {
      console.error('[spark-upload] Failed to create view URL:', err);
      return json(500, { error: 'Could not create view URL.' });
    }
  }

  if (req.method === 'POST') {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest('Expected a JSON body.');
    }

    const payload = body as Record<string, unknown> | null;
    const fileName = payload?.fileName;
    const mimeType = payload?.mimeType;
    const sizeBytes = payload?.sizeBytes;
    const chatId = payload?.chatId;

    if (typeof fileName !== 'string' || !fileName.trim()) {
      return badRequest('fileName is required.');
    }
    if (typeof mimeType !== 'string' || !mimeType.trim()) {
      return badRequest('mimeType is required.');
    }
    if (typeof sizeBytes !== 'number' || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      return badRequest('sizeBytes must be a positive number.');
    }
    if (sizeBytes > MAX_UPLOAD_BYTES) {
      return badRequest('File exceeds the 250 MB limit.');
    }

    const chat = safeChatId(chatId, 'general');
    const key = `chats/${chat}/${Date.now()}-${safeFileName(fileName)}`;

    try {
      const uploadUrl = await getSignedUrl(
        s3,
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: mimeType,
        }),
        { expiresIn: UPLOAD_URL_TTL_SECONDS }
      );
      return json(200, { uploadUrl, key, expiresIn: UPLOAD_URL_TTL_SECONDS });
    } catch (err) {
      console.error('[spark-upload] Failed to create upload URL:', err);
      return json(500, { error: 'Could not create upload URL.' });
    }
  }

  if (req.method === 'DELETE') {
    const key = url.searchParams.get('key') || '';
    if (!isValidKey(key)) {
      return badRequest('A valid key starting with "chats/" is required.');
    }

    try {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      return json(200, { deleted: true, key });
    } catch (err) {
      console.error('[spark-upload] Failed to delete object:', err);
      return json(500, { error: 'Could not delete object.' });
    }
  }

  return json(405, { error: 'Method not allowed.' });
}