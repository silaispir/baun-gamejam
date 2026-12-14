"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { emailSchema, formObj, hexColor, intInput, nameSchema } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { hashPassword, issueToken } from "@/lib/auth";
import { tempPassword } from "@/lib/crypto";
import { kickOutbox, queueEmail } from "@/lib/mail";
import { fileUrl, saveUpload } from "@/lib/files";
import { attendanceConfigSchema, certificateConfigSchema, parseCfg, selectionConfigSchema, visibilityConfigSchema } from "@/lib/settings";
import { slugSchema, parseSchedule } from "@/components/events/schedule";
import { LAYOUTS, THEME_FONTS, contrast, DEFAULT_THEME } from "@/components/events/theme";

type R = Promise<ActionResult<unknown>>;
type Prev = ActionResult<unknown> | null;

/** Organizatör yetkisi + arşiv kilidi. */
async function organizer(eventId: string) {
  const ctx = await eventAction(eventId, ["ORGANIZER"]);
  assertNotArchived(ctx.event);
  return ctx;
}
const idOnly = z.object({ eventId: z.string().min(1) });
const bust = (eventId: string, slug: string, ...more: string[]) => {
  revalidatePath(`/panel/e/${eventId}`, "layout");
  revalidatePath(`/etkinlik/${slug}`);
  revalidatePath("/");
  more.forEach((m) => revalidatePath(m));
};

// ───────────── Genel bilgiler / takvim / kontenjan ─────────────
export async function updateGeneralAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({
      name: z.string().trim().min(3, "Ad en az 3 karakter.").max(120),
      year: intInput(2000, 2100),
      slug: slugSchema,
      description: z.string().trim().min(10, "Açıklama en az 10 karakter.").max(5000),
      location: z.string().trim().min(2, "Konum gerekli.").max(160),
      contact: z.string().trim().min(3, "İletişim bilgisi gerekli.").max(300),
      rules: z.string().trim().max(10000).default(""),
    }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    const { eventId, ...data } = d;
    if (data.slug !== ctx.event.slug && (await db.event.findUnique({ where: { slug: data.slug } }))) throw new AppError("Bu adres başka bir etkinlikte kullanılıyor.");
    await db.event.update({ where: { id: eventId }, data });
    await audit({ actorId: ctx.user.id, eventId, action: "EVENT_UPDATED", entity: "Event", entityId: eventId, data: { section: "general", slugChanged: data.slug !== ctx.event.slug } });
    bust(eventId, ctx.event.slug, `/etkinlik/${data.slug}`);
    return { ok: true, message: "Genel bilgiler kaydedildi." };
  });
}

export async function updateScheduleAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const raw = formObj(fd);
    const { eventId } = idOnly.parse(raw);
    const ctx = await organizer(eventId);
    const s = parseSchedule(raw);
    await db.event.update({ where: { id: eventId }, data: s });
    await audit({ actorId: ctx.user.id, eventId, action: "EVENT_UPDATED", entity: "Event", entityId: eventId, data: { section: "schedule" } });
    bust(eventId, ctx.event.slug);
    return { ok: true, message: "Takvim kaydedildi." };
  });
}

export async function updateQuotaAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ programmerQuota: intInput(0, 500), designerQuota: intInput(0, 500), confirmDeadlineDays: intInput(1, 30) }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    const { eventId, ...data } = d;
    await db.event.update({ where: { id: eventId }, data });
    await audit({ actorId: ctx.user.id, eventId, action: "EVENT_UPDATED", entity: "Event", entityId: eventId, data: { section: "quota", ...data } });
    bust(eventId, ctx.event.slug);
    return { ok: true, message: "Kontenjan ayarları kaydedildi." };
  });
}

// ───────────── JSON yapılandırmaları ─────────────
const num = (min: number, max: number) => z.coerce.number({ invalid_type_error: "Sayı girin." }).min(min, `En az ${min}`).max(max, `En fazla ${max}`);

