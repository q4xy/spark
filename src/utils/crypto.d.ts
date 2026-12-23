export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  encrypted: true;
}

export function deriveConversationKey(uidA: string, uidB: string): Promise<CryptoKey>;

export function encryptMessage(
  plainText: string,
  key: CryptoKey
): Promise<EncryptedPayload>;

export function decryptMessage(
  params: { ciphertext: string; iv: string },
  key: CryptoKey
): Promise<string>;