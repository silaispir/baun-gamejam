import "server-only";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { SESSION_DAYS } from "./constants";
import { AppError } from "./errors";
import { rateLimit } from "./ratelimit";
import { clientIp } from "./request";
import { audit } from "./audit";

const COOKIE = "gj_session";
const MAX_FAILED = 5;
const LOCK_MIN = 15;

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function createSession(userId: string) {
  const token = randomToken(32);
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.session.create({ data: { id: sha256(token), userId, expiresAt, userAgent: ua } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const c = await cookies();
  const token = c.get(COOKIE)?.value;
  if (token) await db.session.updateMany({ where: { id: sha256(token) }, data: { revokedAt: new Date() } });
  c.delete(COOKIE);
}

/** Kullanıcının tüm oturumlarını iptal eder (şifre değişimi, pasifleştirme). */
export async function revokeAllSessions(userId: string, exceptCurrent = false) {
  let keep: string | undefined;
  if (exceptCurrent) {
    const t = (await cookies()).get(COOKIE)?.value;
    keep = t ? sha256(t) : undefined;
  }
  await db.session.updateMany({ where: { userId, revokedAt: null, ...(keep ? { NOT: { id: keep } } : {}) }, data: { revokedAt: new Date() } });
}

export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({
    where: { id: sha256(token) },
    include: { user: { include: { eventRoles: { where: { active: true }, select: { eventId: true, role: true } } } } },
  });
  if (!s || s.revokedAt || s.expiresAt < new Date() || !s.user.isActive) return null;
  const { passwordHash: _ph, ...user } = s.user;
  return user;
});
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function requireUser(opts: { allowMustChange?: boolean } = {}) {
  const u = await getCurrentUser();
  if (!u) redirect("/giris");
  if (u.mustChangePassword && !opts.allowMustChange) redirect("/hesap/sifre?zorunlu=1");
  return u;
}

export async function login(email: string, password: string) {
  const ip = await clientIp();
  await rateLimit(`login:ip:${ip}`, 20, 15 * 60);
  await rateLimit(`login:email:${email.toLowerCase()}`, 10, 15 * 60);
  const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  const generic = new AppError("E-posta veya şifre hatalı.");
  if (!user) {
    await bcrypt.compare(password, "$2a$12$abcdefghijklmnopqrstuuJvWm8tO9i1fZyW7G0k5y3m3yq4m6u2"); // zamanlama eşitleme
    throw generic;
  }
  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) throw new AppError("Hesap çok sayıda hatalı deneme nedeniyle geçici olarak kilitlendi. 15 dakika sonra tekrar deneyin.");
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    // Süresi dolmuş kilit görüldüyse sayaç sıfırdan başlar; yoksa kilit bitiminden sonraki ilk hatalı deneme hesabı yeniden kilitlerdi.
    const failed = (user.lockedUntil && user.lockedUntil <= now ? 0 : user.failedLogins) + 1;
    await db.user.update({
      where: { id: user.id },
      data: { failedLogins: failed, lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MIN * 6e4) : null },
    });
    await audit({ actorId: user.id, action: "LOGIN_FAILED", entity: "User", entityId: user.id });
    throw generic;
  }
  if (!user.isActive) throw new AppError("Hesabınız pasif durumda. Yöneticiyle iletişime geçin.");
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  await createSession(user.id);
  await audit({ actorId: user.id, action: "LOGIN", entity: "User", entityId: user.id });
  return user;
}

/** Süreli tek kullanımlık token üretir; yalnızca hash'i DB'de saklanır. */
export async function issueToken(userId: string, type: "EMAIL_VERIFY" | "PASSWORD_RESET" | "ACTIVATION", ttlMinutes: number) {
  const token = randomToken(32);
  await db.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } }); // eski tokenlar geçersiz
  await db.authToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMinutes * 6e4) } });
  return token;
}

/** Token'ı atomik olarak tüketir: aynı token iki kez kullanılamaz (eş zamanlı isteklerde bile). */
export async function consumeToken(token: string, type: string) {
  const hash = sha256(token);
  const res = await db.authToken.updateMany({ where: { tokenHash: hash, type, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  if (res.count !== 1) throw new AppError("Bağlantı geçersiz, kullanılmış veya süresi dolmuş.");
  const t = await db.authToken.findUnique({ where: { tokenHash: hash } });
  return t!.userId;
}

export function validatePasswordStrength(pw: string) {
  if (pw.length < 10) throw new AppError("Şifre en az 10 karakter olmalıdır.");
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(pw) || !/\d/.test(pw)) throw new AppError("Şifre en az bir harf ve bir rakam içermelidir.");
}
