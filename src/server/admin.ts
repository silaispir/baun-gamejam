"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { requireAdmin } from "@/lib/authz";
import { formObj, emailSchema, intInput } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { issueToken, revokeAllSessions } from "@/lib/auth";
import { kickOutbox, processOutbox, queueEmail } from "@/lib/mail";
import { slugify } from "@/lib/format";
import { creativeConfigSchema, parseCfg } from "@/lib/settings";
import { parseSchedule, slugSchema } from "@/components/events/schedule";
import { DEFAULT_THEME } from "@/components/events/theme";
import { EMAIL_TEMPLATE_KEYS } from "@/components/events/admin-constants";
import { appUrl } from "@/lib/app-url";
import { purgeExpiredTranscripts } from "@/server/retention";

type R = Promise<ActionResult<unknown>>;
type Prev = ActionResult<unknown> | null;
const APP_URL = appUrl;
const opt = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

// ───────────── Etkinlik oluşturma / kopyalama ─────────────
export async function createEventAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const raw = formObj(fd);
    const d = z.object({
      name: z.string().trim().min(3, "Ad en az 3 karakter.").max(120),
      year: intInput(2000, 2100),
      slug: z.string().optional(),
      copyFromId: z.string().optional(),
      organizerEmail: z.string().optional(),
    }).parse(raw);
    const s = parseSchedule(raw);
    const slug = slugSchema.parse(opt(d.slug) ?? slugify(`${d.name} ${d.year}`));
    if (await db.event.findUnique({ where: { slug } })) throw new AppError("Bu adres (slug) zaten kullanılıyor.");

    const src = opt(d.copyFromId) ? await db.event.findUnique({ where: { id: d.copyFromId! } }) : null;
    if (opt(d.copyFromId) && !src) throw new AppError("Kopyalanacak etkinlik bulunamadı.");
    const text = (k: "description" | "location" | "contact", min: number, label: string) => {
      const v = opt(raw[k]) ?? src?.[k];
      if (!v || v.length < min) throw new AppError(`${label} gerekli.`);
      return v;
    };
    const numOr = (k: string, fallback: number | undefined, min: number, max: number) => {
      const v = opt(raw[k]);
      return v === undefined ? (fallback ?? (() => { throw new AppError("Kontenjan/süre alanları gerekli."); })()) : intInput(min, max).parse(v);
    };
    const organizer = opt(d.organizerEmail) ? await db.user.findUnique({ where: { email: emailSchema.parse(d.organizerEmail) } }) : null;
    if (opt(d.organizerEmail) && !organizer) throw new AppError("Organizatör e-postasıyla kayıtlı kullanıcı bulunamadı.");

    const created = await db.$transaction(async (tx) => {
      const ev = await tx.event.create({
        data: {
          name: d.name, year: d.year, slug, status: "DRAFT", copiedFromId: src?.id ?? null, ...s,
          description: text("description", 10, "Açıklama"), location: text("location", 2, "Konum"), contact: text("contact", 3, "İletişim"),
          rules: src?.rules ?? "", jamRules: src?.jamRules ?? "",
          programmerQuota: numOr("programmerQuota", src?.programmerQuota, 0, 500),
          designerQuota: numOr("designerQuota", src?.designerQuota, 0, 500),
          confirmDeadlineDays: numOr("confirmDeadlineDays", src?.confirmDeadlineDays, 1, 30),
          ...(src ? {
            selectionConfig: src.selectionConfig, attendanceConfig: src.attendanceConfig, teamConfig: src.teamConfig,
            certificateConfig: src.certificateConfig, visibilityConfig: src.visibilityConfig,
            creativeConfig: JSON.stringify({ ...parseCfg(creativeConfigSchema, src.creativeConfig), deadline: null }),
          } : {}),
        },
      });
      if (src) {
        const theme = (await tx.eventTheme.findFirst({ where: { eventId: src.id, isActive: true } })) ?? (await tx.eventTheme.findFirst({ where: { eventId: src.id }, orderBy: { version: "desc" } }));
        const [faqs, fields, criteria, rates] = await Promise.all([
          tx.faq.findMany({ where: { eventId: src.id }, orderBy: { order: "asc" } }),
          tx.formField.findMany({ where: { eventId: src.id } }),
          tx.criterion.findMany({ where: { eventId: src.id } }),
          tx.rateCard.findMany({ where: { eventId: src.id, userId: null, sessionId: null } }),
        ]);
        await tx.eventTheme.create({ data: { eventId: ev.id, version: 1, isActive: true,
          ...(theme ? { primaryColor: theme.primaryColor, accentColor: theme.accentColor, bgColor: theme.bgColor, textColor: theme.textColor, font: theme.font, layout: theme.layout, logoUrl: theme.logoUrl, coverUrl: theme.coverUrl, backgroundUrl: theme.backgroundUrl } : DEFAULT_THEME) } });
        if (faqs.length) await tx.faq.createMany({ data: faqs.map((f) => ({ eventId: ev.id, question: f.question, answer: f.answer, order: f.order })) });
        if (fields.length) await tx.formField.createMany({ data: fields.map((f) => ({ eventId: ev.id, key: f.key, label: f.label, type: f.type, options: f.options, required: f.required, enabled: f.enabled, order: f.order })) });
        if (criteria.length) await tx.criterion.createMany({ data: criteria.map((c) => ({ eventId: ev.id, scope: c.scope, source: c.source, category: c.category, name: c.name, weight: c.weight, minScore: c.minScore, maxScore: c.maxScore, order: c.order })) });
        if (rates.length) await tx.rateCard.createMany({ data: rates.map((r) => ({ eventId: ev.id, role: r.role, hourlyRate: r.hourlyRate })) });
      } else {
        await tx.eventTheme.create({ data: { eventId: ev.id, version: 1, isActive: true, ...DEFAULT_THEME } });
      }
      if (organizer) await tx.eventRole.create({ data: { eventId: ev.id, userId: organizer.id, role: "ORGANIZER" } });
      return ev;
    });
    await audit({ actorId: admin.id, eventId: created.id, action: src ? "EVENT_COPIED" : "EVENT_CREATED", entity: "Event", entityId: created.id, data: { copiedFromId: src?.id ?? null, hasOrganizer: !!organizer } });
    revalidatePath("/panel/admin/etkinlikler");
    return { ok: true, message: `"${created.name}" taslak olarak oluşturuldu.${organizer ? "" : " Henüz organizatörü yok; e-postayla organizatör atamak için etkinliğin Ekip sayfasını kullanın."}` };
  });
}

