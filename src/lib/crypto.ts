import crypto from "crypto";

/**
 * AES-256-GCM encryption for sender names.
 * Key comes from ENCRYPTION_KEY env (32 bytes, base64 or hex).
 * Format: iv(base64):authTag(base64):ciphertext(base64)
 */

function getKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY || "";
  if (!raw) {
    throw new Error("ENCRYPTION_KEY is not set. Generate one: openssl rand -base64 32");
  }
  // hex 64 chars
  if (/^[0-9a-fA-F]{64}$/.test(raw.trim())) {
    return Buffer.from(raw.trim(), "hex");
  }
  // base64
  try {
    const buf = Buffer.from(raw.trim(), "base64");
    if (buf.length === 32) return buf;
  } catch {}
  // raw 32-char string
  if (raw.length === 32) return Buffer.from(raw, "utf8");
  // fallback: derive 32 bytes via SHA-256 (for dev convenience, still deterministic)
  return crypto.createHash("sha256").update(raw).digest();
}

export function encryptSenderName(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSenderName(payload: string): string {
  const key = getKey();
  const parts = payload.split(":");
  if (parts.length !== 3) throw new Error("Invalid encrypted payload");
  const [ivB64, tagB64, cipherB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const encrypted = Buffer.from(cipherB64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}
