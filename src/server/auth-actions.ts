"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { consumeToken, createSession, destroySession, hashPassword, issueToken, login, requireUser, revokeAllSessions, verifyPassword } from "@/lib/auth";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { emailSchema, nameSchema, passwordSchema, isUniversityEmail, formObj, allowedEmailDomains } from "@/lib/validators";
import { queueEmail, kickOutbox } from "@/lib/mail";
import { rateLimit } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request";
import { audit } from "@/lib/audit";

const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";

function safeNext(n: string | undefined) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/panel";
}

export async function loginAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  let next = "/panel";
  const r = await safeAction(async () => {
    const d = z.object({ email: emailSchema, password: z.string().min(1, "Şifre gerekli."), next: z.string().optional() }).parse(formObj(fd));
    const u = await login(d.email, d.password);
    next = u.mustChangePassword ? "/hesap/sifre?zorunlu=1" : safeNext(d.next);
  });
  if (r.ok) redirect(next);
  return r;
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

export async function registerAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    await rateLimit(`register:${await clientIp()}`, 5, 3600);
    const d = z.object({ name: nameSchema, email: emailSchema, password: passwordSchema, password2: z.string() })
      .refine((x) => x.password === x.password2, { message: "Şifreler eşleşmiyor.", path: ["password2"] }).parse(formObj(fd));
    if (!isUniversityEmail(d.email)) throw new AppError(`Yalnızca Balıkesir Üniversitesi e-posta adresleriyle kayıt olunabilir (${allowedEmailDomains().map((x) => "@" + x).join(", ")}).`);
    const exists = await db.user.findUnique({ where: { email: d.email } });
    // Hesap varlığını sızdırmamak için aynı mesaj döner
    if (!exists) {
      const user = await db.user.create({ data: { name: d.name, email: d.email, passwordHash: await hashPassword(d.password) } });
      const token = await issueToken(user.id, "EMAIL_VERIFY", 60 * 24);
      await queueEmail({ to: user.email, template: "EMAIL_VERIFY", vars: { name: user.name, link: `${APP_URL()}/eposta-dogrula/${token}` },
        fallbackSubject: "E-posta adresinizi doğrulayın", fallbackBody: "Merhaba {{name}},\n\nHesabınızı etkinleştirmek için bağlantıya tıklayın (24 saat geçerli):\n{{link}}" });
      kickOutbox();
      await audit({ actorId: user.id, action: "REGISTER", entity: "User", entityId: user.id });
    }
    return { ok: true, message: "Kayıt alındı. Üniversite e-posta adresinize gönderilen doğrulama bağlantısına tıklayarak hesabınızı etkinleştirin." };
  });
}

export async function verifyEmail(token: string) {
  try {
    const userId = await consumeToken(token, "EMAIL_VERIFY");
    await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    await audit({ actorId: userId, action: "EMAIL_VERIFIED", entity: "User", entityId: userId });
    return true;
  } catch {
    return false;
  }
}

export async function forgotPasswordAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    await rateLimit(`forgot:${await clientIp()}`, 5, 3600);
    const { email } = z.object({ email: emailSchema }).parse(formObj(fd));
    const user = await db.user.findUnique({ where: { email } });
    if (user?.isActive) {
      const token = await issueToken(user.id, "PASSWORD_RESET", 30);
      await queueEmail({ to: user.email, template: "PASSWORD_RESET", vars: { name: user.name, link: `${APP_URL()}/sifre-sifirla/${token}` },
        fallbackSubject: "Şifre sıfırlama", fallbackBody: "Merhaba {{name}},\n\nŞifrenizi sıfırlamak için bağlantı (30 dakika geçerli, tek kullanımlık):\n{{link}}\n\nBu isteği siz yapmadıysanız dikkate almayın." });
      kickOutbox();
    }
    return { ok: true, message: "Bu adrese kayıtlı bir hesap varsa sıfırlama bağlantısı gönderildi." };
  });
}

/** Şifre sıfırlama ve hesap aktivasyonu aynı akışı kullanır (süreli, tek kullanımlık). */
export async function resetPasswordAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  const r = await safeAction(async () => {
    const d = z.object({ token: z.string().min(10), type: z.enum(["PASSWORD_RESET", "ACTIVATION"]), password: passwordSchema, password2: z.string() })
      .refine((x) => x.password === x.password2, { message: "Şifreler eşleşmiyor.", path: ["password2"] }).parse(formObj(fd));
    const userId = await consumeToken(d.token, d.type);
    await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(d.password), mustChangePassword: false, failedLogins: 0, lockedUntil: null, emailVerifiedAt: new Date() } });
    await revokeAllSessions(userId);
    await audit({ actorId: userId, action: d.type === "ACTIVATION" ? "ACCOUNT_ACTIVATED" : "PASSWORD_RESET", entity: "User", entityId: userId });
  });
  if (r.ok) redirect("/giris?sifirlandi=1");
  return r;
}

export async function changePasswordAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  const r = await safeAction(async () => {
    const u = await requireUser({ allowMustChange: true });
    const d = z.object({ current: z.string().min(1, "Mevcut şifre gerekli."), password: passwordSchema, password2: z.string() })
      .refine((x) => x.password === x.password2, { message: "Şifreler eşleşmiyor.", path: ["password2"] })
      .refine((x) => x.password !== x.current, { message: "Yeni şifre eskisiyle aynı olamaz.", path: ["password"] }).parse(formObj(fd));
    const full = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    if (!(await verifyPassword(d.current, full.passwordHash))) throw new AppError("Mevcut şifre hatalı.");
    // Geçici şifre yeniden kullanılamaz: hash değişir ve mustChangePassword kapanır
    await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(d.password), mustChangePassword: false } });
    await revokeAllSessions(u.id);
    await createSession(u.id);
    await audit({ actorId: u.id, action: "PASSWORD_CHANGED", entity: "User", entityId: u.id });
  });
  if (r.ok) redirect("/panel?sifre=1");
  return r;
}

export async function updateProfileAction(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const u = await requireUser();
    const d = z.object({ name: nameSchema, phone: z.string().trim().max(20).optional(), bio: z.string().trim().max(500).optional() }).parse(formObj(fd));
    await db.user.update({ where: { id: u.id }, data: { name: d.name, phone: d.phone || null, bio: d.bio || null } });
    return { ok: true, message: "Profil güncellendi." };
  });
}

export async function revokeOtherSessionsAction(): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const u = await requireUser();
    await revokeAllSessions(u.id, true);
    await audit({ actorId: u.id, action: "SESSIONS_REVOKED", entity: "User", entityId: u.id });
    return { ok: true, message: "Diğer tüm oturumlar kapatıldı." };
  });
}
