"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { certCode } from "@/lib/crypto";
import { CERT_TYPE_LABEL } from "@/lib/constants";
import { parseCfg, certificateConfigSchema } from "@/lib/settings";
import { attendanceRates } from "./rates";
import { notifyUsers } from "./notify-core";

type Cand = { userId: string; type: string; title: string };
const key = (c: Cand) => `${c.userId}|${c.type}|${c.title}`;

/** Etkinlik verisine göre verilmesi gereken tüm belge adayları (kayıt oluşturmaz). */
async function computeCandidates(eventId: string): Promise<Cand[]> {
  const event = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const cfg = parseCfg(certificateConfigSchema, event.certificateConfig);
  const out: Cand[] = [];

  // Katılımcı: devam eşiği + (gerekirse) takımının en az bir oyun teslimi
  const parts = await db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, select: { userId: true } });
  const partIds = [...new Set(parts.map((p) => p.userId))];
  const { rates } = await attendanceRates(eventId, partIds);
  let submitted = new Set<string>();
  if (cfg.requireSubmission) {
    const members = await db.teamMember.findMany({
      where: { userId: { in: partIds }, leftAt: null, team: { eventId, game: { submissions: { some: {} } } } },
      select: { userId: true },
    });
    submitted = new Set(members.map((m) => m.userId));
  }
  for (const u of partIds) {
    if ((rates.get(u) ?? 0) + 1e-9 < cfg.participantMinAttendance) continue;
    if (cfg.requireSubmission && !submitted.has(u)) continue;
    out.push({ userId: u, type: "PARTICIPANT", title: CERT_TYPE_LABEL.PARTICIPANT });
  }

  // Eğitmen / yardımcı: onaylı gerçekleşen süresi olan oturumda görevli
  const staff = await db.trainingStaff.findMany({ where: { session: { eventId, actualApprovedAt: { not: null } } }, select: { userId: true, role: true } });
  for (const s of staff) {
    const type = s.role === "ASSISTANT" ? "ASSISTANT" : "INSTRUCTOR";
    out.push({ userId: s.userId, type, title: CERT_TYPE_LABEL[type] });
  }

  // Jüri: en az bir gönderilmiş değerlendirme
  const reviews = await db.juryReview.findMany({ where: { status: "SUBMITTED", game: { eventId } }, select: { juryId: true } });
  for (const j of new Set(reviews.map((r) => r.juryId))) out.push({ userId: j, type: "JURY", title: CERT_TYPE_LABEL.JURY });

  // Ödül: ödüllü oyunun takımının aktif üyeleri
  const awards = await db.award.findMany({ where: { eventId, gameId: { not: null } }, include: { game: { include: { team: { include: { members: { where: { leftAt: null }, select: { userId: true } } } } } } } });
  for (const a of awards) for (const m of a.game?.team.members ?? []) out.push({ userId: m.userId, type: "AWARD", title: a.name.slice(0, 120) });

  const seen = new Set<string>();
  return out.filter((c) => (seen.has(key(c)) ? false : (seen.add(key(c)), true)));
}

/** Önizleme: türlere göre aday / mevcut / yeni sayıları. */
export async function certificatePreview(eventId: string) {
  await eventAction(eventId, ["ORGANIZER"]);
  const cands = await computeCandidates(eventId);
  const existing = await db.certificate.findMany({ where: { eventId }, select: { userId: true, type: true, title: true } });
  const ex = new Set(existing.map(key));
  const byType: Record<string, { eligible: number; fresh: number }> = {};
  for (const t of Object.keys(CERT_TYPE_LABEL)) byType[t] = { eligible: 0, fresh: 0 };
  for (const c of cands) { byType[c.type].eligible++; if (!ex.has(key(c))) byType[c.type].fresh++; }
  return byType;
}

export async function generateCertificates(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const cands = await computeCandidates(d.eventId);
    const existing = await db.certificate.findMany({ where: { eventId: d.eventId }, select: { userId: true, type: true, title: true } });
    const ex = new Set(existing.map(key));
    const created: Cand[] = [];
    for (const c of cands) {
      if (ex.has(key(c))) continue; // tekrar çalıştırma mükerrer üretmez (iptal edilmiş belgeler de yeniden açılmaz)
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          await db.certificate.create({ data: { eventId: d.eventId, userId: c.userId, type: c.type, title: c.title, code: certCode(ctx.event.year) } });
          created.push(c);
          break;
        } catch (e) {
          if (!(e && typeof e === "object" && "code" in e && (e as { code: string }).code === "P2002")) throw e;
          const already = await db.certificate.findFirst({ where: { eventId: d.eventId, userId: c.userId, type: c.type, title: c.title }, select: { id: true } });
          if (already) break; // eş zamanlı çalıştırma aynı belgeyi üretmiş
          // aksi halde kod çakışması: yeni kodla yeniden dene
        }
      }
    }
    if (created.length) {
      const byUser = [...new Set(created.map((c) => c.userId))];
      await notifyUsers(byUser, { eventId: d.eventId, eventName: ctx.event.name, title: "Belgeniz hazır", body: `${ctx.event.name} için belgeniz oluşturuldu. "Belgelerim" sayfasından PDF olarak indirebilirsiniz.`, link: `/panel/e/${d.eventId}/sertifikalarim` });
    }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "CERTIFICATES_GENERATE", entity: "Certificate", data: { created: created.length, candidates: cands.length } });
    revalidatePath(`/panel/e/${d.eventId}/sertifikalar`);
    return { ok: true, message: created.length ? `${created.length} yeni belge tanımlandı.` : "Yeni belge yok; tüm uygun belgeler zaten tanımlı." };
  });
}

export async function revokeCertificate(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), id: z.string().min(1), reason: z.string().trim().min(5, "İptal gerekçesi en az 5 karakter olmalı.").max(300) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const r = await db.certificate.updateMany({ where: { id: d.id, eventId: d.eventId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: d.reason } });
    if (r.count !== 1) throw new AppError("Belge bulunamadı veya zaten iptal edilmiş.");
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "CERTIFICATE_REVOKE", entity: "Certificate", entityId: d.id, data: { reason: d.reason } });
    revalidatePath(`/panel/e/${d.eventId}/sertifikalar`);
    return { ok: true, message: "Belge iptal edildi." };
  });
}
