"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj, urlSchema, dateInput } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { saveUpload, fileUrl } from "@/lib/files";

type R = Promise<ActionResult<unknown>>;

/** "1.234,50" / "1234.50" / "1234" → kuruş (Int). */
function tlToKurus(s: string): number {
  let t = s.trim().replace(/\s|₺|TL/gi, "");
  if (!t) return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if ((t.match(/\./g) ?? []).length > 1) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new AppError("Tutar geçersiz. Örnek: 1250,50");
  const k = Math.round(parseFloat(t) * 100);
  if (k > 1_000_000_000_00) throw new AppError("Tutar çok büyük.");
  return k;
}
const tl = z.string().default("0").transform((s) => tlToKurus(s));
const id = z.string().min(1);
const refresh = (eventId: string) => { revalidatePath(`/panel/e/${eventId}/butce`); };

async function ensureOwned(model: "sponsor" | "budgetItem" | "equipment" | "mealPlan" | "orgTask", recId: string, eventId: string) {
  // IDOR: kayıt bu etkinliğe ait olmalı
  const m = db[model] as unknown as { findFirst: (a: unknown) => Promise<{ id: string } | null> };
  const r = await m.findFirst({ where: { id: recId, eventId }, select: { id: true } });
  if (!r) throw new AppError("Kayıt bulunamadı.", 404);
}

// ───────── Sponsor ─────────
const sponsorSchema = z.object({
  eventId: id,
  name: z.string().trim().min(2, "Sponsor adı en az 2 karakter.").max(100),
  url: z.union([z.literal(""), urlSchema]).optional().transform((v) => v || null),
  category: z.string().trim().min(2).max(40).default("Destekçi"),
  cash: tl,
  inKind: z.string().trim().max(400).optional().transform((v) => v || null),
});

async function syncSponsorIncome(eventId: string, sponsorId: string, name: string, amount: number) {
  const ex = await db.budgetItem.findFirst({ where: { eventId, sponsorId, type: "INCOME" } });
  if (amount <= 0) return;
  if (ex) await db.budgetItem.update({ where: { id: ex.id }, data: { amount, description: `${name} nakdi desteği` } });
  else await db.budgetItem.create({ data: { eventId, sponsorId, type: "INCOME", category: "Sponsor", amount, description: `${name} nakdi desteği` } });
}

export async function saveSponsor(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const o = formObj(fd);
    const d = sponsorSchema.extend({ id: z.string().optional() }).parse(o);
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    let logoUrl: string | undefined;
    const logo = fd.get("logo");
    if (logo instanceof File && logo.size > 0) logoUrl = fileUrl((await saveUpload(logo, "IMAGE", ctx.user.id)).id);
    const asIncome = fd.get("asIncome") === "on";
    let sid = d.id;
    if (sid) {
      await ensureOwned("sponsor", sid, d.eventId);
      await db.sponsor.update({ where: { id: sid }, data: { name: d.name, url: d.url, category: d.category, cashAmount: d.cash, inKind: d.inKind, ...(logoUrl ? { logoUrl } : {}) } });
    } else {
      const s = await db.sponsor.create({ data: { eventId: d.eventId, name: d.name, url: d.url, category: d.category, cashAmount: d.cash, inKind: d.inKind, logoUrl: logoUrl ?? null } });
      sid = s.id;
    }
    if (asIncome) await syncSponsorIncome(d.eventId, sid, d.name, d.cash);
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.id ? "SPONSOR_UPDATE" : "SPONSOR_CREATE", entity: "Sponsor", entityId: sid, data: { cash: d.cash } });
    refresh(d.eventId);
    return { ok: true, message: d.id ? "Sponsor güncellendi." : "Sponsor eklendi." };
  });
}

export async function deleteSponsor(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: id, id }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ensureOwned("sponsor", d.id, d.eventId);
    await db.sponsor.delete({ where: { id: d.id } }); // bağlı gelir kayıtları korunur (sponsorId → null)
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "SPONSOR_DELETE", entity: "Sponsor", entityId: d.id });
    refresh(d.eventId);
    return { ok: true, message: "Sponsor silindi." };
  });
}

// ───────── Gelir / gider ─────────
export async function saveBudgetItem(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: id, type: z.enum(["INCOME", "EXPENSE"]), category: z.string().trim().min(2, "Kategori seçin.").max(60),
      amount: z.string().min(1, "Tutar gerekli."), description: z.string().trim().min(2, "Açıklama gerekli.").max(200), date: z.string().optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const amount = tlToKurus(d.amount);
    if (amount <= 0) throw new AppError("Tutar sıfırdan büyük olmalı.");
    const date = d.date ? dateInput.parse(d.date) : new Date();
    const it = await db.budgetItem.create({ data: { eventId: d.eventId, type: d.type, category: d.category, amount, description: d.description, date } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "BUDGET_ITEM_CREATE", entity: "BudgetItem", entityId: it.id, data: { type: d.type, amount } });
    refresh(d.eventId);
    return { ok: true, message: "Kayıt eklendi." };
  });
}

