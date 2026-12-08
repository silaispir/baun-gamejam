import Link from "next/link";
import { BarChart3, Download, Users, CalendarCheck, Wallet, Gavel, Gamepad2, Trophy, LineChart, GraduationCap } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { CATEGORY_LABEL } from "@/lib/constants";
import { fmtMoney, fmtMinutes } from "@/lib/format";
import { Card, PageHeader, Stat, BarChart, DonutChart, ProgressBar, cn } from "@/components/ui";
import { Section, MiniTable, KeyVal } from "@/components/reports/ReportParts";
import { loadReport, yearComparison, type Cat } from "@/server/reports";

export const dynamic = "force-dynamic";
const EXPORTS = [
  { type: "applications-summary", label: "Başvuru özeti" }, { type: "attendance", label: "Devam" }, { type: "payouts", label: "Hakedişler" },
  { type: "teams", label: "Takımlar" }, { type: "jury", label: "Jüri" }, { type: "budget", label: "Bütçe" },
];

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ kategori?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  await eventPage(eventId, ["ORGANIZER"]);
  const category: Cat = sp.kategori === "PROGRAMMER" || sp.kategori === "DESIGNER" ? sp.kategori : undefined;
  const [r, years] = await Promise.all([loadReport(eventId, category), yearComparison()]);
  const a = r.applications;
  const q = category ? `?kategori=${category}` : "";
  const base = `/panel/e/${eventId}/raporlar`;
  const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Kapanış" title="Raporlar" description="Etkinlik istatistikleri ve yıllar arası karşılaştırma. Raporlarda öğrenci no, telefon ve e-posta yer almaz."
        actions={<a href={`/api/events/${eventId}/reports/summary.pdf${q}`} className="btn-primary btn-sm"><Download className="h-4 w-4" /> Özet PDF</a>} />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">Kategori:</span>
        {[{ k: undefined, l: "Tümü" }, { k: "PROGRAMMER", l: CATEGORY_LABEL.PROGRAMMER }, { k: "DESIGNER", l: CATEGORY_LABEL.DESIGNER }].map((o) => (
          <Link key={o.l} href={o.k ? `${base}?kategori=${o.k}` : base} className={cn("btn-sm", category === o.k ? "btn-primary" : "btn-secondary")}>{o.l}</Link>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Başvuru" value={a.total} hint={`${a.repeat} tekrar başvuru`} icon={<Users className="h-4 w-4" />} />
        <Stat label="Kabul (asil)" value={a.accepted} hint={`Kabul oranı ${pct(a.accepted, a.total)}`} icon={<Users className="h-4 w-4" />} tone="success" />
        <Stat label="Yedek" value={a.waitlist} icon={<Users className="h-4 w-4" />} tone="accent" />
        <Stat label="Ret" value={a.rejected} hint={`${a.submitted} değerlendirmede`} icon={<Users className="h-4 w-4" />} tone="danger" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Programcı / tasarımcı" icon={<Users className="h-4 w-4" />}>
          <DonutChart data={[{ label: "Programcı", value: a.programmers, color: "rgb(var(--brand))" }, { label: "Tasarımcı", value: a.designers, color: "rgb(var(--accent))" }]} />
        </Section>
        <Section title="Sınıf dağılımı"><BarChart data={a.byClass} /></Section>
        <Section title="Fakülte dağılımı"><BarChart data={a.byFaculty} /></Section>
        <Section title="Bölüm dağılımı (ilk 15)"><BarChart data={a.byDepartment} /></Section>
      </div>

      <Section title="Devam oranları" icon={<CalendarCheck className="h-4 w-4" />} description={`Başlamış ${r.attendance.heldSessions} oturum üzerinden. Eşik: %${r.attendance.threshold}`}>
        <KeyVal items={[{ label: "Ortalama devam", value: `%${r.attendance.average}` }, { label: "Eşik altı katılımcı", value: r.attendance.belowThreshold }, { label: "Katılımcı", value: r.attendance.rows.length }]} />
        {r.attendance.rows.length > 0 && (
          <div className="mt-4"><MiniTable head={["Katılımcı", "Kategori", "Devam"]} rows={r.attendance.rows.slice(0, 15).map((x) => [x.name, CATEGORY_LABEL[x.category] ?? "—", <span key="r" className={x.rate < r.attendance.threshold ? "font-semibold text-danger" : ""}>%{x.rate}</span>])} />
            {r.attendance.rows.length > 15 && <p className="mt-2 text-xs text-muted">En düşük 15 devam oranı gösteriliyor; tamamı için CSV indirin.</p>}</div>
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Eğitim saatleri" icon={<GraduationCap className="h-4 w-4" />}>
          <KeyVal items={[{ label: "Oturum", value: r.training.count }, { label: "Planlanan", value: fmtMinutes(r.training.plannedMinutes) || "0 sa" }, { label: "Gerçekleşen (onaylı)", value: fmtMinutes(r.training.actualMinutes) || "0 sa" }]} />
        </Section>
        <Section title="Eğitmen hakedişleri" icon={<Wallet className="h-4 w-4" />}>
          <KeyVal items={[{ label: "Bekleyen", value: fmtMoney(r.payouts.by.PENDING ?? 0) }, { label: "Onaylanan", value: fmtMoney(r.payouts.by.APPROVED ?? 0) }, { label: "Ödenen", value: fmtMoney(r.payouts.by.PAID ?? 0) }]} />
        </Section>
        <Section title="Takım teslimleri" icon={<Gamepad2 className="h-4 w-4" />}>
          <KeyVal items={[{ label: "Takım", value: r.teams.total }, { label: "Oyun oluşturan", value: r.teams.withGame }, { label: "Teslim yapan", value: r.teams.submitted }]} />
          <div className="mt-3"><ProgressBar value={r.teams.total ? (r.teams.submitted / r.teams.total) * 100 : 0} tone="success" /></div>
        </Section>
        <Section title="Jüri ilerlemesi" icon={<Gavel className="h-4 w-4" />}>
          {r.jury.rows.length === 0 ? <p className="text-sm text-muted">Jüri üyesi yok.</p> : (
            <ul className="space-y-3">{r.jury.rows.map((j) => (
              <li key={j.name}><div className="mb-1 flex justify-between text-sm"><span>{j.name}</span><span className="tabular-nums text-muted">{j.done} / {j.total}</span></div><ProgressBar value={j.total ? (j.done / j.total) * 100 : 0} /></li>
            ))}</ul>
          )}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Sonuçlar" icon={<Trophy className="h-4 w-4" />}>
          <MiniTable head={["Ödül", "Oyun", "Takım"]} rows={r.results.map((x) => [x.award, x.game ?? "—", x.team ?? "—"])} empty="Henüz ödül tanımlanmadı." />
        </Section>
        <Section title="Bütçe" icon={<Wallet className="h-4 w-4" />}>
          <KeyVal items={[{ label: "Gelir", value: fmtMoney(r.budget.income) }, { label: "Gider", value: fmtMoney(r.budget.expense) }, { label: "Bakiye", value: fmtMoney(r.budget.balance) }]} />
        </Section>
      </div>

      <Section title="Yıllar arası karşılaştırma" icon={<LineChart className="h-4 w-4" />} description="Tüm etkinlikler (kategori filtresinden bağımsız).">
        <MiniTable head={["Etkinlik", "Yıl", "Başvuru", "Kabul", "Katılımcı", "Oyun"]} rows={years.map((y) => [y.name, y.year, y.applications, y.accepted, y.participants, y.games])} />
        {years.length > 0 && (
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div><h4 className="mb-2 text-sm font-semibold">Başvuru sayısı</h4><BarChart data={years.map((y) => ({ label: `${y.year} — ${y.name}`, value: y.applications }))} /></div>
            <div><h4 className="mb-2 text-sm font-semibold">Oyun sayısı</h4><BarChart data={years.map((y) => ({ label: `${y.year} — ${y.name}`, value: y.games }))} /></div>
          </div>
        )}
      </Section>

      <Card className="p-5">
        <h3 className="mb-3 flex items-center gap-2 text-base font-semibold"><BarChart3 className="h-4 w-4 text-brand" /> Dışa aktar (CSV)</h3>
        <div className="flex flex-wrap gap-2">{EXPORTS.map((e) => <a key={e.type} href={`/api/events/${eventId}/reports/${e.type}${q}`} className="btn-secondary btn-sm"><Download className="h-3.5 w-3.5" /> {e.label}</a>)}</div>
      </Card>
    </div>
  );
}