export async function updateConfigAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const raw = formObj(fd);
    const { eventId } = idOnly.parse(raw);
    const kind = z.enum(["selection", "attendance", "certificate", "visibility"]).parse(raw.kind);
    const ctx = await organizer(eventId);
    let data: Record<string, string>;
    if (kind === "selection") {
      const years = (raw.priorityYears ?? "").split(",").map((x) => x.trim()).filter(Boolean).map(Number);
      if (years.some((y) => !Number.isInteger(y))) throw new AppError("Öncelikli sınıflar virgülle ayrılmış tam sayılar olmalı (örn. 2,3).");
      const v = selectionConfigSchema.parse({ priorityYears: [...new Set(years)], priorityBonus: num(0, 100).parse(raw.priorityBonus), rejectedBonus: num(0, 100).parse(raw.rejectedBonus) });
      data = { selectionConfig: JSON.stringify(v) };
    } else if (kind === "attendance") {
      const lateAfterMin = raw.lateAfterMin == null || raw.lateAfterMin === "" ? parseCfg(attendanceConfigSchema, ctx.event.attendanceConfig).lateAfterMin : num(0, 240).parse(raw.lateAfterMin);
      if (!Number.isInteger(lateAfterMin)) throw new AppError("Geç sayılma süresi tam sayı (dakika) olmalı.");
      const v = attendanceConfigSchema.parse({ threshold: num(0, 100).parse(raw.threshold), lateCountsAs: num(0, 1).parse(raw.lateCountsAs), excusedCountsAs: num(0, 1).parse(raw.excusedCountsAs), warnBelow: num(0, 100).parse(raw.warnBelow), lateAfterMin });
      if (v.warnBelow < v.threshold) throw new AppError("Uyarı eşiği, devam eşiğinden küçük olamaz.");
      data = { attendanceConfig: JSON.stringify(v) };
    } else if (kind === "certificate") {
      const v = certificateConfigSchema.parse({ participantMinAttendance: num(0, 100).parse(raw.participantMinAttendance), requireSubmission: raw.requireSubmission === "on" });
      data = { certificateConfig: JSON.stringify(v) };
    } else {
      const v = visibilityConfigSchema.parse(Object.fromEntries(["showInstructors", "showOrganizers", "showSponsors", "showFaq", "showCountdown"].map((k) => [k, raw[k] === "on"])));
      data = { visibilityConfig: JSON.stringify(v) };
    }
    await db.event.update({ where: { id: eventId }, data });
    await audit({ actorId: ctx.user.id, eventId, action: "EVENT_CONFIG_UPDATED", entity: "Event", entityId: eventId, data: { kind } });
    bust(eventId, ctx.event.slug);
    return { ok: true, message: "Ayarlar kaydedildi." };
  });
}

// ───────────── Durum geçişleri ─────────────
export async function changeStatusAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ to: z.enum(["PUBLISHED", "ARCHIVED"]) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    const from = d.to === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    if (ctx.event.status !== from) throw new AppError(d.to === "PUBLISHED" ? "Yalnızca taslak etkinlik yayınlanabilir." : "Yalnızca yayındaki etkinlik arşivlenebilir.");
    if (d.to === "PUBLISHED") {
      const hasTheme = await db.eventTheme.findFirst({ where: { eventId: d.eventId, isActive: true } });
      if (!hasTheme) {
        const last = await db.eventTheme.findFirst({ where: { eventId: d.eventId }, orderBy: { version: "desc" } });
        if (last) await db.eventTheme.update({ where: { id: last.id }, data: { isActive: true } });
        else await db.eventTheme.create({ data: { eventId: d.eventId, version: 1, isActive: true, ...DEFAULT_THEME } });
      }
    }
    const r = await db.event.updateMany({ where: { id: d.eventId, status: from }, data: { status: d.to } });
    if (r.count !== 1) throw new AppError("Etkinlik durumu bu arada değişti. Sayfayı yenileyin.");
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.to === "PUBLISHED" ? "EVENT_PUBLISHED" : "EVENT_ARCHIVED", entity: "Event", entityId: d.eventId, data: { from, to: d.to } });
    bust(d.eventId, ctx.event.slug, "/arsiv");
    return { ok: true, message: d.to === "PUBLISHED" ? "Etkinlik yayınlandı." : "Etkinlik arşivlendi; artık düzenlenemez." };
  });
}

// ───────────── SSS ─────────────
export async function saveFaqAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ id: z.string().optional(), question: z.string().trim().min(3, "Soru en az 3 karakter.").max(300), answer: z.string().trim().min(2, "Cevap gerekli.").max(3000) }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    if (d.id) {
      const f = await db.faq.findFirst({ where: { id: d.id, eventId: d.eventId } });
      if (!f) throw new AppError("Kayıt bulunamadı.");
      await db.faq.update({ where: { id: f.id }, data: { question: d.question, answer: d.answer } });
    } else {
      const max = await db.faq.aggregate({ where: { eventId: d.eventId }, _max: { order: true } });
      await db.faq.create({ data: { eventId: d.eventId, question: d.question, answer: d.answer, order: (max._max.order ?? 0) + 1 } });
    }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.id ? "FAQ_UPDATED" : "FAQ_CREATED", entity: "Faq", entityId: d.id });
    bust(d.eventId, ctx.event.slug);
    return { ok: true, message: "SSS kaydedildi." };
  });
}

