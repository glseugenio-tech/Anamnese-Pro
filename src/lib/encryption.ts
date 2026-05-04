import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";
import { getEncryptionKey } from "@/lib/env-validation";

const PREFIX = "enc:v1:";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;

function getKey() {
  const configuredKey = getEncryptionKey(env);

  if (configuredKey) {
    const key = Buffer.from(configuredKey, "base64");

    if (key.length !== KEY_LENGTH) {
      throw new Error("ENCRYPTION_KEY/DATA_ENCRYPTION_KEY deve conter 32 bytes em base64.");
    }

    return key;
  }

  if (env.NODE_ENV === "production") {
    throw new Error("ENCRYPTION_KEY ou DATA_ENCRYPTION_KEY obrigatoria em producao.");
  }

  const fallback = env.AUTH_SECRET || env.NEXTAUTH_SECRET || "dev-only-insecure-fallback";
  return createHash("sha256").update(fallback).digest();
}

export function encryptText(value: string | null | undefined) {
  if (value === null || value === undefined) {
    return null;
  }

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function decryptText(value: string | null | undefined) {
  if (!value) {
    return "";
  }

  if (!value.startsWith(PREFIX)) {
    return value;
  }

  const [ivBase64, tagBase64, ciphertextBase64] = value.slice(PREFIX.length).split(":");

  if (!ivBase64 || !tagBase64 || !ciphertextBase64) {
    return "";
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", getKey(), Buffer.from(ivBase64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagBase64, "base64url"));

    return Buffer.concat([
      decipher.update(Buffer.from(ciphertextBase64, "base64url")),
      decipher.final()
    ]).toString("utf8");
  } catch {
    return "";
  }
}

export function encryptStringArray(values: string[]) {
  return encryptText(JSON.stringify(values)) ?? "[]";
}

export function decryptStringArray(value: unknown) {
  if (Array.isArray(value)) {
    const strings = value.filter((item): item is string => typeof item === "string");
    return strings.length ? strings : ["nao informado"];
  }

  if (typeof value !== "string") {
    return ["nao informado"];
  }

  const decrypted = decryptText(value);

  try {
    const parsed = JSON.parse(decrypted);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : ["nao informado"];
  } catch {
    return decrypted ? [decrypted] : ["nao informado"];
  }
}
