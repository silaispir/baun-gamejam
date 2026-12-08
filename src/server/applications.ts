"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { safeAction, AppError, NotFoundError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj, phoneSchema, optionalUrl, githubUrl, urlSchema, isUniversityEmail } from "@/lib/validators";
import { saveUpload } from "@/lib/files";
import { queueEmail, kickOutbox } from "@/lib/mail";
import { rateLimit } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { slugify, fmtDateTime } from "@/lib/format";
import { getGithubSummary } from "@/server/github";
import { FIXED_OPTIONAL_FIELDS, FIXED_KEYS, RESERVED_KEYS, parseOptions, type TranscriptPreview } from "@/components/applications/shared";
import { assertTranscriptEligible, nameKey, transcriptPreview, TranscriptError, type Transcript } from "@/server/transcript";
import { readTranscriptPdf } from "@/server/transcript-pdf";

type R = Promise<ActionResult<unknown>>;
type Prev = ActionResult<unknown> | null;
const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";

// ───────────────────────── Başvuru formu ─────────────────────────

type AuthUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
function assertEligible(u: AuthUser | null): asserts u is AuthUser {
  if (!u) throw new AppError("Başvuru için giriş yapmalısınız.", 401);
  if (u.mustChangePassword) throw new AppError("Önce şifrenizi değiştirmelisiniz.");
  if (!isUniversityEmail(u.email)) throw new AppError("Yalnızca üniversite e-postası olan hesaplar başvurabilir.");
  if (!u.emailVerifiedAt) throw new AppError("Başvuru için e-posta adresinizi doğrulamalısınız.");
}

function assertWindowOpen(e: { status: string; applicationStart: Date; applicationEnd: Date }) {
  const now = new Date();
  if (e.status !== "PUBLISHED") throw new AppError("Bu etkinlik başvuruya açık değil.");
  if (now < e.applicationStart) throw new AppError("Başvurular henüz başlamadı.");
  if (now > e.applicationEnd) throw new AppError("Başvuru süresi sona erdi.");
}

async function parseForm(eventId: string, raw: Record<string, string>) {
  const d = z.object({
    phone: phoneSchema, category: z.enum(["PROGRAMMER", "DESIGNER"], { message: "Kategori seçin." }),
    github: githubUrl, portfolio: optionalUrl,
    experience: z.string().trim().max(3000).optional(), tools: z.string().trim().max(600).optional(), motivation: z.string().trim().max(3000).optional(),
  }).parse(raw);
  const fields = await db.formField.findMany({ where: { eventId, enabled: true }, orderBy: { order: "asc" } });
  const fixedVals: Record<string, string | null | undefined> = { github: d.github, portfolio: d.portfolio, experience: d.experience, tools: d.tools, motivation: d.motivation };
  for (const f of fields) {
    if (FIXED_KEYS.includes(f.key) && f.required && !fixedVals[f.key]) {
      throw new AppError(`"${FIXED_OPTIONAL_FIELDS.find((x) => x.key === f.key)?.label ?? f.label}" alanı zorunludur.`);
    }
  }
  const extra: Record<string, string> = {};
  for (const f of fields) {
    if (FIXED_KEYS.includes(f.key)) continue;
    const v = (raw[`x_${f.key}`] ?? "").trim();
    if (!v) {
      if (f.required) throw new AppError(`"${f.label}" alanı zorunludur.`);
      continue;
    }
    if (f.type === "select") {
      if (!parseOptions(f.options).includes(v)) throw new AppError(`"${f.label}" için geçersiz seçim.`);
    } else if (f.type === "url") {
      if (!urlSchema.safeParse(v).success) throw new AppError(`"${f.label}" geçerli bir http(s) bağlantısı olmalı.`);
    } else if (v.length > (f.type === "textarea" ? 3000 : 300)) {
      throw new AppError(`"${f.label}" çok uzun.`);
    }
    extra[f.key] = v;
  }
  return { d, extra };
}

// ───────────────────────── Transkript (BAÜN e-Devlet not döküm belgesi) ─────────────────────────

