export type MediaStorageProvider = 'b2' | 'local';

export interface B2UploadResult {
  storageProvider: 'b2';
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface UploadUrlRequest {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  chatId: string;
}

const uploadEnv = (import.meta as ImportMeta & { env?: ImportMetaEnv }).env;
const UPLOAD_ENDPOINT = uploadEnv?.VITE_UPLOAD_API_URL || '/api/upload-url';

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;
const VIEW_URL_TTL_MS = 50 * 60 * 1000;

interface CachedViewUrl {
  url: string;
  expiresAt: number;
}

const viewUrlCache = new Map<string, CachedViewUrl>();
const viewUrlRequests = new Map<string, Promise<string>>();

export function getUploadApiUrl(): string {
  return UPLOAD_ENDPOINT;
}

export async function requestUploadUrl(
  request: UploadUrlRequest
): Promise<{ uploadUrl: string; key: string }> {
  const response = await fetch(getUploadApiUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    let message = `Upload URL request failed (${response.status}).`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Keep the default message when the response is not JSON.
    }
    throw new Error(message);
  }

  const data = (await response.json()) as { uploadUrl?: string; key?: string };
  if (!data.uploadUrl || !data.key) {
    throw new Error('Invalid upload URL response.');
  }
  return { uploadUrl: data.uploadUrl, key: data.key };
}

export function uploadFileWithProgress(
  file: File,
  uploadUrl: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error('Upload cancelled.'), { name: 'AbortError' }));
      return;
    }

    const xhr = new XMLHttpRequest();
    let settled = false;
    let abortListener: (() => void) | null = null;

    const settle = (action: () => void) => {
      if (settled) return;
      settled = true;
      if (abortListener) {
        signal?.removeEventListener('abort', abortListener);
        abortListener = null;
      }
      action();
    };

    const onAbort = () => {
      xhr.abort();
      settle(() => reject(Object.assign(new Error('Upload cancelled.'), { name: 'AbortError' })));
    };

    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onProgress) return;
      const percent = Math.round((event.loaded / event.total) * 100);
      onProgress(Math.max(1, Math.min(99, percent)));
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        settle(resolve);
      } else {
        settle(() => reject(new Error(`Upload failed (${xhr.status}).`)));
      }
    };
    xhr.onerror = () => settle(() => reject(new Error('Network error during upload.')));
    xhr.ontimeout = () => settle(() => reject(new Error('Upload timed out.')));
    xhr.onabort = () =>
      settle(() => reject(Object.assign(new Error('Upload cancelled.'), { name: 'AbortError' })));

    signal?.addEventListener('abort', onAbort, { once: true });
    xhr.send(file);
  });
}

export async function uploadMediaToB2(
  file: File,
  chatId: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<B2UploadResult> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 250 MB limit.');
  }

  const mimeType = file.type || 'application/octet-stream';
  const { uploadUrl, key } = await requestUploadUrl({
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
    chatId,
  });

  await uploadFileWithProgress(file, uploadUrl, onProgress, signal);

  return {
    storageProvider: 'b2',
    storageKey: key,
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
  };
}

export async function requestB2ViewUrl(key: string, force = false): Promise<string> {
  const cached = viewUrlCache.get(key);
  if (!force && cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  const pending = viewUrlRequests.get(key);
  if (pending) return pending;

  const promise = (async () => {
    const response = await fetch(`${getUploadApiUrl()}?key=${encodeURIComponent(key)}`);
    if (!response.ok) {
      throw new Error(`View URL request failed (${response.status}).`);
    }
    const data = (await response.json()) as { viewUrl?: string };
    if (!data.viewUrl) throw new Error('Invalid view URL response.');

    viewUrlCache.set(key, {
      url: data.viewUrl,
      expiresAt: Date.now() + VIEW_URL_TTL_MS,
    });
    return data.viewUrl;
  })();

  viewUrlRequests.set(key, promise);
  try {
    return await promise;
  } finally {
    viewUrlRequests.delete(key);
  }
}

export async function deleteB2Object(key: string): Promise<void> {
  const response = await fetch(
    `${getUploadApiUrl()}?key=${encodeURIComponent(key)}`,
    { method: 'DELETE' }
  );
  if (!response.ok) {
    throw new Error(`Delete request failed (${response.status}).`);
  }
}