import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Lock, MapPin } from "lucide-react";
import { PixelStage } from "@/components/events/PixelStage";
import { db } from "@/lib/db";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { EmptyState, cn } from "@/components/ui";
import { Countdown } from "@/components/ui/client";
import { PhaseBadge } from "@/components/events/sections";
import { loadTheme } from "@/components/events/data";
import { safeAssetUrl } from "@/components/events/theme";
import { GameCard } from "@/components/games/GameCard";
import { resultsVisible } from "@/server/game-utils";

export const dynamic = "force-dynamic";

const STEPS = [
  { n: "01", title: "Başvuru", text: "Üniversite e-postasıyla hesap açılır; e-Devlet transkripti yüklenir, sınıf ve GNO otomatik okunur." },
  { n: "02", title: "Seçim", text: "Organizatörler bağımsız puanlar; GitHub, programlama dersleri ve GNO otomatik hesaplanır, asil/yedek önerilir." },
  { n: "03", title: "Eğitim kampı", text: "Takvimli oturumlar, materyaller ve QR ile yoklama. Eğitmen hakedişleri saatten otomatik hesaplanır." },
  { n: "04", title: "Game Jam", text: "Karma takımlar kurulur, tema açıklanır, oyunlar süre dolmadan yüklenir ve tarayıcıda oynanır." },
  { n: "05", title: "Jüri ve belge", text: "Ağırlıklı jüri puanlaması, sonuç ilanı ve QR ile doğrulanabilir katılım / başarı belgeleri." },
];

/** Öne çıkan etkinliğin aşaması → seviye (0–4); tamamlanmış etkinlikte 5 = hepsi tamam. */
const LEVEL_OF: Record<string, number> = { UPCOMING: -1, DRAFT: -1, ARCHIVED: 5, APPLICATION: 0, SELECTION: 1, TRAINING: 2, JAM: 3, JUDGING: 4, COMPLETED: 5 };

type Ev = { applicationStart: Date; applicationEnd: Date; trainingStart: Date; trainingEnd: Date; jamStart: Date; jamEnd: Date; resultsAt: Date };
function stages(e: Ev) {
  return [
    { key: "APPLICATION", label: "Başvuru", from: e.applicationStart, to: e.applicationEnd },
    { key: "SELECTION", label: "Seçim", from: e.applicationEnd, to: e.trainingStart },
    { key: "TRAINING", label: "Eğitim kampı", from: e.trainingStart, to: e.trainingEnd },
    { key: "JAM", label: "Game Jam", from: e.jamStart, to: e.jamEnd },
    { key: "JUDGING", label: "Sonuçlar", from: e.jamEnd, to: e.resultsAt },
  ];
}