/**
 * Transkripti okur ve başvuru sahibine ait olduğunu doğrular.
 * Ad, öğrenci no, fakülte/bölüm, sınıf ve GNO formdan sorulmaz; buradan alınır.
 */
async function readOwnTranscript(file: File, user: AuthUser): Promise<Transcript> {
  if (file.size > 10 * 1024 * 1024) throw new AppError("Transkript en fazla 10 MB olabilir.");
  let tr: Transcript;
  try {
    tr = await readTranscriptPdf(new Uint8Array(await file.arrayBuffer()));
    assertTranscriptEligible(tr);
  } catch (e) {
    if (e instanceof TranscriptError) throw new AppError(e.message);
    throw e;
  }
  // Başkasının transkriptiyle başvuru engeli: hesaptaki öğrenci no ve öğrenci e-postası (numara@ogr...) ile eşleşmeli
  if (user.studentNo && user.studentNo !== tr.studentNo) throw new AppError("Transkriptteki öğrenci numarası hesabınızdaki numarayla eşleşmiyor.");
  const local = user.email.split("@")[0];
  if (/^\d{9,12}$/.test(local) && local !== tr.studentNo) throw new AppError("Transkriptteki öğrenci numarası üniversite e-posta adresinizle eşleşmiyor.");
  return tr;
}

/** Transkriptteki fakülte/programı sistemdeki listeyle eşler; yoksa ekler (Türkçe harf/büyük-küçük duyarsız). */
async function resolveFacultyDept(tr: Transcript) {
  const fKey = nameKey(tr.faculty), dKey = nameKey(tr.program);
  const faculties = await db.faculty.findMany({ include: { departments: true } });
  let fac = faculties.find((f) => nameKey(f.name) === fKey);
  if (!fac) fac = { ...(await db.faculty.create({ data: { name: tr.faculty } })), departments: [] };
  let dept = fac.departments.find((d) => nameKey(d.name) === dKey);
  if (!dept) dept = await db.department.create({ data: { name: tr.program, facultyId: fac.id } });
  return { facultyId: fac.id, departmentId: dept.id };
}

function storeTranscript(tr: Transcript) {
  return JSON.stringify({ ...tr, parsedAt: new Date().toISOString() });
}

/** Dosya seçilince önizleme: transkriptten okunan bilgileri gösterir (kaydetmez). */
export async function previewTranscript(_: Prev, fd: FormData): Promise<ActionResult<TranscriptPreview>> {
  return safeAction(async () => {
    const user = await getCurrentUser();
    assertEligible(user);
    await rateLimit(`tx-preview:${user.id}`, 30, 3600);
    const file = getTranscript(fd);
    if (!file) throw new AppError("Transkript seçin.");
    const tr = await readOwnTranscript(file, user);
    return { ok: true, data: transcriptPreview(tr) };
  });
}

function getTranscript(fd: FormData): File | null {
  const f = fd.get("transcript");
  return f instanceof File && f.size > 0 ? f : null;
}

