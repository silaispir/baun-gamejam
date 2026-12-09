import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { EmptyState, cn } from "@/components/ui";
import { PhaseBadge } from "@/components/events/sections";
import { loadTheme } from "@/components/events/data";
import { GameCard } from "@/components/games/GameCard";
import { resultsVisible } from "@/server/game-utils";
import { JamStudio } from "@/components/home/JamStudio";
import { LevelJourney, type JourneyStep } from "@/components/home/LevelJourney";
import { RoleShowcase } from "@/components/home/RoleShowcase";
import { FeatureBento, FinalCta, Marquee, SectionHead } from "@/components/home/showcase";
import { Faq, RollingCountdown } from "@/components/home/interactive";
import { CountUp, Magnetic, Reveal, Tilt } from "@/components/home/motion";

export const dynamic = "force-dynamic";

const STEPS: Omit<JourneyStep, "when">[] = [
  { title: "Başvuru", text: "Üniversite e-postasıyla hesap açılır, e-Devlet transkripti yüklenir; sınıf ve GNO otomatik okunur.", points: ["Üniversite e-postası doğrulaması", "Transkriptten sınıf, GNO ve dersler", "Başvuru durumunu anlık takip"] },
  { title: "Seçim", text: "Organizatörler adayları bağımsız puanlar; GitHub, programlama dersleri ve GNO puanı otomatik hesaplanır.", points: ["Bağımsız organizatör puanları", "GitHub ve ders puanı otomatik", "Asil / yedek önerisi ve ilan"] },
  { title: "Eğitim kampı", text: "Takvimli oturumlar ve materyallerle jam öncesi hazırlık. Yoklama süreli QR kodla alınır.", points: ["Oturum takvimi ve materyaller", "QR ile yoklama, devam koşulu", "Eğitmen hakedişi otomatik"] },
  { title: "Game Jam", text: "Dengeli karma takımlar kurulur, tema açıklanır; oyunlar süre dolmadan sürüm olarak yüklenir.", points: ["Karma takımlar ve tema açılışı", "Sürümlü teslim ve geri sayım", "WebGL oyunlar tarayıcıda"] },
  { title: "Jüri ve belge", text: "Ağırlıklı kriterlerle jüri puanlaması, sonuç ilanı ve QR ile doğrulanabilir belgeler.", points: ["Ağırlıklı kriterlerle puanlama", "Halkın favorisi oylaması", "Doğrulanabilir katılım belgesi"] },
];
const LEVEL_OF: Record<string, number> = { APPLICATION: 0, SELECTION: 1, TRAINING: 2, JAM: 3, JUDGING: 4, COMPLETED: 5, ARCHIVED: 5 };
const PLATFORM_FAQ = [
  { q: "Takımları kim kuruyor?", a: "Organizatörler, programcı ve tasarımcı dağılımını gözeten otomatik dağıtımla karma takımlar kurar; takımlar arasındaki fark en fazla bir kişidir." },
  { q: "Oyunumu nasıl teslim ederim?", a: "Takım alanından oyununuzu sürüm olarak yüklersiniz. Jüriye sunulacak sürümü süre dolmadan kesinleştirirsiniz; WebGL / HTML5 oyunlar doğrudan tarayıcıda oynanır." },
  { q: "Belgemin gerçek olduğu nasıl doğrulanır?", a: "Her belgenin benzersiz bir kodu ve QR'ı vardır. Belge doğrulama sayfasından herkes kodu girerek belgenin geçerliliğini görebilir." },
];