export default async function HomePage() {
  const [events, archived, gameCount, appCount, teamCount, games] = await Promise.all([
    db.event.findMany({ where: { status: "PUBLISHED" }, orderBy: { jamStart: "desc" } }),
    db.event.count({ where: { status: "ARCHIVED" } }),
    db.game.count({ where: { published: true } }),
    db.application.count(),
    db.team.count(),
    db.game.findMany({
      where: { published: true, event: { status: { in: ["PUBLISHED", "ARCHIVED"] } } }, orderBy: { publishedAt: "desc" }, take: 3,
      include: { team: { select: { name: true } }, event: { select: { name: true, resultsPublished: true, resultsAt: true } }, awards: { select: { name: true }, orderBy: { rank: "asc" } } },
    }),
  ]);
  const withPhase = events.map((e) => ({ e, phase: eventPhase(e) }));
  const featured = withPhase.find((x) => x.phase === "APPLICATION") ?? withPhase.find((x) => x.phase !== "COMPLETED") ?? withPhase[0] ?? null;
  const themes = new Map(await Promise.all(events.map(async (e) => [e.id, await loadTheme(e.id)] as const)));
  const now = new Date();
  const ft = featured ? themes.get(featured.e.id) : null;
  const colors = { primary: ft?.primaryColor ?? "#2540c8", accent: ft?.accentColor ?? "#e06228" };
  const level = featured ? LEVEL_OF[featured.phase] ?? 0 : -1;

  return (
    <>
      {/* ── Hero: editoryal başlık + öne çıkan etkinliğin canlı takvimi ── */}
      <section className="relative border-b border-border">
        <div className="dot-grid absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.25fr_1fr] lg:gap-16 lg:pb-24 lg:pt-20">
          <div className="flex flex-col">
            <div className="eyebrow flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden /> Balıkesir Üniversitesi · {now.getFullYear()}–{now.getFullYear() + 1}</div>
            <h1 className="mt-6 text-[44px] font-semibold leading-[1.02] sm:text-[64px] lg:text-[76px]">
              Fikirden<br />oynanabilir oyuna,<br /><span className="relative whitespace-nowrap">48 saatte<span className="text-accent">.</span>
                <svg viewBox="0 0 300 12" className="absolute -bottom-2 left-0 h-3 w-full text-accent" preserveAspectRatio="none" aria-hidden><path d="M2 9 C 80 2, 200 2, 298 8" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>
              </span>
            </h1>
            <p className="mt-8 max-w-xl text-[17px] leading-relaxed text-muted">
              Oyun Geliştirme Kampı ve Game Jam&apos;in tüm süreci tek platformda: başvuru ve şeffaf seçim, eğitim kampı ve yoklama, takım kurma, oyun teslimi, jüri değerlendirmesi ve doğrulanabilir belgeler.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              {featured && featured.phase === "APPLICATION" ? (
                <Link href={`/etkinlik/${featured.e.slug}/basvuru`} className="btn-primary px-5 py-2.5 text-[15px]">Başvuru yap <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              ) : (
                <Link href="#etkinlikler" className="btn-primary px-5 py-2.5 text-[15px]">Etkinlikleri gör <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              )}
              <Link href="/oyunlar" className="btn-secondary px-5 py-2.5 text-[15px]">Oyun galerisi</Link>
            </div>
          </div>

          {featured ? <FeaturedCard f={featured} cover={safeAssetUrl(themes.get(featured.e.id)?.coverUrl)} now={now} colors={colors} /> : (
            <EmptyState title="Yayında etkinlik yok" description="Yeni etkinlik yayınlandığında takvimi burada görünecek." />
          )}

          {/* Oyun ekranı şeridi: sakin piksel sahne + skor tablosu (HUD) biçiminde gerçek istatistikler */}
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0b1120] text-white shadow-pop lg:col-span-2">
            <PixelStage seed="baun-home" primary={colors.primary} accent={colors.accent} />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b1120]/70 via-[#0b1120]/30 to-transparent" aria-hidden />
            <dl className="stagger relative grid grid-cols-2 gap-px px-2 pb-14 pt-5 sm:grid-cols-4">
              {[{ v: appCount, l: "Başvuru" }, { v: teamCount, l: "Takım" }, { v: gameCount, l: "Yayınlanan oyun" }, { v: events.length + archived, l: "Etkinlik" }].map((s) => (
                <div key={s.l} className="px-4 py-2">
                  <dt className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/55">{s.l}</dt>
                  <dd className="mt-1.5 font-display text-[34px] font-semibold leading-none tabular-nums">{String(s.v).padStart(2, "0")}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── Süreç: seviyeler ── */}
      <section id="surec" className="reveal mx-auto max-w-7xl scroll-mt-28 px-4 pt-24 sm:px-6">
        <SectionHead eyebrow="Süreç" title="Başvurudan belgeye beş seviye"
          text={featured && level >= 0 ? `${featured.e.name} şu an ${Math.min(level, 4) + 1}. seviyede. Her seviye rol bazlı yetkiyle yönetilir; herkes yalnızca kendi ekranlarını görür.` : "Her aşama rol bazlı yetkilendirmeyle yönetilir; organizatör, eğitmen, jüri ve katılımcı yalnızca kendi ekranlarını görür."} />
        {level >= 0 && (
          <div className="mb-6" aria-hidden>
            <div className="flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">
              <span>İlerleme</span><span className="tabular-nums">{Math.min(level + 1, 5)} / 5</span>
            </div>
            <div className="mt-2 grid h-2 grid-cols-5 gap-1">
              {STEPS.map((s, i) => (
                <div key={s.n} className="overflow-hidden rounded-full bg-surface-2">
                  {i <= level && <div className={cn("bar-fill h-full rounded-full", i < level ? "bg-fg/70" : "shimmer bg-brand")} style={{ animationDelay: `${200 + i * 140}ms` }} />}
                </div>
              ))}
            </div>
          </div>
        )}
        <ol className="stagger grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {STEPS.map((s, i) => {
            const state = level < 0 ? "next" : i < level ? "done" : i === level ? "now" : "next";
            return (
              <li key={s.n} className={cn("lift card relative flex flex-col p-5", state === "now" && "border-brand/50 bg-brand/[0.04]")}>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Seviye {s.n}</span>
                  <span className={cn("grid h-6 w-6 place-items-center rounded-full border",
                    state === "done" ? "border-fg bg-fg text-bg" : state === "now" ? "ping border-brand bg-brand text-brand-fg" : "border-border text-muted")}>
                    {state === "done" ? <Check className="h-3.5 w-3.5" aria-hidden /> : state === "now" ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : <Lock className="h-3 w-3" aria-hidden />}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
                {state === "now" && <span className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-md bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">Şu an bu seviyede</span>}
                <span className="sr-only">{state === "done" ? "(tamamlandı)" : state === "now" ? "(şu an)" : "(henüz başlamadı)"}</span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ── Etkinlikler ── */}
      <section id="etkinlikler" className="reveal mx-auto max-w-7xl scroll-mt-28 px-4 pt-24 sm:px-6">
        <SectionHead eyebrow="Etkinlikler" title="Yayındaki etkinlikler" action={<Link href="/arsiv" className="btn-secondary btn-sm">Arşiv <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link>} />
        {withPhase.length === 0 ? (
          <EmptyState title="Şu anda yayında etkinlik yok" description="Yeni etkinlikler yayınlandığında burada görünecek." action={<Link href="/arsiv" className="btn-secondary btn-sm">Arşive git</Link>} />
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {withPhase.map(({ e, phase }) => {
              const t = themes.get(e.id)!;
              return (
                <li key={e.id}>
                  <Link href={`/etkinlik/${e.slug}`} className="group grid items-center gap-4 py-6 transition-colors sm:grid-cols-[72px_1fr_auto] sm:gap-8 sm:px-2 hover:bg-surface/70">
                    <div className="hidden h-[72px] w-[72px] flex-col justify-between rounded-lg p-2.5 text-white sm:flex" style={{ background: t.primaryColor }}>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] opacity-80">{fmtDate(e.jamStart).split(" ")[1]}</span>
                      <span className="font-display text-2xl font-semibold leading-none">{e.jamStart.getDate()}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><PhaseBadge phase={phase} /><span className="font-mono text-xs text-muted">{e.year}</span></div>
                      <h3 className="mt-2 text-xl font-semibold group-hover:text-brand">{e.name}</h3>
                      <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                        <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Jam {fmtDate(e.jamStart)} – {fmtDate(e.jamEnd)}</span>
                        <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden /> {e.location}</span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-fg/80 group-hover:text-brand">
                      {phase === "APPLICATION" ? "Başvuru açık" : "Detaylar"} <ArrowRight className="nudge h-4 w-4" aria-hidden />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ── Oyunlar ── */}
      {games.length > 0 && (
        <section className="reveal mx-auto max-w-7xl px-4 pt-24 sm:px-6">
          <SectionHead eyebrow="Galeri" title="Jam'lerden çıkan oyunlar" text="Teslim edilen WebGL oyunlar doğrudan tarayıcıda oynanabilir." action={<Link href="/oyunlar" className="btn-secondary btn-sm">Tüm oyunlar <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link>} />
          <div className="stagger grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => (
              <GameCard key={g.id} slug={g.slug} title={g.title} cover={g.coverUrl} genre={g.genre} engine={g.engine} team={g.team.name} eventName={g.event.name} awards={resultsVisible(g.event) ? g.awards.map((a) => a.name) : []} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function SectionHead({ eyebrow, title, text, action }: { eyebrow: string; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <div className="eyebrow flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />{eyebrow}</div>
        <h2 className="mt-3 text-3xl font-semibold sm:text-[40px] sm:leading-[1.1]">{title}</h2>
        {text && <p className="mt-3 text-[15px] leading-relaxed text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}

function FeaturedCard({ f, cover, now, colors }: { colors: { primary: string; accent: string }; f: { e: Ev & { name: string; slug: string; location: string; jamTheme: string | null }; phase: string }; cover: string | null; now: Date }) {
  const st = stages(f.e);
  const next = f.phase === "APPLICATION" ? { at: f.e.applicationEnd, label: "Başvuruların kapanmasına" }
    : now < f.e.jamStart ? { at: f.e.jamStart, label: "Game Jam başlangıcına" }
    : now < f.e.jamEnd ? { at: f.e.jamEnd, label: "Teslim süresinin dolmasına" } : null;
  return (
    <aside className="self-start overflow-hidden rounded-xl border border-border bg-surface shadow-pop">
      <div className="relative overflow-hidden bg-[#0f172a] px-6 pb-6 pt-5 text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cover ? <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" /> : <PixelStage seed="baun-featured" primary={colors.primary} accent={colors.accent} walker={false} className="opacity-70" />}
        {!cover && <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0f172a] via-[#0f172a]/85 to-[#0f172a]/40" aria-hidden />}
        <div className="relative">
          <div className="flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.14em] opacity-70">
            <span>Öne çıkan etkinlik</span><span>{PHASE_LABEL[f.phase as keyof typeof PHASE_LABEL]}</span>
          </div>
          <h2 className="mt-4 text-[26px] font-semibold leading-tight">{f.e.name}</h2>
          <p className="mt-1 text-sm opacity-70">{f.e.location}</p>
          {next && next.at > now && <Countdown to={next.at.toISOString()} label={next.label} className="mt-6" />}
        </div>
      </div>
      <ol className="divide-y divide-border">
        {st.map((s) => {
          const state = now > s.to ? "done" : now >= s.from ? "now" : "next";
          return (
            <li key={s.key} className={cn("flex items-center gap-4 px-6 py-3.5", state === "now" && "bg-brand/[0.05]")}>
              <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px]",
                state === "done" ? "border-fg bg-fg text-bg" : state === "now" ? "border-brand bg-brand text-brand-fg" : "border-border text-muted")} aria-hidden>
                {state === "done" ? "✓" : state === "now" ? "●" : ""}
              </span>
              <span className={cn("flex-1 text-sm", state === "next" ? "text-muted" : "font-medium")}>{s.label}</span>
              <span className="font-mono text-xs tabular-nums text-muted">{fmtDate(s.from).replace(/ \d{4}$/, "")}{s.key !== "SELECTION" && s.key !== "JUDGING" ? ` – ${fmtDate(s.to).replace(/ \d{4}$/, "")}` : ""}</span>
              {state === "now" && <span className="sr-only">(şu an)</span>}
            </li>
          );
        })}
      </ol>
      <div className="flex items-center justify-between gap-3 border-t border-border bg-surface-2/40 px-6 py-4">
        <Link href={`/etkinlik/${f.e.slug}`} className="text-sm font-medium hover:text-brand">Etkinlik sayfası</Link>
        {f.phase === "APPLICATION"
          ? <Link href={`/etkinlik/${f.e.slug}/basvuru`} className="btn-ink btn-sm">Başvur <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
          : <Link href={`/etkinlik/${f.e.slug}`} className="btn-ink btn-sm">İncele <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>}
      </div>
    </aside>
  );
}