export async function submitApplication(_: Prev, fd: FormData): R {
  const r = await safeAction(async () => {
    const user = await getCurrentUser();
    assertEligible(user);
    const raw = formObj(fd);
    const event = await db.event.findUnique({ where: { id: z.string().min(1).parse(raw.eventId) } });
    if (!event) throw new NotFoundError("Etkinlik bulunamadı.");
    assertWindowOpen(event);
    await rateLimit(`apply:${user.id}`, 10, 3600);
    const { d, extra } = await parseForm(event.id, raw);
    const file = getTranscript(fd);
    if (!file) throw new AppError("Transkript (PDF) yüklemek zorunludur.");
    const tr = await readOwnTranscript(file, user);
    const studentNo = tr.studentNo;

    const dup = await db.application.findFirst({ where: { eventId: event.id, OR: [{ userId: user.id }, { studentNo }] }, select: { userId: true } });
    if (dup) throw new AppError(dup.userId === user.id ? "Bu etkinliğe zaten başvurdunuz. Başvurularım sayfasından düzenleyebilirsiniz." : "Bu öğrenci numarasıyla bu etkinliğe zaten başvuru yapılmış.");

    const prev = await db.application.findFirst({ where: { status: "REJECTED", eventId: { not: event.id }, OR: [{ studentNo }, { userId: user.id }] }, select: { id: true } });
    const fd2 = await resolveFacultyDept(tr);
    const saved = await saveUpload(file, "TRANSCRIPT", user.id);
    const app = await db.application.create({
      data: {
        eventId: event.id, userId: user.id, fullName: tr.fullName, studentNo, phone: d.phone, email: user.email,
        ...fd2, classYear: tr.classYear, gpa: tr.gpa, transcriptData: storeTranscript(tr), category: d.category, transcriptId: saved.id,
        github: d.github, portfolio: d.portfolio, experience: d.experience || null, tools: d.tools || null, motivation: d.motivation || null,
        extra: JSON.stringify(extra), previouslyRejected: !!prev,
      },
    });
    await queueEmail({
      to: user.email, template: "APPLICATION_RECEIVED", eventId: event.id,
      vars: { name: tr.fullName, event: event.name, link: `${APP_URL()}/panel/basvurularim`, deadline: fmtDateTime(event.applicationEnd) },
      fallbackSubject: "{{event}} — Başvurunuz alındı",
      fallbackBody: "Merhaba {{name}},\n\n{{event}} etkinliği için başvurunuz alındı. Başvuru süresi ({{deadline}}) bitene kadar başvurunuzu düzenleyebilirsiniz. Sonuçları panelinizden takip edebilirsiniz:\n{{link}}",
    });
    kickOutbox();
    await db.user.updateMany({ where: { id: user.id, studentNo: null }, data: { studentNo } }).catch(() => {});
    await audit({ actorId: user.id, eventId: event.id, action: "APPLICATION_SUBMITTED", entity: "Application", entityId: app.id, data: { category: d.category } });
    revalidatePath("/panel/basvurularim");
    revalidatePath(`/panel/e/${event.id}/basvurular`);
  });
  if (r.ok) redirect("/panel/basvurularim?yeni=1");
  return r;
}

export async function updateApplication(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const user = await getCurrentUser();
    assertEligible(user);
    const raw = formObj(fd);
    const appId = z.string().min(1).parse(raw.appId);
    const app = await db.application.findUnique({ where: { id: appId }, include: { event: true } });
    if (!app || app.userId !== user.id) throw new NotFoundError("Başvuru bulunamadı."); // IDOR
    assertWindowOpen(app.event);
    if (app.status !== "SUBMITTED") throw new AppError("Değerlendirmesi başlamış başvuru düzenlenemez.");
    await rateLimit(`apply-edit:${user.id}`, 20, 3600);
    const { d, extra } = await parseForm(app.eventId, raw);
    const file = getTranscript(fd);
    const tr = file ? await readOwnTranscript(file, user) : null;
    const studentNo = tr?.studentNo ?? app.studentNo;
    const noChanged = studentNo !== app.studentNo;
    if (noChanged) {
      const dup = await db.application.findFirst({ where: { eventId: app.eventId, studentNo, NOT: { id: app.id } }, select: { id: true } });
      if (dup) throw new AppError("Bu öğrenci numarasıyla bu etkinliğe zaten başvuru yapılmış.");
    }
    const saved = file ? await saveUpload(file, "TRANSCRIPT", user.id) : null;
    const prev = noChanged ? await db.application.findFirst({ where: { status: "REJECTED", eventId: { not: app.eventId }, OR: [{ studentNo }, { userId: user.id }] }, select: { id: true } }) : null;
    const fromTr = tr ? { fullName: tr.fullName, studentNo, ...(await resolveFacultyDept(tr)), classYear: tr.classYear, gpa: tr.gpa, transcriptData: storeTranscript(tr) } : {};
    await db.application.update({
      where: { id: app.id },
      data: {
        ...fromTr, phone: d.phone, category: d.category,
        github: d.github, portfolio: d.portfolio, experience: d.experience || null, tools: d.tools || null, motivation: d.motivation || null, extra: JSON.stringify(extra),
        ...(saved ? { transcriptId: saved.id } : {}),
        ...(saved || noChanged ? { studentVerified: false } : {}),
        ...(noChanged ? { previouslyRejected: !!prev } : {}),
        githubSummary: d.github === app.github ? undefined : null,
      },
    });
    await audit({ actorId: user.id, eventId: app.eventId, action: "APPLICATION_UPDATED", entity: "Application", entityId: app.id, data: { transcriptReplaced: !!saved } });
    revalidatePath("/panel/basvurularim");
    revalidatePath(`/panel/e/${app.eventId}/basvurular`);
    return { ok: true, message: "Başvurunuz güncellendi." };
  });
}