type Ev = { applicationStart: Date; applicationEnd: Date; trainingStart: Date; trainingEnd: Date; jamStart: Date; jamEnd: Date; resultsAt: Date };
function stages(e: Ev) {
  return [
    { key: "APPLICATION", label: "Başvuru", from: e.applicationStart, to: e.applicationEnd },
    { key: "SELECTION", label: "Seçim", from: e.applicationEnd, to: e.trainingStart },
    { key: "TRAINING", label: "Eğitim", from: e.trainingStart, to: e.trainingEnd },
    { key: "JAM", label: "Jam", from: e.jamStart, to: e.jamEnd },
    { key: "JUDGING", label: "Sonuç", from: e.jamEnd, to: e.resultsAt },
  ];
}
const short = (d: Date) => fmtDate(d).replace(/ \d{4}$/, "");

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
  const faqs = featured ? await db.faq.findMany({ where: { eventId: featured.e.id }, orderBy: { order: "asc" }, take: 4 }) : [];
  const now = new Date();
  const level = featured ? LEVEL_OF[featured.phase] ?? -1 : -1;
  const applyOpen = featured?.phase === "APPLICATION";
  const applyHref = featured && applyOpen ? `/etkinlik/${featured.e.slug}/basvuru` : "#etkinlikler";
  const steps: JourneyStep[] = STEPS.map((s, i) => {
    if (!featured) return s;
    const st = stages(featured.e)[i];
    return { ...s, when: i === 1 || i === 4 ? short(st.from) : `${short(st.from)} – ${short(st.to)}` };
  });
  const faqItems = [...faqs.map((f) => ({ q: f.question, a: f.answer })), ...PLATFORM_FAQ].slice(0, 6);

  return (
    <>
      {/* ── Kahraman: başlık + öne çıkan etkinlik + jam stüdyosu tanıtımı ── */}
      <section className="hero relative isolate overflow-hidden border-b border-border">
        <div className="hero-bg" aria-hidden><span className="hero-orb o1" /><span className="hero-orb o2" /><span className="hero-orb o3" /></div>
        <div className="hero-content relative z-10 mx-auto grid w-full max-w-7xl content-start gap-10 px-4 pt-10 sm:px-6 lg:grid-cols-[1.12fr_0.88fr] lg:gap-14 lg:pt-16">
          <div className="flex flex-col">
            {featured && (
              <Link href={`/etkinlik/${featured.e.slug}`} className="hero-chip group w-fit">
                <span className="live-dot" aria-hidden />
                <span className="font-medium">{applyOpen ? "Başvurular açık" : PHASE_LABEL[featured.phase]}</span>
                <span className="text-muted">· {featured.e.name}</span>
                <ArrowRight className="nudge h-3.5 w-3.5 text-muted" aria-hidden />
              </Link>
            )}
            <h1 className="hero-title mt-6 text-[42px] font-semibold leading-[1.02] tracking-tight sm:text-[58px] lg:text-[64px]" aria-label="Fikirden oynanabilir oyuna, 48 saatte.">
              <span className="words" aria-hidden>
                {["Fikirden", "oynanabilir", "oyuna,"].map((w, i) => <span key={w}><span style={{ ["--i" as string]: i }}>{w}</span></span>)}
                <br />
                <span><span style={{ ["--i" as string]: 3 }} className="grad-text">48 saatte.</span></span>
              </span>
            </h1>
            <p className="hero-sub mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
              Balıkesir Üniversitesi Oyun Geliştirme Kampı ve Game Jam&apos;in tüm süreci tek platformda: başvuru ve şeffaf seçim, eğitim kampı ve yoklama, takım kurma, oyun teslimi, jüri ve doğrulanabilir belgeler.
            </p>
            <div className="hero-cta mt-8 flex flex-wrap items-center gap-3">
              <Magnetic>
                <Link href={applyHref} className="btn-primary btn-glow px-5 py-3 text-[15px]">{applyOpen ? "Başvuru yap" : "Etkinlikleri gör"} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </Magnetic>
              <Link href="#surec" className="btn-secondary px-5 py-3 text-[15px]">Nasıl işliyor?</Link>
              <Link href="/oyunlar" className="btn-ghost px-3 py-3 text-[15px]">Oyun galerisi <ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
            </div>
          </div>

          {featured ? <FeaturedPanel f={featured} now={now} /> : (
            <EmptyState title="Yayında etkinlik yok" description="Yeni etkinlik yayınlandığında takvimi burada görünecek." />
          )}
        </div>
        <div className="relative z-10 mx-auto mt-14 max-w-6xl px-4 pb-20 sm:px-6 lg:mt-20 lg:pb-28">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="eyebrow flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />48 saat, tek ekranda</div>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">Bir takımın tema açıklandığı andan teslime kadar geçen 48 saati izle: eskiz → prototip → oyun. Zaman çizelgesini sürükleyerek ileri geri sarabilirsin.</p>
            </div>
            <span className="hidden items-center gap-2 text-xs text-muted sm:inline-flex"><span className="h-2 w-2 rounded-full bg-[#f43f5e]" aria-hidden />Örnek proje · temsili</span>
          </div>
          <JamStudio />
        </div>
      </section>

      <Marquee words={["Unity", "Godot", "Pixel art", "Oyun tasarımı", "48 saat", "Takım ruhu", "WebGL", "Jüri", "Belge"]} />

      {/* ── Rakamlar ── */}
      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6" aria-label="Rakamlarla Game Jam">
        <ul className="grid grid-cols-2 gap-y-12 lg:grid-cols-4">
          {[
            { v: appCount, l: "Başvuru", c: "e-Devlet transkriptiyle" },
            { v: teamCount, l: "Takım", c: "dengeli karma kuruldu" },
            { v: gameCount, l: "Yayınlanan oyun", c: "tarayıcıda oynanabilir" },
            { v: events.length + archived, l: "Etkinlik", c: "arşivdekilerle birlikte" },
          ].map((s, i) => (
            <Reveal as="li" key={s.l} delay={i * 90} className={cn("px-2 sm:px-6", i > 0 && "lg:border-l lg:border-border", i % 2 === 1 && "border-l border-border lg:border-l")}>
              <div className="stat-num font-display text-[60px] font-semibold leading-none tracking-tight tabular-nums sm:text-[80px]"><CountUp value={s.v} pad={2} /></div>
              <p className="mt-4 text-[15px] font-semibold">{s.l}</p>
              <p className="mt-0.5 text-sm text-muted">{s.c}</p>
            </Reveal>
          ))}
        </ul>
      </section>

      <LevelJourney steps={steps} current={level} eventName={featured?.e.name} />

      {/* ── Roller ── */}
      <section className="mx-auto max-w-7xl px-4 pt-28 sm:px-6">
        <SectionHead eyebrow="Roller" title={<>Herkese kendi ekranı,<br className="hidden sm:block" /> tek bir platform.</>} text="Katılımcı, organizatör, eğitmen ve jüri yalnızca kendi işine odaklanır; yetkiler etkinlik bazında atanır." />
        <Reveal><RoleShowcase /></Reveal>
      </section>

      {/* ── Özellikler ── */}
      <section className="mx-auto max-w-7xl px-4 pt-28 sm:px-6">
        <SectionHead eyebrow="Özellikler" title="Kağıt, tablo ve e-posta zincirine son." text="Bir jam'i yönetmek için gereken her şey; hepsi otomatik, denetim kaydıyla ve güvenli." />
        <FeatureBento />
      </section>

      {/* ── Etkinlikler ── */}
      <section id="etkinlikler" className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-28 sm:px-6">
        <SectionHead eyebrow="Etkinlikler" title="Yayındaki etkinlikler" action={<Link href="/arsiv" className="btn-secondary btn-sm">Arşiv <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link>} />
        {withPhase.length === 0 ? (
          <EmptyState title="Şu anda yayında etkinlik yok" description="Yeni etkinlikler yayınlandığında burada görünecek." action={<Link href="/arsiv" className="btn-secondary btn-sm">Arşive git</Link>} />
        ) : (
          <ul className="space-y-3">
            {withPhase.map(({ e, phase }, i) => {
              const t = themes.get(e.id)!;
              return (
                <Reveal as="li" key={e.id} delay={i * 70}>
                  <Link href={`/etkinlik/${e.slug}`} className="event-row group relative grid items-center gap-4 overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:grid-cols-[76px_1fr_auto] sm:gap-7 sm:p-5" style={{ ["--ev" as string]: t.primaryColor }}>
                    <span className="event-bar absolute inset-y-0 left-0 w-1" style={{ background: t.primaryColor }} aria-hidden />
                    <div className="hidden h-[76px] w-[76px] flex-col justify-between rounded-xl p-2.5 text-white transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105 sm:flex" style={{ background: t.primaryColor }}>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] opacity-80">{fmtDate(e.jamStart).split(" ")[1]}</span>
                      <span className="font-display text-[28px] font-semibold leading-none">{e.jamStart.getDate()}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><PhaseBadge phase={phase} /><span className="font-mono text-xs text-muted">{e.year}</span></div>
                      <h3 className="mt-2 text-xl font-semibold transition-colors group-hover:text-brand">{e.name}</h3>
                      <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                        <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Jam {fmtDate(e.jamStart)} – {fmtDate(e.jamEnd)}</span>
                        <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden /> {e.location}</span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-2 text-sm font-medium">
                      {phase === "APPLICATION" ? "Başvuru açık" : "Detaylar"}
                      <span className="grid h-9 w-9 place-items-center rounded-full border border-border transition-all duration-300 group-hover:border-transparent group-hover:bg-fg group-hover:text-bg"><ArrowRight className="nudge h-4 w-4" aria-hidden /></span>
                    </span>
                  </Link>
                </Reveal>
              );
            })}
          </ul>
        )}
      </section>

      {/* ── Oyunlar ── */}
      {games.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-28 sm:px-6">
          <SectionHead eyebrow="Galeri" title="Jam'lerden çıkan oyunlar" text="Teslim edilen WebGL oyunlar doğrudan tarayıcıda oynanabilir." action={<Link href="/oyunlar" className="btn-secondary btn-sm">Tüm oyunlar <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link>} />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g, i) => (
              <Reveal key={g.id} delay={i * 90}>
                <Tilt>
                  <GameCard slug={g.slug} title={g.title} cover={g.coverUrl} genre={g.genre} engine={g.engine} team={g.team.name} eventName={g.event.name} awards={resultsVisible(g.event) ? g.awards.map((a) => a.name) : []} />
                </Tilt>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* ── SSS ── */}
      <section id="sss" className="mx-auto grid max-w-7xl scroll-mt-28 gap-10 px-4 pt-28 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <SectionHead eyebrow="SSS" title="Aklındaki sorular" text={featured ? `${featured.e.name} ve platform hakkında en çok sorulanlar.` : "Platform hakkında en çok sorulanlar."} />
        </div>
        <Reveal><Faq items={faqItems} /></Reveal>
      </section>

      <FinalCta applyHref={applyHref} applyOpen={applyOpen} />
    </>
  );
}