// ───────────── Kullanıcılar ─────────────
const userIdOnly = z.object({ userId: z.string().min(1) });

export async function setUserActiveAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = userIdOnly.extend({ active: z.enum(["1", "0"]) }).parse(formObj(fd));
    if (d.userId === admin.id) throw new AppError("Kendi hesabınızı pasifleştiremezsiniz.");
    const u = await db.user.findUnique({ where: { id: d.userId } });
    if (!u) throw new AppError("Kullanıcı bulunamadı.");
    await db.user.update({ where: { id: u.id }, data: { isActive: d.active === "1" } });
    if (d.active === "0") await revokeAllSessions(u.id);
    await audit({ actorId: admin.id, action: d.active === "1" ? "USER_ACTIVATED" : "USER_DEACTIVATED", entity: "User", entityId: u.id });
    revalidatePath("/panel/admin/kullanicilar");
    return { ok: true, message: d.active === "1" ? "Kullanıcı etkinleştirildi." : "Kullanıcı pasifleştirildi, oturumları kapatıldı." };
  });
}

export async function setUserAdminAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = userIdOnly.extend({ admin: z.enum(["1", "0"]) }).parse(formObj(fd));
    if (d.userId === admin.id) throw new AppError("Kendi yönetici yetkinizi kaldıramazsınız.");
    const u = await db.user.findUnique({ where: { id: d.userId } });
    if (!u) throw new AppError("Kullanıcı bulunamadı.");
    if (d.admin === "1" && !u.isActive) throw new AppError("Pasif kullanıcıya yönetici yetkisi verilemez.");
    await db.user.update({ where: { id: u.id }, data: { systemRole: d.admin === "1" ? "ADMIN" : "USER" } });
    await audit({ actorId: admin.id, action: d.admin === "1" ? "ADMIN_GRANTED" : "ADMIN_REVOKED", entity: "User", entityId: u.id });
    revalidatePath("/panel/admin/kullanicilar");
    return { ok: true, message: d.admin === "1" ? "Yönetici yetkisi verildi." : "Yönetici yetkisi alındı." };
  });
}