// ───────────────────────── Aday: katılım onayı / ret ─────────────────────────

export async function confirmParticipation(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Oturum gerekli.", 401);
    const { appId } = z.object({ appId: z.string().min(1) }).parse(formObj(fd));
    const now = new Date();
    const eventId = await db.$transaction(async (tx) => {
      const upd = await tx.invitation.updateMany({
        where: { applicationId: appId, status: "PENDING", deadline: { gt: now }, application: { userId: user.id, status: "ACCEPTED" } },
        data: { status: "CONFIRMED", respondedAt: now },
      });
      if (upd.count !== 1) throw new AppError("Davet bulunamadı, süresi dolmuş veya daha önce yanıtlanmış.");
      const app = await tx.application.findUniqueOrThrow({ where: { id: appId }, select: { eventId: true, fullName: true, event: { select: { name: true } } } });
      await tx.eventRole.upsert({
        where: { eventId_userId_role: { eventId: app.eventId, userId: user.id, role: "PARTICIPANT" } },
        create: { eventId: app.eventId, userId: user.id, role: "PARTICIPANT", active: true },
        update: { active: true },
      });
      await tx.notification.create({ data: { userId: user.id, title: "Katılımınız onaylandı", body: `${app.event.name} etkinliğine katılımcı olarak kaydedildiniz.`, link: `/panel/e/${app.eventId}` } });
      const orgs = await tx.eventRole.findMany({ where: { eventId: app.eventId, role: "ORGANIZER", active: true }, select: { userId: true } });
      if (orgs.length) await tx.notification.createMany({ data: orgs.map((o) => ({ userId: o.userId, title: "Katılım onaylandı", body: `${app.fullName} katılımını onayladı.`, link: `/panel/e/${app.eventId}/secim` })) });
      return app.eventId;
    });
    await audit({ actorId: user.id, eventId, action: "INVITATION_CONFIRMED", entity: "Application", entityId: appId });
    revalidatePath("/panel/basvurularim"); revalidatePath("/panel");
    return { ok: true, message: "Katılımınız onaylandı. Etkinlik çalışma alanınız açıldı." };
  });
}

export async function declineInvitation(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Oturum gerekli.", 401);
    const { appId } = z.object({ appId: z.string().min(1) }).parse(formObj(fd));
    const eventId = await db.$transaction(async (tx) => {
      const upd = await tx.invitation.updateMany({
        where: { applicationId: appId, status: "PENDING", application: { userId: user.id, status: "ACCEPTED" } },
        data: { status: "DECLINED", respondedAt: new Date() },
      });
      if (upd.count !== 1) throw new AppError("Yanıtlanabilir bir davet bulunamadı.");
      await tx.application.updateMany({ where: { id: appId, userId: user.id, status: "ACCEPTED" }, data: { status: "WITHDRAWN" } });
      const app = await tx.application.findUniqueOrThrow({ where: { id: appId }, select: { eventId: true, fullName: true } });
      const orgs = await tx.eventRole.findMany({ where: { eventId: app.eventId, role: "ORGANIZER", active: true }, select: { userId: true } });
      if (orgs.length) await tx.notification.createMany({ data: orgs.map((o) => ({ userId: o.userId, title: "Katılım reddedildi", body: `${app.fullName} daveti reddetti; kontenjan boşaldı.`, link: `/panel/e/${app.eventId}/secim` })) });
      return app.eventId;
    });
    await audit({ actorId: user.id, eventId, action: "INVITATION_DECLINED", entity: "Application", entityId: appId });
    revalidatePath("/panel/basvurularim"); revalidatePath("/panel");
    return { ok: true, message: "Katılım davetini reddettiniz." };
  });
}