export async function deleteFaqAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ id: z.string() }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    const r = await db.faq.deleteMany({ where: { id: d.id, eventId: d.eventId } });
    if (r.count !== 1) throw new AppError("Kayıt bulunamadı.");
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "FAQ_DELETED", entity: "Faq", entityId: d.id });
    bust(d.eventId, ctx.event.slug);
    return { ok: true, message: "Silindi." };
  });
}

export async function moveFaqAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ id: z.string(), dir: z.enum(["up", "down"]) }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    await db.$transaction(async (tx) => {
      const list = await tx.faq.findMany({ where: { eventId: d.eventId }, orderBy: [{ order: "asc" }, { id: "asc" }], select: { id: true } });
      const i = list.findIndex((f) => f.id === d.id);
      if (i < 0) throw new AppError("Kayıt bulunamadı.");
      const j = d.dir === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j]!, list[i]!];
      for (let k = 0; k < list.length; k++) await tx.faq.update({ where: { id: list[k]!.id }, data: { order: k + 1 } });
    });
    bust(d.eventId, ctx.event.slug);
    return { ok: true };
  });
}

// ───────────── Tema (versiyonlu) ─────────────
const ASSETS = [["logo", "logoUrl", "removeLogo"], ["cover", "coverUrl", "removeCover"], ["background", "backgroundUrl", "removeBackground"]] as const;

/** Her kayıt YENİ bir EventTheme satırıdır; eski satırların içeriği asla değiştirilmez veya silinmez. */
export async function saveThemeAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const raw = formObj(fd);
    const d = idOnly.extend({
      primaryColor: hexColor, accentColor: hexColor, bgColor: hexColor, textColor: hexColor,
      font: z.enum(THEME_FONTS), layout: z.enum(LAYOUTS), baseId: z.string().optional(), activate: z.string().optional(),
    }).parse(raw);
    const ctx = await organizer(d.eventId);
    if (contrast(d.textColor, d.bgColor) < 3) throw new AppError("Metin ve arka plan renkleri arasındaki kontrast çok düşük (en az 3:1). Okunabilirlik için renkleri değiştirin.");
    const base = d.baseId ? await db.eventTheme.findFirst({ where: { id: d.baseId, eventId: d.eventId } }) : null;
    const urls: Record<string, string | null> = {};
    for (const [field, col, rm] of ASSETS) {
      const f = fd.get(field);
      if (f instanceof File && f.size > 0) urls[col] = fileUrl((await saveUpload(f, "IMAGE", ctx.user.id)).id);
      else urls[col] = raw[rm] === "on" ? null : ((base?.[col as "logoUrl"] ?? null) as string | null);
    }
    const created = await db.$transaction(async (tx) => {
      const max = await tx.eventTheme.aggregate({ where: { eventId: d.eventId }, _max: { version: true } });
      if (d.activate === "on") await tx.eventTheme.updateMany({ where: { eventId: d.eventId, isActive: true }, data: { isActive: false } });
      return tx.eventTheme.create({
        data: { eventId: d.eventId, version: (max._max.version ?? 0) + 1, isActive: d.activate === "on",
          primaryColor: d.primaryColor, accentColor: d.accentColor, bgColor: d.bgColor, textColor: d.textColor, font: d.font, layout: d.layout,
          logoUrl: urls.logoUrl ?? null, coverUrl: urls.coverUrl ?? null, backgroundUrl: urls.backgroundUrl ?? null },
      });
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "THEME_VERSION_CREATED", entity: "EventTheme", entityId: created.id, data: { version: created.version, active: created.isActive } });
    bust(d.eventId, ctx.event.slug);
    return { ok: true, message: `Tema versiyon ${created.version} olarak kaydedildi${created.isActive ? " ve aktif edildi." : ". Önizleyip aktif edebilirsiniz."}` };
  });
}

