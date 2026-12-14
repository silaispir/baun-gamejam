import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { limitOr429 } from "@/lib/ratelimit";
import { hasEventRole } from "@/lib/authz";
import { toCsv, csvResponse } from "@/lib/csv";
import { audit } from "@/lib/audit";
import { APP_STATUS_LABEL, CATEGORY_LABEL, INVITE_STATUS_LABEL } from "@/lib/constants";
import { parseExtra } from "@/components/applications/shared";

/** Başvuru listesi CSV dışa aktarımı (yalnızca organizatör/yönetici). Transkript dosyası içermez. */
export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const u = await getCurrentUser();
  if (!u) return new Response("Yetkisiz", { status: 401 });
  const limited = await limitOr429(`export-apps:${u.id}`, 60, 600);
  if (limited) return limited;
  if (!hasEventRole(u, eventId, ["ORGANIZER"])) return new Response("Bu işlem için yetkiniz yok.", { status: 403 });
  const event = await db.event.findUnique({ where: { id: eventId }, select: { slug: true, year: true } });
  if (!event) return new Response("Bulunamadı", { status: 404 });

  const [apps, fields] = await Promise.all([
    db.application.findMany({ where: { eventId }, orderBy: { createdAt: "asc" }, include: { faculty: { select: { name: true } }, department: { select: { name: true } }, invitation: { select: { status: true } } } }),
    db.formField.findMany({ where: { eventId, enabled: true }, orderBy: { order: "asc" } }),
  ]);
  const custom = fields.filter((f) => !["github", "portfolio", "experience", "tools", "motivation"].includes(f.key));
  const rows = apps.map((a) => {
    const extra = parseExtra(a.extra);
    const row: Record<string, unknown> = {
      fullName: a.fullName, studentNo: a.studentNo, email: a.email, phone: a.phone, faculty: a.faculty.name, department: a.department.name,
      classYear: a.classYear, gpa: a.gpa, category: CATEGORY_LABEL[a.category] ?? a.category, status: APP_STATUS_LABEL[a.status] ?? a.status,
      invitation: a.invitation ? INVITE_STATUS_LABEL[a.invitation.status] ?? a.invitation.status : "",
      verified: a.studentVerified ? "Evet" : "Hayır", prevRejected: a.previouslyRejected ? "Evet" : "Hayır",
      score: a.computedScore == null ? "" : a.computedScore.toFixed(2), github: a.github ?? "", portfolio: a.portfolio ?? "",
      tools: a.tools ?? "", createdAt: a.createdAt,
    };
    for (const f of custom) row[`x_${f.key}`] = extra[f.key] ?? "";
    return row;
  });
  const columns = [
    { key: "fullName", label: "Ad Soyad" }, { key: "studentNo", label: "Öğrenci No" }, { key: "email", label: "E-posta" }, { key: "phone", label: "Telefon" },
    { key: "faculty", label: "Fakülte" }, { key: "department", label: "Bölüm" }, { key: "classYear", label: "Sınıf" }, { key: "gpa", label: "GNO" },
    { key: "category", label: "Kategori" }, { key: "status", label: "Durum" }, { key: "invitation", label: "Davet durumu" },
    { key: "verified", label: "Öğrenci doğrulandı" }, { key: "prevRejected", label: "Önceki ret" }, { key: "score", label: "Puan" },
    { key: "github", label: "GitHub" }, { key: "portfolio", label: "Portfolyo" }, { key: "tools", label: "Teknoloji/Araçlar" },
    ...custom.map((f) => ({ key: `x_${f.key}`, label: f.label })), { key: "createdAt", label: "Başvuru tarihi" },
  ];
  await audit({ actorId: u.id, eventId, action: "APPLICATIONS_EXPORTED", entity: "Event", entityId: eventId, data: { count: rows.length } });
  return csvResponse(toCsv(rows, columns), `basvurular-${event.slug}-${event.year}.csv`);
}