// ───────────────────────── Organizatör: başvuru detayı ─────────────────────────

const ids = z.object({ eventId: z.string().min(1), appId: z.string().min(1) });
async function ownApp(eventId: string, appId: string) {
  const app = await db.application.findUnique({ where: { id: appId } });
  if (!app || app.eventId !== eventId) throw new NotFoundError("Başvuru bulunamadı."); // IDOR
  return app;
}

export async function setStudentVerified(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({ value: z.enum(["1", "0"]) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ownApp(d.eventId, d.appId);
    await db.application.update({ where: { id: d.appId }, data: { studentVerified: d.value === "1" } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "STUDENT_VERIFIED", entity: "Application", entityId: d.appId, data: { value: d.value === "1" } });
    revalidatePath(`/panel/e/${d.eventId}/basvurular`, "layout");
    return { ok: true, message: d.value === "1" ? "Öğrenci durumu doğrulandı olarak işaretlendi." : "Doğrulama işareti kaldırıldı." };
  });
}

export async function saveMyScores(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const raw = formObj(fd);
    const d = ids.parse(raw);
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ownApp(d.eventId, d.appId);
    // Otomatik kriterler (GitHub/GNO) elle puanlanamaz
    const criteria = await db.criterion.findMany({ where: { eventId: d.eventId, scope: "SELECTION", source: "MANUAL" } });
    const ops: { criterionId: string; score: number }[] = [];
    for (const c of criteria) {
      const v = (raw[`c_${c.id}`] ?? "").trim();
      if (v === "") continue;
      const n = Number(v.replace(",", "."));
      if (!Number.isInteger(n) || n < c.minScore || n > c.maxScore) throw new AppError(`"${c.name}" puanı ${c.minScore} ile ${c.maxScore} arasında tam sayı olmalı.`);
      ops.push({ criterionId: c.id, score: n });
    }
    if (ops.length === 0) throw new AppError("En az bir kriter için puan girin.");
    await db.$transaction(ops.map((o) => db.applicationScore.upsert({
      where: { applicationId_organizerId_criterionId: { applicationId: d.appId, organizerId: ctx.user.id, criterionId: o.criterionId } },
      create: { applicationId: d.appId, organizerId: ctx.user.id, criterionId: o.criterionId, score: o.score },
      update: { score: o.score },
    })));
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "APPLICATION_SCORED", entity: "Application", entityId: d.appId, data: { criteria: ops.length } });
    revalidatePath(`/panel/e/${d.eventId}/basvurular`, "layout");
    revalidatePath(`/panel/e/${d.eventId}/secim`);
    return { ok: true, message: "Puanlarınız kaydedildi." };
  });
}

export async function addApplicationNote(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({ body: z.string().trim().min(2, "Not çok kısa.").max(2000) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ownApp(d.eventId, d.appId);
    const n = await db.applicationNote.create({ data: { applicationId: d.appId, authorId: ctx.user.id, body: d.body } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "APPLICATION_NOTE", entity: "ApplicationNote", entityId: n.id });
    revalidatePath(`/panel/e/${d.eventId}/basvurular/${d.appId}`);
    return { ok: true, message: "Not eklendi." };
  });
}

export async function refreshGithub(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    const app = await ownApp(d.eventId, d.appId);
    await rateLimit(`gh-refresh:${ctx.user.id}`, 30, 3600);
    const r = await getGithubSummary(app, true);
    revalidatePath(`/panel/e/${d.eventId}/basvurular/${d.appId}`);
    if (r.unavailable) return { ok: false, error: "GitHub'a şu an ulaşılamıyor. Daha sonra tekrar deneyin." };
    return { ok: true, message: "GitHub özeti güncellendi." };
  });
}

// ───────────────────────── Organizatör: form alanları ─────────────────────────

const revalForm = (eventId: string) => revalidatePath(`/panel/e/${eventId}/basvurular`);