export async function sendResetLinkAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = userIdOnly.parse(formObj(fd));
    const u = await db.user.findUnique({ where: { id: d.userId } });
    if (!u || !u.isActive) throw new AppError("Aktif kullanıcı bulunamadı.");
    const token = await issueToken(u.id, "PASSWORD_RESET", 30);
    await queueEmail({ to: u.email, template: "PASSWORD_RESET", vars: { name: u.name, link: `${APP_URL()}/sifre-sifirla/${token}` },
      fallbackSubject: "Şifre sıfırlama", fallbackBody: "Merhaba {{name}},\n\nŞifrenizi sıfırlamak için bağlantı (30 dakika geçerli, tek kullanımlık):\n{{link}}\n\nBu isteği siz yapmadıysanız dikkate almayın." });
    kickOutbox();
    await audit({ actorId: admin.id, action: "PASSWORD_RESET_SENT", entity: "User", entityId: u.id });
    return { ok: true, message: "Sıfırlama bağlantısı e-posta kuyruğuna eklendi." };
  });
}

export async function unlockUserAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = userIdOnly.parse(formObj(fd));
    const r = await db.user.updateMany({ where: { id: d.userId }, data: { failedLogins: 0, lockedUntil: null } });
    if (r.count !== 1) throw new AppError("Kullanıcı bulunamadı.");
    await audit({ actorId: admin.id, action: "USER_UNLOCKED", entity: "User", entityId: d.userId });
    revalidatePath("/panel/admin/kullanicilar");
    return { ok: true, message: "Hesap kilidi kaldırıldı." };
  });
}

// ───────────── Fakülte / bölüm ─────────────
const nameField = z.string().trim().min(2, "Ad en az 2 karakter.").max(120);

export async function createFacultyAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ name: nameField }).parse(formObj(fd));
    const f = await db.faculty.create({ data: { name: d.name } });
    await audit({ actorId: admin.id, action: "FACULTY_CREATED", entity: "Faculty", entityId: f.id });
    revalidatePath("/panel/admin/fakulteler");
    return { ok: true, message: "Fakülte eklendi." };
  });
}
export async function renameFacultyAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ id: z.string(), name: nameField }).parse(formObj(fd));
    await db.faculty.update({ where: { id: d.id }, data: { name: d.name } });
    await audit({ actorId: admin.id, action: "FACULTY_RENAMED", entity: "Faculty", entityId: d.id });
    revalidatePath("/panel/admin/fakulteler");
    return { ok: true, message: "Fakülte güncellendi." };
  });
}
export async function deleteFacultyAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ id: z.string() }).parse(formObj(fd));
    if (await db.application.count({ where: { facultyId: d.id } })) throw new AppError("Bu fakülteye ait başvurular var; silinemez.");
    await db.faculty.delete({ where: { id: d.id } });
    await audit({ actorId: admin.id, action: "FACULTY_DELETED", entity: "Faculty", entityId: d.id });
    revalidatePath("/panel/admin/fakulteler");
    return { ok: true, message: "Fakülte ve bölümleri silindi." };
  });
}
export async function createDepartmentAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ facultyId: z.string(), name: nameField }).parse(formObj(fd));
    if (!(await db.faculty.findUnique({ where: { id: d.facultyId } }))) throw new AppError("Fakülte bulunamadı.");
    const x = await db.department.create({ data: { facultyId: d.facultyId, name: d.name } });
    await audit({ actorId: admin.id, action: "DEPARTMENT_CREATED", entity: "Department", entityId: x.id });
    revalidatePath("/panel/admin/fakulteler");
    return { ok: true, message: "Bölüm eklendi." };
  });
}
export async function renameDepartmentAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ id: z.string(), name: nameField }).parse(formObj(fd));
    await db.department.update({ where: { id: d.id }, data: { name: d.name } });
    await audit({ actorId: admin.id, action: "DEPARTMENT_RENAMED", entity: "Department", entityId: d.id });
    revalidatePath("/panel/admin/fakulteler");
    return { ok: true, message: "Bölüm güncellendi." };
  });
}
export async function deleteDepartmentAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ id: z.string() }).parse(formObj(fd));
    if (await db.application.count({ where: { departmentId: d.id } })) throw new AppError("Bu bölüme ait başvurular var; silinemez.");
    await db.department.delete({ where: { id: d.id } });
    await audit({ actorId: admin.id, action: "DEPARTMENT_DELETED", entity: "Department", entityId: d.id });
    revalidatePath("/panel/admin/fakulteler");
    return { ok: true, message: "Bölüm silindi." };
  });
}

