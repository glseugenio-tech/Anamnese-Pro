import "server-only";

import { decryptText, encryptText } from "@/lib/encryption";

export const ENCRYPTION_VERSION = "aes-256-gcm:v1";

export type EncryptedPayload = {
  encryptionVersion: typeof ENCRYPTION_VERSION;
  ciphertext: string;
};

function parseEncryptedPayload(value: EncryptedPayload | string | null | undefined) {
  if (!value) return null;

  if (typeof value !== "string") {
    return value;
  }

  try {
    const parsed = JSON.parse(value) as Partial<EncryptedPayload>;
    if (parsed.encryptionVersion === ENCRYPTION_VERSION && typeof parsed.ciphertext === "string") {
      return parsed as EncryptedPayload;
    }
  } catch {
    return {
      encryptionVersion: ENCRYPTION_VERSION,
      ciphertext: value
    } satisfies EncryptedPayload;
  }

  return null;
}

export function isEncryptedPayload(value: unknown): value is EncryptedPayload {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<EncryptedPayload>;
  return (
    candidate.encryptionVersion === ENCRYPTION_VERSION &&
    typeof candidate.ciphertext === "string" &&
    candidate.ciphertext.length > 0
  );
}

export function assertEncryptedPayloadFormat(value: unknown, label = "payload criptografado") {
  const parsed = typeof value === "string" ? parseEncryptedPayload(value) : value;

  if (!isEncryptedPayload(parsed)) {
    throw new Error(`${label} ausente ou em formato invalido.`);
  }

  return parsed;
}

export function encryptString(value: string | null | undefined): EncryptedPayload | null {
  if (value === null || value === undefined) return null;
  const ciphertext = encryptText(value);

  if (!ciphertext) return null;

  return {
    encryptionVersion: ENCRYPTION_VERSION,
    ciphertext
  };
}

export function decryptString(value: EncryptedPayload | string | null | undefined): string {
  const payload = parseEncryptedPayload(value);
  if (!payload) return "";
  return decryptText(payload.ciphertext);
}

export function encryptJson(payload: unknown): EncryptedPayload {
  const encrypted = encryptString(JSON.stringify(payload));

  if (!encrypted) {
    throw new Error("Nao foi possivel criptografar o payload clinico.");
  }

  return encrypted;
}

export function decryptJson<T = unknown>(encryptedPayload: EncryptedPayload | string | null | undefined): T {
  const decrypted = decryptString(encryptedPayload);

  if (!decrypted) {
    throw new Error("Nao foi possivel descriptografar o payload clinico.");
  }

  return JSON.parse(decrypted) as T;
}

export function serializeEncryptedPayload(payload: EncryptedPayload | null | undefined) {
  if (!payload) return null;
  assertEncryptedPayloadFormat(payload);
  return JSON.stringify(payload);
}