function FeaturedPanel({ f, now }: { f: { e: Ev & { name: string; slug: string; location: string }; phase: string }; now: Date }) {
  const st = stages(f.e);
  const next = f.phase === "APPLICATION" ? { at: f.e.applicationEnd, label: "Başvuruların kapanmasına" }
    : now < f.e.trainingStart ? { at: f.e.trainingStart, label: "Eğitim kampına" }
    : now < f.e.jamStart ? { at: f.e.jamStart, label: "Game Jam başlangıcına" }
    : now < f.e.jamEnd ? { at: f.e.jamEnd, label: "Teslim süresinin dolmasına" } : null;
  const cur = st.findIndex((s) => now >= s.from && now <= s.to);
  return (
    <aside className="hero-card self-start rounded-[22px] border border-border bg-surface/80 p-6 shadow-[0_30px_80px_-30px_rgb(15_23_42/0.35)] backdrop-blur-xl" aria-label="Öne çıkan etkinlik">
      <div className="flex items-center justify-between gap-3">
        <span className="eyebrow">Öne çıkan etkinlik</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success"><span className="live-dot" aria-hidden />{PHASE_LABEL[f.phase as keyof typeof PHASE_LABEL]}</span>
      </div>
      <h2 className="mt-4 font-display text-[28px] font-semibold leading-tight tracking-tight">{f.e.name}</h2>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden /> {f.e.location}</p>
      {next && next.at > now && <div className="mt-6"><RollingCountdown to={next.at.toISOString()} label={next.label} /></div>}
      <div className="mt-6">
        <div className="grid grid-cols-5 gap-1.5">
          {st.map((s, i) => {
            const state = now > s.to ? "done" : i === cur ? "now" : "next";
            return (
              <div key={s.key} className="min-w-0">
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                  {state !== "next" && <div className={cn("bar-fill h-full rounded-full", state === "done" ? "bg-fg/60" : "shimmer bg-brand")} style={{ animationDelay: `${300 + i * 120}ms`, width: state === "now" ? `${Math.max(8, Math.min(100, ((now.getTime() - s.from.getTime()) / Math.max(1, s.to.getTime() - s.from.getTime())) * 100))}%` : "100%" }} />}
                </div>
                <div className={cn("mt-2 truncate text-[11.5px]", state === "now" ? "font-semibold text-fg" : "text-muted")}>{s.label}</div>
                <div className="truncate font-mono text-[10.5px] text-muted/80">{short(s.from)}</div>
                {state === "now" && <span className="sr-only">(şu an)</span>}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-6 flex items-center gap-2 border-t border-border pt-5">
        {f.phase === "APPLICATION"
          ? <Link href={`/etkinlik/${f.e.slug}/basvuru`} className="btn-ink flex-1 py-2.5">Başvur <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          : <Link href={`/etkinlik/${f.e.slug}`} className="btn-ink flex-1 py-2.5">İncele <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
        <Link href={`/etkinlik/${f.e.slug}`} className="btn-secondary py-2.5">Etkinlik sayfası</Link>
      </div>
    </aside>
  );
}