export async function activateThemeAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ themeId: z.string() }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    await db.$transaction(async (tx) => {
      const t = await tx.eventTheme.findFirst({ where: { id: d.themeId, eventId: d.eventId } });
      if (!t) throw new AppError("Tema bulunamadı.");
      await tx.eventTheme.updateMany({ where: { eventId: d.eventId, isActive: true }, data: { isActive: false } });
      await tx.eventTheme.update({ where: { id: t.id }, data: { isActive: true } });
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "THEME_ACTIVATED", entity: "EventTheme", entityId: d.themeId });
    bust(d.eventId, ctx.event.slug);
    return { ok: true, message: "Tema aktif edildi." };
  });
}

// ───────────── Ekip / roller ─────────────
const STAFF_ROLES = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY"] as const;
const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";

export async function addRoleAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ email: emailSchema, role: z.enum(STAFF_ROLES) }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    const user = await db.user.findUnique({ where: { email: d.email } });
    if (!user) throw new AppError("Bu e-postayla kayıtlı kullanıcı yok. Aşağıdan personel hesabı oluşturabilirsiniz.");
    if (!user.isActive) throw new AppError("Bu kullanıcı pasif durumda.");
    await db.eventRole.upsert({
      where: { eventId_userId_role: { eventId: d.eventId, userId: user.id, role: d.role } },
      create: { eventId: d.eventId, userId: user.id, role: d.role }, update: { active: true },
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ROLE_GRANTED", entity: "EventRole", entityId: user.id, data: { role: d.role } });
    revalidatePath(`/panel/e/${d.eventId}/roller`);
    return { ok: true, message: `${user.name} kullanıcısına rol verildi.` };
  });
}

export async function removeRoleAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ roleId: z.string() }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    const r = await db.eventRole.findFirst({ where: { id: d.roleId, eventId: d.eventId } });
    if (!r) throw new AppError("Rol kaydı bulunamadı.");
    if (r.role === "PARTICIPANT") throw new AppError("Katılımcı rolü buradan kaldırılamaz.");
    if (r.role === "ORGANIZER") {
      const count = await db.eventRole.count({ where: { eventId: d.eventId, role: "ORGANIZER", active: true } });
      if (count <= 1) throw new AppError(r.userId === ctx.user.id ? "Kendi son organizatör rolünüzü kaldıramazsınız." : "Etkinliğin son organizatörü kaldırılamaz.");
    }
    await db.eventRole.delete({ where: { id: r.id } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ROLE_REMOVED", entity: "EventRole", entityId: r.userId, data: { role: r.role } });
    revalidatePath(`/panel/e/${d.eventId}/roller`);
    return { ok: true, message: "Rol kaldırıldı." };
  });
}

export async function createStaffAction(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = idOnly.extend({ name: nameSchema, email: emailSchema, role: z.enum(STAFF_ROLES) }).parse(formObj(fd));
    const ctx = await organizer(d.eventId);
    if (await db.user.findUnique({ where: { email: d.email } })) throw new AppError("Bu e-posta zaten kayıtlı; yukarıdan e-postayla rol atayın.");
    // Rastgele, kimseye gösterilmeyen şifre; kullanıcı aktivasyon bağlantısıyla kendi şifresini belirler.
    const user = await db.user.create({ data: { name: d.name, email: d.email, passwordHash: await hashPassword(tempPassword(20)), mustChangePassword: true } });
    await db.eventRole.create({ data: { eventId: d.eventId, userId: user.id, role: d.role } });
    const token = await issueToken(user.id, "ACTIVATION", 60 * 48);
    await queueEmail({
      to: user.email, template: "STAFF_ACTIVATION", eventId: d.eventId,
      vars: { name: user.name, event: ctx.event.name, link: `${APP_URL()}/aktivasyon/${token}` },
      fallbackSubject: "{{event}} — personel hesabınız oluşturuldu",
      fallbackBody: "Merhaba {{name}},\n\n{{event}} etkinliği için personel hesabınız oluşturuldu. Şifrenizi belirleyip hesabınızı etkinleştirmek için bağlantıya tıklayın (48 saat geçerli):\n{{link}}",
    });
    kickOutbox();
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "STAFF_CREATED", entity: "User", entityId: user.id, data: { role: d.role } });
    revalidatePath(`/panel/e/${d.eventId}/roller`);
    return { ok: true, message: "Hesap oluşturuldu ve aktivasyon bağlantısı e-posta kuyruğuna eklendi (48 saat geçerli)." };
  });
}
