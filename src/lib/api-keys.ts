import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const API_KEY_PREFIX = "adv_live_";
const KEY_PATTERN = /^adv_live_[A-Za-z0-9_-]{43}$/;

export interface GeneratedApiKey {
  /** Plain key. Show exactly once, never store. */
  plain: string;
  /** SHA-256 hex digest, stored in api_keys.key_hash. */
  hash: string;
  /** "adv_live_" plus the first 8 random characters, for display. */
  prefix: string;
}

export function hashApiKey(plain: string): string {
  return createHash("sha256").update(plain, "utf8").digest("hex");
}

export function generateApiKey(): GeneratedApiKey {
  const plain = API_KEY_PREFIX + randomBytes(32).toString("base64url");
  return { plain, hash: hashApiKey(plain), prefix: plain.slice(0, API_KEY_PREFIX.length + 8) };
}

export function looksLikeApiKey(value: string): boolean {
  return KEY_PATTERN.test(value);
}

/** Extracts the key from an `Authorization: Bearer …` header. */
export function parseBearer(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match ? match[1]! : null;
}

/** Constant-time comparison of two hex digests. */
export function hashesEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