export async function deleteBudgetItem(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: id, id }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ensureOwned("budgetItem", d.id, d.eventId);
    await db.budgetItem.delete({ where: { id: d.id } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "BUDGET_ITEM_DELETE", entity: "BudgetItem", entityId: d.id });
    refresh(d.eventId);
    return { ok: true, message: "Kayıt silindi." };
  });
}

// ───────── Envanter ─────────
export async function saveEquipment(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: id, id: z.string().optional(), name: z.string().trim().min(2, "Ekipman adı gerekli.").max(100),
      serialNo: z.string().trim().max(60).optional().transform((v) => v || null), location: z.string().trim().max(100).optional().transform((v) => v || null),
      teamId: z.string().optional().transform((v) => v || null), notes: z.string().trim().max(300).optional().transform((v) => v || null),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    if (d.teamId) {
      const t = await db.team.findFirst({ where: { id: d.teamId, eventId: d.eventId }, select: { id: true } });
      if (!t) throw new AppError("Takım bulunamadı.");
    }
    const data = { name: d.name, serialNo: d.serialNo, location: d.location, teamId: d.teamId, notes: d.notes };
    if (d.id) { await ensureOwned("equipment", d.id, d.eventId); await db.equipment.update({ where: { id: d.id }, data }); }
    else await db.equipment.create({ data: { eventId: d.eventId, ...data } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.id ? "EQUIPMENT_UPDATE" : "EQUIPMENT_CREATE", entity: "Equipment", entityId: d.id ?? null });
    refresh(d.eventId);
    return { ok: true, message: "Ekipman kaydedildi." };
  });
}

export async function deleteEquipment(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: id, id }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ensureOwned("equipment", d.id, d.eventId);
    await db.equipment.delete({ where: { id: d.id } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "EQUIPMENT_DELETE", entity: "Equipment", entityId: d.id });
    refresh(d.eventId);
    return { ok: true, message: "Ekipman silindi." };
  });
}

// ───────── İkram planı ─────────
export async function saveMeal(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: id, date: z.string().min(1, "Tarih gerekli."), meal: z.string().trim().min(2, "Öğün gerekli.").max(60),
      headcount: z.coerce.number().int("Kişi sayısı tam sayı olmalı.").min(1).max(10000), cost: tl, notes: z.string().trim().max(200).optional().transform((v) => v || null),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const date = dateInput.parse(d.date);
    await db.mealPlan.create({ data: { eventId: d.eventId, date, meal: d.meal, headcount: d.headcount, cost: d.cost, notes: d.notes } });
    refresh(d.eventId);
    return { ok: true, message: "İkram planı eklendi." };
  });
}

export async function deleteMeal(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: id, id }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await ensureOwned("mealPlan", d.id, d.eventId);
    await db.mealPlan.delete({ where: { id: d.id } });
    refresh(d.eventId);
    return { ok: true, message: "Kayıt silindi." };
  });
}

// ───────── Organizatör görevleri ─────────
async function assertOrganizer(eventId: string, userId: string | null) {
  if (!userId) return;
  const r = await db.eventRole.findFirst({ where: { eventId, userId, role: "ORGANIZER", active: true }, select: { id: true } });
  if (!r) throw new AppError("Atanan kişi bu etkinliğin organizatörü değil.");
}

export async function saveOrgTask(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: id, title: z.string().trim().min(3, "Görev başlığı en az 3 karakter.").max(160),
      assigneeId: z.string().optional().transform((v) => v || null), dueAt: z.string().optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await assertOrganizer(d.eventId, d.assigneeId);
    await db.orgTask.create({ data: { eventId: d.eventId, title: d.title, assigneeId: d.assigneeId, dueAt: d.dueAt ? dateInput.parse(d.dueAt) : null } });
    refresh(d.eventId);
    return { ok: true, message: "Görev eklendi." };
  });
}

export async function setOrgTaskStatus(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: id, id, status: z.enum(["TODO", "DOING", "DONE"]) }).parse(formObj(fd));
    await eventAction(d.eventId, ["ORGANIZER"]);
    const r = await db.orgTask.updateMany({ where: { id: d.id, eventId: d.eventId }, data: { status: d.status } });
    if (r.count !== 1) throw new AppError("Görev bulunamadı.");
    refresh(d.eventId);
    return { ok: true };
  });
}

export async function deleteOrgTask(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: id, id }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const r = await db.orgTask.deleteMany({ where: { id: d.id, eventId: d.eventId } });
    if (r.count !== 1) throw new AppError("Görev bulunamadı.");
    refresh(d.eventId);
    return { ok: true, message: "Görev silindi." };
  });
}
