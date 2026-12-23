const HKDF_SALT = new TextEncoder().encode('spark-aes-gcm-v1-salt');
const HKDF_INFO = new TextEncoder().encode('spark-aes-gcm-v1-key');

function base64ToBytes(value) {
  const raw = atob(value);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function deriveConversationKey(uidA, uidB) {
  const material = [String(uidA), String(uidB)]
    .map((value) => value.trim())
    .sort()
    .join('_');

  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(material),
    'HKDF',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: HKDF_SALT,
      info: HKDF_INFO,
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptMessage(plainText, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plainText || '')
  );

  return {
    ciphertext: bytesToBase64(new Uint8Array(ciphertextBuffer)),
    iv: bytesToBase64(iv),
    encrypted: true,
  };
}

export async function decryptMessage(params, key) {
  const plaintextBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(params.iv) },
    key,
    base64ToBytes(params.ciphertext)
  );
  return new TextDecoder().decode(plaintextBuffer);
}