// ───────────── E-posta kuyruğu / şablonlar ─────────────
export async function processOutboxAction(): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const r = await processOutbox(50);
    await audit({ actorId: admin.id, action: "OUTBOX_PROCESSED", entity: "EmailOutbox", data: r });
    revalidatePath("/panel/admin/eposta");
    return { ok: true, message: `İşlendi: ${r.sent} gönderildi, ${r.failed} başarısız.` };
  });
}

export async function retryEmailAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ id: z.string() }).parse(formObj(fd));
    const r = await db.emailOutbox.updateMany({ where: { id: d.id, status: "FAILED" }, data: { status: "PENDING", attempts: 0, nextTryAt: new Date() } });
    if (r.count !== 1) throw new AppError("Yalnızca başarısız e-postalar yeniden denenebilir.");
    await audit({ actorId: admin.id, action: "EMAIL_RETRY", entity: "EmailOutbox", entityId: d.id });
    revalidatePath("/panel/admin/eposta");
    return { ok: true, message: "Yeniden deneme için kuyruğa alındı." };
  });
}

const KEYS = EMAIL_TEMPLATE_KEYS.map((k) => k.key) as [string, ...string[]];
export async function saveTemplateAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ key: z.enum(KEYS), eventId: z.string().optional(), subject: z.string().trim().min(3, "Konu gerekli.").max(200), body: z.string().trim().min(5, "İçerik gerekli.").max(5000) }).parse(formObj(fd));
    const eventId = opt(d.eventId) ?? null;
    if (eventId && !(await db.event.findUnique({ where: { id: eventId }, select: { id: true } }))) throw new AppError("Etkinlik bulunamadı.");
    const existing = await db.emailTemplate.findFirst({ where: { eventId, key: d.key } });
    if (existing) await db.emailTemplate.update({ where: { id: existing.id }, data: { subject: d.subject, body: d.body } });
    else await db.emailTemplate.create({ data: { eventId, key: d.key, subject: d.subject, body: d.body } });
    await audit({ actorId: admin.id, eventId, action: "EMAIL_TEMPLATE_SAVED", entity: "EmailTemplate", entityId: existing?.id, data: { key: d.key } });
    revalidatePath("/panel/admin/eposta");
    return { ok: true, message: "Şablon kaydedildi." };
  });
}

export async function deleteTemplateAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const d = z.object({ id: z.string() }).parse(formObj(fd));
    const t = await db.emailTemplate.findUnique({ where: { id: d.id } });
    if (!t) throw new AppError("Şablon bulunamadı.");
    await db.emailTemplate.delete({ where: { id: t.id } });
    await audit({ actorId: admin.id, eventId: t.eventId, action: "EMAIL_TEMPLATE_DELETED", entity: "EmailTemplate", entityId: t.id, data: { key: t.key } });
    revalidatePath("/panel/admin/eposta");
    return { ok: true, message: "Şablon silindi; varsayılan metin kullanılacak." };
  });
}

// ───────────── Kişisel veri saklama ─────────────
export async function purgeTranscriptsAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const admin = await requireAdmin();
    const days = z.coerce.number().int("Gün sayısı tam sayı olmalı.").min(30, "Saklama süresi en az 30 gün olmalı.").max(3650).parse(fd.get("days"));
    const r = await purgeExpiredTranscripts(days);
    await audit({ actorId: admin.id, action: "RETENTION_PURGE", entity: "StoredFile", entityId: null, data: { days, files: r.files, bytes: r.bytes, events: r.events } });
    revalidatePath("/panel/admin/saklama");
    return { ok: true, message: r.files || r.events ? `${r.files} transkript dosyası silindi, ${r.events} etkinliğin ayrıştırılmış transkript verisi temizlendi.` : "Saklama süresi dolan transkript yok." };
  });
}
