import Link from "next/link";
import { Download, Users, CalendarCheck, Wallet, Gavel, Gamepad2, Trophy, LineChart, GraduationCap, FileSpreadsheet, ClipboardList, UsersRound, ArrowRight } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { CATEGORY_LABEL } from "@/lib/constants";
import { fmtMoney, fmtMinutes } from "@/lib/format";
import { PageHeader, BarChart, DonutChart, ProgressBar, cn } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { Section, MiniTable, KeyVal } from "@/components/reports/ReportParts";
import { loadReport, yearComparison, type Cat } from "@/server/reports";

export const dynamic = "force-dynamic";
const EXPORTS = [
  { type: "applications-summary", label: "Başvuru özeti", desc: "Durum, kategori, sınıf ve fakülte kırılımları.", icon: ClipboardList },
  { type: "attendance", label: "Devam", desc: "Katılımcı bazında devam oranlarının tamamı.", icon: CalendarCheck },
  { type: "payouts", label: "Hakedişler", desc: "Eğitmen hakedişleri ve ödeme durumları.", icon: Wallet },
  { type: "teams", label: "Takımlar", desc: "Takımlar, üye sayıları ve teslim durumu.", icon: UsersRound },
  { type: "jury", label: "Jüri", desc: "Jüri üyelerinin değerlendirme ilerlemesi.", icon: Gavel },
  { type: "budget", label: "Bütçe", desc: "Gelir, gider ve bakiye dökümü.", icon: FileSpreadsheet },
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

  const label = "ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]";
  const funnel = [
    { l: "Kabul (asil)", v: a.accepted, hint: `Kabul oranı ${pct(a.accepted, a.total)}` },
    { l: "Yedek", v: a.waitlist, hint: undefined },
    { l: "Ret", v: a.rejected, hint: `${a.submitted} değerlendirmede` },
  ];
  const Head = ({ no, title }: { no: string; title: string }) => <div className="sec-head"><span className="sec-no">{no}</span><h2>{title}</h2></div>;

  return (
    <div className="space-y-12">
      <PageHeader eyebrow="Kapanış" title="Raporlar" description="Etkinlik istatistikleri ve yıllar arası karşılaştırma. Raporlarda öğrenci no, telefon ve e-posta yer almaz."
        actions={<a href={`/api/events/${eventId}/reports/summary.pdf${q}`} className="btn-primary btn-sm"><Download className="h-4 w-4" /> Özet PDF</a>} />

      {/* Başvuru hunisi */}
      <section className="ink-panel !mt-0 p-6 sm:p-8" aria-label="Başvuru özeti">
        <div className="flex flex-wrap items-center gap-2">
          <span className={label}>Kategori:</span>
          {[{ k: undefined, l: "Tümü" }, { k: "PROGRAMMER", l: CATEGORY_LABEL.PROGRAMMER }, { k: "DESIGNER", l: CATEGORY_LABEL.DESIGNER }].map((o) => (
            <Link key={o.l} href={o.k ? `${base}?kategori=${o.k}` : base} aria-current={category === o.k ? "true" : undefined}
              className={cn("rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors", category === o.k ? "bg-[rgb(var(--coral))] text-[rgb(var(--mark-ink))]" : "border border-white/20 bg-white/[0.07] text-white hover:bg-white/15")}>{o.l}</Link>
          ))}
        </div>
        <div className="mt-8 grid gap-8 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-14">
          <div>
            <p className={`${label} flex items-center gap-2`}><Users className="h-3.5 w-3.5" aria-hidden />Başvuru</p>
            <p className="big-num mt-3 text-[72px] sm:text-[92px]"><CountUp value={a.total} duration={1200} /></p>
            <p className="ink-muted mt-2 text-xs">{`${a.repeat} tekrar başvuru`}</p>
          </div>
          <ol className="stagger grid gap-6 sm:grid-cols-3">
            {funnel.map((f, i) => (
              <li key={f.l} className="ink-stat" style={{ ["--i" as string]: i }}>
                <p className="big-num text-[44px]"><CountUp value={f.v} duration={1100} /></p>
                <p className={`${label} mt-2`}>{f.l}</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${a.total ? (f.v / a.total) * 100 : 0}%`, animationDelay: `${300 + i * 110}ms` }} /></div>
                <p className="ink-muted mt-2 min-h-[1rem] text-xs">{f.hint}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section>
        <Head no="01" title="Başvuru dağılımı" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Section title="Programcı / tasarımcı" icon={<Users className="h-4 w-4" />}>
            <DonutChart data={[{ label: "Programcı", value: a.programmers, color: "rgb(var(--brand))" }, { label: "Tasarımcı", value: a.designers, color: "rgb(var(--accent))" }]} />
          </Section>
          <Section title="Sınıf dağılımı"><BarChart data={a.byClass} /></Section>
          <Section title="Fakülte dağılımı"><BarChart data={a.byFaculty} /></Section>
          <Section title="Bölüm dağılımı (ilk 15)"><BarChart data={a.byDepartment} /></Section>
        </div>
      </section>

      <section>
        <Head no="02" title="Eğitim ve devam" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Section title="Devam oranları" icon={<CalendarCheck className="h-4 w-4" />} description={`Başlamış ${r.attendance.heldSessions} oturum üzerinden. Eşik: %${r.attendance.threshold}`}>
            <KeyVal items={[{ label: "Ortalama devam", value: `%${r.attendance.average}` }, { label: "Eşik altı katılımcı", value: r.attendance.belowThreshold }, { label: "Katılımcı", value: r.attendance.rows.length }]} />
            {r.attendance.rows.length > 0 && (
              <div className="mt-4"><MiniTable head={["Katılımcı", "Kategori", "Devam"]} rows={r.attendance.rows.slice(0, 15).map((x) => [x.name, CATEGORY_LABEL[x.category] ?? "—", <span key="r" className={x.rate < r.attendance.threshold ? "font-semibold text-danger" : ""}>%{x.rate}</span>])} />
                {r.attendance.rows.length > 15 && <p className="mt-2 text-xs text-muted">En düşük 15 devam oranı gösteriliyor; tamamı için CSV indirin.</p>}</div>
            )}
          </Section>
          <div className="grid gap-6">
            <Section title="Eğitim saatleri" icon={<GraduationCap className="h-4 w-4" />}>
              <KeyVal items={[{ label: "Oturum", value: r.training.count }, { label: "Planlanan", value: fmtMinutes(r.training.plannedMinutes) || "0 sa" }, { label: "Gerçekleşen (onaylı)", value: fmtMinutes(r.training.actualMinutes) || "0 sa" }]} />
            </Section>
            <Section title="Eğitmen hakedişleri" icon={<Wallet className="h-4 w-4" />}>
              <KeyVal items={[{ label: "Bekleyen", value: fmtMoney(r.payouts.by.PENDING ?? 0) }, { label: "Onaylanan", value: fmtMoney(r.payouts.by.APPROVED ?? 0) }, { label: "Ödenen", value: fmtMoney(r.payouts.by.PAID ?? 0) }]} />
            </Section>
          </div>
        </div>
      </section>

      <section>
        <Head no="03" title="Jam ve jüri" />
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Section title="Takım teslimleri" icon={<Gamepad2 className="h-4 w-4" />}>
            <KeyVal items={[{ label: "Takım", value: r.teams.total }, { label: "Oyun oluşturan", value: r.teams.withGame }, { label: "Teslim yapan", value: r.teams.submitted }]} />
            <div className="mt-4"><ProgressBar value={r.teams.total ? (r.teams.submitted / r.teams.total) * 100 : 0} tone="success" /></div>
          </Section>
          <Section title="Jüri ilerlemesi" icon={<Gavel className="h-4 w-4" />}>
            {r.jury.rows.length === 0 ? <p className="text-sm text-muted">Jüri üyesi yok.</p> : (
              <ul className="space-y-3">{r.jury.rows.map((j) => (
                <li key={j.name}><div className="mb-1 flex justify-between text-sm"><span>{j.name}</span><span className="font-mono tabular-nums text-muted">{j.done} / {j.total}</span></div><ProgressBar value={j.total ? (j.done / j.total) * 100 : 0} /></li>
              ))}</ul>
            )}
          </Section>
        </div>
      </section>

      <section>
        <Head no="04" title="Sonuç ve bütçe" />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Section title="Sonuçlar" icon={<Trophy className="h-4 w-4" />}>
            <MiniTable head={["Ödül", "Oyun", "Takım"]} rows={r.results.map((x) => [x.award, x.game ?? "—", x.team ?? "—"])} empty="Henüz ödül tanımlanmadı." />
          </Section>
          <Section title="Bütçe" icon={<Wallet className="h-4 w-4" />}>
            <KeyVal items={[{ label: "Gelir", value: fmtMoney(r.budget.income) }, { label: "Gider", value: fmtMoney(r.budget.expense) }, { label: "Bakiye", value: fmtMoney(r.budget.balance) }]} />
          </Section>
        </div>
      </section>

      <section>
        <Head no="05" title="Karşılaştırma" />
        <Section title="Yıllar arası karşılaştırma" icon={<LineChart className="h-4 w-4" />} description="Tüm etkinlikler (kategori filtresinden bağımsız).">
          <MiniTable head={["Etkinlik", "Yıl", "Başvuru", "Kabul", "Katılımcı", "Oyun"]} rows={years.map((y) => [y.name, y.year, y.applications, y.accepted, y.participants, y.games])} />
          {years.length > 0 && (
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div><h4 className="eyebrow mb-3">Başvuru sayısı</h4><BarChart data={years.map((y) => ({ label: `${y.year} — ${y.name}`, value: y.applications }))} /></div>
              <div><h4 className="eyebrow mb-3">Oyun sayısı</h4><BarChart data={years.map((y) => ({ label: `${y.year} — ${y.name}`, value: y.games }))} /></div>
            </div>
          )}
        </Section>
      </section>

      <section aria-labelledby="disa-aktar-baslik">
        <div className="sec-head"><span className="sec-no">06</span><h2 id="disa-aktar-baslik">Dışa aktar (CSV)</h2></div>
        <ul className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {EXPORTS.map((e, i) => (
            <li key={e.type} style={{ ["--i" as string]: i }}>
              <a href={`/api/events/${eventId}/reports/${e.type}${q}`} className="tile group flex h-full items-start gap-4">
                <span className="kit-ico h-11 w-11 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105"><e.icon className="h-5 w-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-display text-[17px] font-semibold tracking-tight"><Download className="h-3.5 w-3.5" aria-hidden /> {e.label}</span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-muted">{e.desc}</span>
                  <span className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[rgb(var(--coral-text))]">CSV indir <ArrowRight className="nudge h-3 w-3" aria-hidden /></span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
