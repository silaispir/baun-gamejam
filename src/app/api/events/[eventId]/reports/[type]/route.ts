import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { limitOr429 } from "@/lib/ratelimit";
import { hasEventRole } from "@/lib/authz";
import { toCsv, csvResponse } from "@/lib/csv";
import { CATEGORY_LABEL, PAYOUT_STATUS_LABEL } from "@/lib/constants";
import { fmtMoney, fmtMinutes } from "@/lib/format";
import { loadReport, type Cat } from "@/server/reports";
import { budgetCsvRows, BUDGET_CSV_COLUMNS } from "@/server/budget-core";
import { newPdf } from "@/server/pdf-util";
import { rgb } from "pdf-lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const col = (...c: [string, string][]) => c.map(([key, label]) => ({ key, label }));
const money = (k: number) => (k / 100).toFixed(2).replace(".", ",");

export async function GET(req: Request, { params }: { params: Promise<{ eventId: string; type: string }> }) {
  const { eventId, type } = await params;
  const u = await getCurrentUser();
  if (!u) return new Response("Oturum açmanız gerekiyor.", { status: 401 });
  const limited = await limitOr429(`export-report:${u.id}`, 60, 600);
  if (limited) return limited;
  if (!hasEventRole(u, eventId, ["ORGANIZER"])) return new Response("Yetkiniz yok.", { status: 403 });
  const ev = await db.event.findUnique({ where: { id: eventId }, select: { slug: true } });
  if (!ev) return new Response("Bulunamadı", { status: 404 });
  const k = new URL(req.url).searchParams.get("kategori");
  const category: Cat = k === "PROGRAMMER" || k === "DESIGNER" ? k : undefined;
  const file = (n: string) => `${n}-${ev.slug}.csv`;

  if (type === "budget") return csvResponse(toCsv(await budgetCsvRows(eventId), BUDGET_CSV_COLUMNS), file("butce"));
  if (!["applications-summary", "attendance", "payouts", "teams", "jury", "summary.pdf"].includes(type)) return new Response("Bulunamadı", { status: 404 });

  const r = await loadReport(eventId, category);
  const a = r.applications;

  if (type === "applications-summary") {
    const rows: Record<string, unknown>[] = [
      { boyut: "Genel", deger: "Toplam başvuru", sayi: a.total }, { boyut: "Genel", deger: "Kabul (asil)", sayi: a.accepted }, { boyut: "Genel", deger: "Yedek", sayi: a.waitlist },
      { boyut: "Genel", deger: "Reddedildi", sayi: a.rejected }, { boyut: "Genel", deger: "Değerlendirmede", sayi: a.submitted }, { boyut: "Genel", deger: "Tekrar başvuru", sayi: a.repeat },
      { boyut: "Kategori", deger: CATEGORY_LABEL.PROGRAMMER, sayi: a.programmers }, { boyut: "Kategori", deger: CATEGORY_LABEL.DESIGNER, sayi: a.designers },
      ...a.byFaculty.map((x) => ({ boyut: "Fakülte", deger: x.label, sayi: x.value })),
      ...a.byDepartment.map((x) => ({ boyut: "Bölüm", deger: x.label, sayi: x.value })),
      ...a.byClass.map((x) => ({ boyut: "Sınıf", deger: x.label, sayi: x.value })),
    ];
    return csvResponse(toCsv(rows, col(["boyut", "Boyut"], ["deger", "Değer"], ["sayi", "Sayı"])), file("basvuru-ozeti"));
  }
  if (type === "attendance") {
    const rows = r.attendance.rows.map((x) => ({ ad: x.name, kategori: CATEGORY_LABEL[x.category] ?? "", oran: String(x.rate).replace(".", ","), durum: x.rate < r.attendance.threshold ? "Eşik altı" : "Yeterli" }));
    return csvResponse(toCsv(rows, col(["ad", "Ad Soyad"], ["kategori", "Kategori"], ["oran", "Devam oranı (%)"], ["durum", "Durum"])), file("devam"));
  }
  if (type === "payouts") {
    const rows = r.payouts.rows.map((p) => ({ ad: p.user.name, rol: p.role === "ASSISTANT" ? "Yardımcı Eğitmen" : "Eğitmen", oturum: p.session.title, dakika: p.minutes, ucret: money(p.hourlyRate), tutar: money(p.amount), durum: PAYOUT_STATUS_LABEL[p.status] ?? p.status }));
    return csvResponse(toCsv(rows, col(["ad", "Ad Soyad"], ["rol", "Rol"], ["oturum", "Oturum"], ["dakika", "Dakika"], ["ucret", "Saat ücreti (TL)"], ["tutar", "Tutar (TL)"], ["durum", "Durum"])), file("hakedisler"));
  }
  if (type === "teams") {
    const rows = r.teams.rows.map((t) => ({ takim: t.name, uye: t._count.members, oyun: t.game?.title ?? "", teslim: t.game?._count.submissions ?? 0, final: t.game?.finalVersion ?? "", yayin: t.game?.published ? "Evet" : "Hayır" }));
    return csvResponse(toCsv(rows, col(["takim", "Takım"], ["uye", "Aktif üye"], ["oyun", "Oyun"], ["teslim", "Teslim sayısı"], ["final", "Kesin sürüm"], ["yayin", "Yayında"])), file("takimlar"));
  }
  if (type === "jury") {
    const rows = r.jury.rows.map((j) => ({ ad: j.name, tamam: j.done, toplam: j.total, durum: j.done >= j.total && j.total > 0 ? "Tamamlandı" : "Eksik" }));
    return csvResponse(toCsv(rows, col(["ad", "Jüri üyesi"], ["tamam", "Gönderilen"], ["toplam", "Toplam oyun"], ["durum", "Durum"])), file("juri"));
  }

  // summary.pdf
  const { pdf, font, fontBold } = await newPdf();
  const W = 595.28, H = 841.89, M = 48;
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const ink = rgb(0.1, 0.1, 0.15), muted = rgb(0.4, 0.4, 0.46);
  const need = (h: number) => { if (y - h < M) { page = pdf.addPage([W, H]); y = H - M; } };
  const text = (s: string, size = 10, bold = false, color = ink, x = M) => { need(size + 6); page.drawText(s, { x, y: y - size, size, font: bold ? fontBold : font, color }); y -= size + 6; };
  const head = (s: string) => { y -= 8; need(30); page.drawRectangle({ x: M, y: y - 18, width: W - 2 * M, height: 20, color: rgb(0.94, 0.93, 0.99) }); page.drawText(s, { x: M + 8, y: y - 13, size: 11, font: fontBold, color: rgb(0.33, 0.2, 0.7) }); y -= 28; };
  const kv = (k: string, v: string) => { need(16); page.drawText(k, { x: M + 6, y: y - 10, size: 10, font, color: muted }); page.drawText(v, { x: M + 260, y: y - 10, size: 10, font: fontBold, color: ink }); y -= 16; };

  text(r.event.name, 20, true);
  text(`Yönetim özeti • ${r.event.year}${category ? ` • ${CATEGORY_LABEL[category]}` : ""} • ${new Date().toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}`, 10, false, muted);
  head("Başvurular");
  kv("Toplam başvuru", String(a.total)); kv("Kabul (asil) / Yedek / Ret", `${a.accepted} / ${a.waitlist} / ${a.rejected}`); kv("Değerlendirmede", String(a.submitted));
  kv("Programcı / Tasarımcı", `${a.programmers} / ${a.designers}`); kv("Tekrar başvuru", String(a.repeat));
  head("Fakülte dağılımı"); for (const f of a.byFaculty.slice(0, 12)) kv(f.label.slice(0, 48), String(f.value));
  head("Sınıf dağılımı"); for (const f of a.byClass) kv(f.label, String(f.value));
  head("Devam ve eğitim");
  kv("Ortalama devam oranı", `%${r.attendance.average}`); kv(`Eşik altı (<%${r.attendance.threshold})`, String(r.attendance.belowThreshold));
  kv("Planlanan eğitim süresi", fmtMinutes(r.training.plannedMinutes) || "0 sa"); kv("Gerçekleşen eğitim (onaylı)", fmtMinutes(r.training.actualMinutes) || "0 sa");
  head("Takımlar ve jüri");
  kv("Takım / Oyun / Teslim", `${r.teams.total} / ${r.teams.withGame} / ${r.teams.submitted}`);
  for (const j of r.jury.rows) kv(`Jüri: ${j.name}`.slice(0, 48), `${j.done} / ${j.total}`);
  head("Sonuçlar"); if (!r.results.length) text("Henüz ödül tanımlanmadı.", 10, false, muted); for (const x of r.results) kv(x.award.slice(0, 40), `${x.game ?? "—"}${x.team ? ` (${x.team})` : ""}`.slice(0, 40));
  head("Bütçe");
  kv("Toplam gelir", fmtMoney(r.budget.income)); kv("Toplam gider", fmtMoney(r.budget.expense)); kv("  Eğitmen ücretleri (dahil)", fmtMoney(r.budget.payoutTotal)); kv("Bakiye", fmtMoney(r.budget.balance));
  head("Hakedişler");
  kv("Bekleyen", fmtMoney(r.payouts.by.PENDING ?? 0)); kv("Onaylanan", fmtMoney(r.payouts.by.APPROVED ?? 0)); kv("Ödenen", fmtMoney(r.payouts.by.PAID ?? 0));

  pdf.getPages().forEach((p, i, all) => p.drawText(`Sayfa ${i + 1} / ${all.length}`, { x: W - M - 50, y: 24, size: 8, font, color: muted }));
  pdf.setTitle(`Yönetim özeti - ${r.event.name}`);
  const bytes = await pdf.save();
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="ozet-${ev.slug}.pdf"`, "Cache-Control": "private, no-store" } });
}
