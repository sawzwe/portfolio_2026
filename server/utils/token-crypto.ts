// server/utils/token-crypto.ts
// AES-256-GCM encryption for stored Google refresh tokens.
// Key: NUXT_TOKEN_ENCRYPTION_KEY = 64 hex chars (32 bytes). `openssl rand -hex 32`
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createError } from "h3";

function key(): Buffer {
  const hex = String(useRuntimeConfig().tokenEncryptionKey || "");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw createError({
      statusCode: 500,
      message: "NUXT_TOKEN_ENCRYPTION_KEY must be 64 hex characters (openssl rand -hex 32).",
    });
  }
  return Buffer.from(hex, "hex");
}

export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return "v1:" + Buffer.concat([iv, tag, enc]).toString("base64");
}

export function decryptToken(stored: string): string {
  if (!stored.startsWith("v1:")) throw createError({ statusCode: 500, message: "Unknown token format." });
  const raw = Buffer.from(stored.slice(3), "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const enc = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}
