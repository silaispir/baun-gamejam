import { createHash, randomBytes, randomInt, createHmac, timingSafeEqual } from "node:crypto";

export const sha256 = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

/** Okunabilir geçici şifre (karışan karakterler yok). */
export function tempPassword(len = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#%";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[randomInt(chars.length)];
  return out;
}

/** Belge doğrulama kodu: BAUN-2026-XXXX-XXXX */
export function certCode(year: number) {
  const a = randomBytes(4).toString("hex").toUpperCase();
  return `BAUN-${year}-${a.slice(0, 4)}-${a.slice(4)}`;
}

export function hmac(value: string) {
  return createHmac("sha256", process.env.SESSION_SECRET ?? "dev").update(value).digest("hex");
}
export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