export async function createFormField(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const raw = formObj(fd);
    const d = z.object({
      eventId: z.string().min(1), label: z.string().trim().min(2, "Etiket en az 2 karakter.").max(80),
      type: z.enum(["text", "textarea", "url", "select"]), options: z.string().max(2000).optional(),
    }).parse(raw);
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    let options: string[] | null = null;
    if (d.type === "select") {
      options = [...new Set((d.options ?? "").split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean))];
      if (options.length < 2 || options.some((o) => o.length > 80)) throw new AppError("Seçim listesi için en az 2 seçenek girin (her biri en fazla 80 karakter).");
    }
    const existing = await db.formField.findMany({ where: { eventId: d.eventId }, select: { key: true, order: true } });
    let base = slugify(d.label).replace(/-/g, "_");
    if (!/^[a-z]/.test(base)) base = `alan_${base}`;
    base = base.slice(0, 30) || "alan";
    let key = base, i = 2;
    while (RESERVED_KEYS.includes(key) || existing.some((f) => f.key === key)) key = `${base}_${i++}`;
    const f = await db.formField.create({
      data: { eventId: d.eventId, key, label: d.label, type: d.type, options: options ? JSON.stringify(options) : null, required: raw.required === "on", enabled: true, order: Math.max(0, ...existing.map((x) => x.order)) + 1 },
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "FORMFIELD_CREATED", entity: "FormField", entityId: f.id });
    revalForm(d.eventId);
    return { ok: true, message: "Alan eklendi." };
  });
}

async function ownField(eventId: string, fieldId: string) {
  const f = await db.formField.findUnique({ where: { id: fieldId } });
  if (!f || f.eventId !== eventId) throw new NotFoundError("Alan bulunamadı.");
  return f;
}

export async function setFormFieldFlag(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), fieldId: z.string().min(1), flag: z.enum(["enabled", "required"]), value: z.enum(["1", "0"]) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ownField(d.eventId, d.fieldId);
    await db.formField.update({ where: { id: d.fieldId }, data: { [d.flag]: d.value === "1" } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "FORMFIELD_UPDATED", entity: "FormField", entityId: d.fieldId, data: { [d.flag]: d.value === "1" } });
    revalForm(d.eventId);
    return { ok: true };
  });
}

export async function setFixedFieldRequired(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), key: z.string().refine((k) => FIXED_KEYS.includes(k), "Geçersiz alan."), value: z.enum(["1", "0"]) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const meta = FIXED_OPTIONAL_FIELDS.find((f) => f.key === d.key)!;
    await db.formField.upsert({
      where: { eventId_key: { eventId: d.eventId, key: d.key } },
      create: { eventId: d.eventId, key: d.key, label: meta.label, type: "text", required: d.value === "1", enabled: true, order: 0 },
      update: { required: d.value === "1", enabled: true },
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "FORMFIELD_UPDATED", entity: "FormField", data: { key: d.key, required: d.value === "1" } });
    revalForm(d.eventId);
    return { ok: true };
  });
}

export async function deleteFormField(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), fieldId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const f = await ownField(d.eventId, d.fieldId);
    if (FIXED_KEYS.includes(f.key)) throw new AppError("Sabit alanlar silinemez.");
    await db.formField.delete({ where: { id: d.fieldId } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "FORMFIELD_DELETED", entity: "FormField", entityId: d.fieldId });
    revalForm(d.eventId);
    return { ok: true };
  });
}

export async function moveFormField(_: Prev, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), fieldId: z.string().min(1), dir: z.enum(["up", "down"]) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ownField(d.eventId, d.fieldId);
    const all = (await db.formField.findMany({ where: { eventId: d.eventId }, orderBy: [{ order: "asc" }, { label: "asc" }] })).filter((f) => !FIXED_KEYS.includes(f.key));
    const i = all.findIndex((f) => f.id === d.fieldId);
    const j = d.dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= all.length) return { ok: true };
    [all[i], all[j]] = [all[j]!, all[i]!];
    await db.$transaction(all.map((f, idx) => db.formField.update({ where: { id: f.id }, data: { order: idx + 1 } })));
    revalForm(d.eventId);
    return { ok: true };
  });
}
