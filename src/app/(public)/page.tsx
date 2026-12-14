import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, FileText, Gamepad2, MapPin, Users } from "lucide-react";
import { db } from "@/lib/db";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { EmptyState, cn } from "@/components/ui";
import { PhaseBadge } from "@/components/events/sections";
import { loadTheme } from "@/components/events/data";
import { GameCard } from "@/components/games/GameCard";
import { resultsVisible } from "@/server/game-utils";
import { JamStudio } from "@/components/home/JamStudio";
import { ScrubText, StageTrack, WordsIn, type Stage } from "@/components/home/sketch";
import { JamWorld } from "@/components/home/JamWorld";
import { RoleShowcase } from "@/components/home/RoleShowcase";
import { FeatureBento, FinalCta } from "@/components/home/showcase";
import { Faq, RollingCountdown } from "@/components/home/interactive";
import { CountUp, Magnetic, Reveal, Tilt } from "@/components/home/motion";

export const dynamic = "force-dynamic";

const STEPS: Omit<Stage, "when">[] = [
  { title: "Başvuru", text: "Üniversite e-postasıyla hesap açılır, e-Devlet transkripti yüklenir; sınıf ve GNO otomatik okunur.", points: ["Üniversite e-postası doğrulaması", "Transkriptten sınıf, GNO ve dersler", "Başvuru durumunu anlık takip"] },
  { title: "Seçim", text: "Organizatörler adayları bağımsız puanlar; GitHub, programlama dersleri ve GNO puanı otomatik hesaplanır.", points: ["Bağımsız organizatör puanları", "GitHub ve ders puanı otomatik", "Asil / yedek önerisi ve ilan"] },
  { title: "Eğitim kampı", text: "Takvimli oturumlar ve materyallerle jam öncesi hazırlık. Yoklama süreli QR kodla alınır.", points: ["Oturum takvimi ve materyaller", "QR ile yoklama, devam koşulu", "Eğitmen hakedişi otomatik"] },
  { title: "Game Jam", text: "Dengeli karma takımlar kurulur, tema açıklanır; oyunlar süre dolmadan sürüm olarak yüklenir.", points: ["Karma takımlar ve tema açılışı", "Sürümlü teslim ve geri sayım", "WebGL oyunlar tarayıcıda"] },
  { title: "Jüri ve belge", text: "Ağırlıklı kriterlerle jüri puanlaması, sonuç ilanı ve QR ile doğrulanabilir belgeler.", points: ["Ağırlıklı kriterlerle puanlama", "Halkın favorisi oylaması", "Doğrulanabilir katılım belgesi"] },
];
const MARQUEE = ["Başvur", "Kampta öğren", "Takımını kur", "48 saat", "Oyununu yayınla", "Jüriye sun", "Belgeni al"];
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
  const steps: Stage[] = STEPS.map((s, i) => {
    if (!featured) return s;
    const st = stages(featured.e)[i];
    return { ...s, when: i === 1 || i === 4 ? short(st.from) : `${short(st.from)} – ${short(st.to)}` };
  });
  const faqItems = [...faqs.map((f) => ({ q: f.question, a: f.answer })), ...PLATFORM_FAQ].slice(0, 6);

  return (
    <>
      {/* ── Kahraman: dev başlık + 3B jam küpü ── */}
      <section className="relative overflow-hidden">
        <div className="relative mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:flex lg:min-h-[calc(100svh-150px)] lg:items-center lg:pt-6">
          <div className="pointer-events-none relative z-10 flex flex-col lg:w-[50%] [&_a]:pointer-events-auto">
            {featured && (
              <Link href={`/etkinlik/${featured.e.slug}`} className="hero-chip paper-card group w-fit !rounded-full !py-1.5">
                <span className="live-dot" aria-hidden />
                <span className="font-medium">{applyOpen ? "Başvurular açık" : PHASE_LABEL[featured.phase]}</span>
                <span className="text-muted">· {featured.e.name}</span>
                <ArrowRight className="nudge h-3.5 w-3.5 text-muted" aria-hidden />
              </Link>
            )}
            <WordsIn as="h1" now delay={0.1} text="Fikirden oynanabilir oyuna, [[48 saatte.]]" className="mt-7 max-w-[13ch] font-display text-[42px] font-semibold leading-[1] tracking-[-0.04em] sm:text-[60px] lg:text-[76px]" />
            <p className="hero-sub mt-7 max-w-xl text-[17px] leading-relaxed text-muted">
              Balıkesir Üniversitesi Oyun Geliştirme Kampı ve Game Jam&apos;in bütün süreci tek platformda: başvuru ve şeffaf seçim, eğitim kampı ve yoklama, takım kurma, oyun teslimi, jüri ve doğrulanabilir belgeler.
            </p>
            <div className="hero-cta mt-9 flex flex-wrap items-center gap-3">
              <Magnetic>
                <Link href={applyHref} className="btn-ink pill-btn px-6 py-3.5 text-[15px]">{applyOpen ? "Başvuru yap" : "Etkinlikleri gör"} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </Magnetic>
              <Link href="#surec" className="btn-secondary pill-btn px-6 py-3.5 text-[15px]">Nasıl işliyor?</Link>
              <Link href="/oyunlar" className="btn-ghost pill-btn px-4 py-3.5 text-[15px]">Oyun galerisi <ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
            </div>
          </div>
          <JamWorld className="mt-6 lg:absolute lg:inset-y-0 lg:left-[46%] lg:right-0 lg:mt-0" />
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
          {featured ? <FeaturedPanel f={featured} now={now} /> : (
            <EmptyState title="Yayında etkinlik yok" description="Yeni etkinlik yayınlandığında takvimi burada görünecek." />
          )}
        </div>
      </section>

      <div aria-hidden><div className="marquee">
        <div className="marquee-track font-display text-[20px] font-semibold tracking-[-0.01em] sm:text-[26px]">
          {[0, 1].map((k) => <ul key={k}>{MARQUEE.map((m) => <li key={m}>{m}</li>)}</ul>)}
        </div>
      </div></div>

      {/* ── Manifesto + rakamlar ── */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28" aria-label="Platform özeti">
        <ScrubText className="max-w-5xl font-display text-[21px] font-semibold leading-[1.32] tracking-[-0.02em] sm:text-[27px] lg:text-[33px]"
          text="Kâğıt form, tablo ve e-posta zinciri yok. [[Transkript]] kendiliğinden okunur, seçim şeffaf puanlanır, kampta yoklama [[QR kodla]] alınır, takımlar dengeli kurulur, oyunlar tarayıcıda oynanır ve her belge [[doğrulanabilir.]]" />
        <ul className="paper-card mt-14 grid overflow-hidden sm:grid-cols-2 lg:grid-cols-4" aria-label="Rakamlarla platform">
          {[
            { icon: FileText, v: appCount, l: "Başvuru", c: "e-Devlet transkriptiyle değerlendirildi" },
            { icon: Users, v: teamCount, l: "Takım", c: "dengeli ve karma kuruldu" },
            { icon: Gamepad2, v: gameCount, l: "Yayınlanan oyun", c: "tarayıcıda oynanabilir" },
            { icon: CalendarDays, v: events.length + archived, l: "Etkinlik", c: "arşivdekilerle birlikte" },
          ].map(({ icon: Icon, v, l, c }, i) => (
            <Reveal as="li" key={l} delay={i * 80} className="stat-cell p-6 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] font-semibold">{l}</span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-[rgb(var(--coral)/0.12)] text-[rgb(var(--coral-deep))]" aria-hidden><Icon className="h-4 w-4" /></span>
              </div>
              <div className="mt-5 font-display text-[54px] font-semibold leading-none tracking-[-0.03em] tabular-nums sm:text-[64px]"><CountUp value={v} /></div>
              <p className="mt-3 text-[13.5px] text-muted">{c}</p>
            </Reveal>
          ))}
        </ul>
      </section>

      <StageTrack stages={steps} current={level} eventName={featured?.e.name} />

      {/* ── Jam stüdyosu ── */}
      <section className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
        <Head text="Bir takımın [[48 saati]], tek ekranda." sub="Tema açıklandığı andan teslime kadar: eskiz → prototip → oyun. Zaman çizelgesini sürükleyerek ileri geri sarabilirsin. Örnek proje temsilidir." />
        <JamStudio />
      </section>

      {/* ── Roller ── */}
      <section className="mx-auto max-w-7xl px-4 pt-32 sm:px-6">
        <Head text="Herkese [[kendi ekranı]], tek bir platform." sub="Katılımcı, organizatör, eğitmen ve jüri yalnızca kendi işine odaklanır; yetkiler etkinlik bazında atanır." />
        <Reveal><RoleShowcase /></Reveal>
      </section>

      {/* ── Özellikler ── */}
      <section className="mx-auto max-w-7xl px-4 pt-32 sm:px-6">
        <Head text="Bir jam'i yönetmek için [[gereken her şey]]." sub="Hepsi otomatik, denetim kaydıyla ve güvenli." />
        <FeatureBento />
      </section>

      {/* ── Etkinlikler ── */}
      <section id="etkinlikler" className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-32 sm:px-6">
        <Head text="Yayındaki [[etkinlikler]]" action={<Link href="/arsiv" className="btn-secondary pill-btn btn-sm px-4 py-2">Arşiv <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link>} />
        {withPhase.length === 0 ? (
          <EmptyState title="Şu anda yayında etkinlik yok" description="Yeni etkinlikler yayınlandığında burada görünecek." action={<Link href="/arsiv" className="btn-secondary btn-sm">Arşive git</Link>} />
        ) : (
          <ul className="space-y-3">
            {withPhase.map(({ e, phase }, i) => {
              const t = themes.get(e.id)!;
              return (
                <Reveal as="li" key={e.id} delay={i * 70}>
                  <Link href={`/etkinlik/${e.slug}`} className="event-row paper-card group relative grid items-center gap-4 overflow-hidden p-4 sm:grid-cols-[76px_1fr_auto] sm:gap-7 sm:p-5" style={{ ["--ev" as string]: t.primaryColor }}>
                    <div className="hidden h-[76px] w-[76px] flex-col justify-between rounded-2xl p-2.5 text-white transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105 sm:flex" style={{ background: t.primaryColor }}>
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] opacity-80">{fmtDate(e.jamStart).split(" ")[1]}</span>
                      <span className="font-display text-[28px] font-semibold leading-none">{e.jamStart.getDate()}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><PhaseBadge phase={phase} /><span className="font-mono text-xs text-muted">{e.year}</span></div>
                      <h3 className="mt-2 text-xl font-semibold">{e.name}</h3>
                      <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                        <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Jam {fmtDate(e.jamStart)} – {fmtDate(e.jamEnd)}</span>
                        <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden /> {e.location}</span>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-2 text-sm font-medium">
                      {phase === "APPLICATION" ? "Başvuru açık" : "Detaylar"}
                      <span className="grid h-10 w-10 place-items-center rounded-full border border-fg/15 transition-all duration-300 group-hover:border-transparent group-hover:bg-[rgb(var(--coral))] group-hover:text-[rgb(var(--mark-ink))]"><ArrowRight className="nudge h-4 w-4" aria-hidden /></span>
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
        <section className="mx-auto max-w-7xl px-4 pt-32 sm:px-6">
          <Head text="Jam'lerden çıkan [[oyunlar]]" sub="Teslim edilen WebGL oyunlar doğrudan tarayıcıda oynanabilir." action={<Link href="/oyunlar" className="btn-secondary pill-btn btn-sm px-4 py-2">Tüm oyunlar <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></Link>} />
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
      <section id="sss" className="mx-auto grid max-w-7xl scroll-mt-28 gap-10 px-4 pt-32 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <Head text="Aklındaki [[sorular]]" sub={featured ? `${featured.e.name} ve platform hakkında en çok sorulanlar.` : "Platform hakkında en çok sorulanlar."} />
        </div>
        <Reveal><Faq items={faqItems} /></Reveal>
      </section>

      <FinalCta applyHref={applyHref} applyOpen={applyOpen} />
    </>
  );
}

/** Bölüm başlığı: kelime kelime yükselen başlık + açıklama + isteğe bağlı eylem. */
function Head({ text, sub, action }: { text: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-3xl">
        <WordsIn text={text} className="font-display text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[40px]" />
        {sub && <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {action}
    </div>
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
    <aside className="hero-card paper-card grid gap-7 p-6 sm:p-7 lg:grid-cols-[1fr_auto_1.1fr] lg:items-center lg:gap-10" aria-label="Öne çıkan etkinlik">
      <div className="min-w-0">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success"><span className="live-dot" aria-hidden />{PHASE_LABEL[f.phase as keyof typeof PHASE_LABEL]}</span>
        <h2 className="mt-3 font-display text-[28px] font-semibold leading-tight tracking-tight">{f.e.name}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden /> {f.e.location}</p>
      </div>
      {next && next.at > now ? <div className="lg:w-[340px]"><RollingCountdown to={next.at.toISOString()} label={next.label} /></div> : <div className="hidden lg:block" />}
      <div>
        <div className="grid grid-cols-5 gap-1.5">
          {st.map((s, i) => {
            const state = now > s.to ? "done" : i === cur ? "now" : "next";
            return (
              <div key={s.key} className="min-w-0">
                <div className="h-1.5 overflow-hidden rounded-full bg-fg/10">
                  {state !== "next" && <div className={cn("bar-fill h-full rounded-full", state === "done" ? "bg-fg/60" : "shimmer bg-[rgb(var(--coral))]")} style={{ animationDelay: `${300 + i * 120}ms`, width: state === "now" ? `${Math.max(8, Math.min(100, ((now.getTime() - s.from.getTime()) / Math.max(1, s.to.getTime() - s.from.getTime())) * 100))}%` : "100%" }} />}
                </div>
                <div className={cn("mt-2 truncate text-[11.5px]", state === "now" ? "font-semibold text-fg" : "text-muted")}>{s.label}</div>
                <div className="truncate font-mono text-[10.5px] text-muted/80">{short(s.from)}</div>
                {state === "now" && <span className="sr-only">(şu an)</span>}
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex items-center gap-2">
          {f.phase === "APPLICATION"
            ? <Link href={`/etkinlik/${f.e.slug}/basvuru`} className="btn-ink pill-btn flex-1 py-2.5">Başvur <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            : <Link href={`/etkinlik/${f.e.slug}`} className="btn-ink pill-btn flex-1 py-2.5">İncele <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
          <Link href={`/etkinlik/${f.e.slug}`} className="btn-secondary pill-btn py-2.5">Etkinlik sayfası</Link>
        </div>
      </div>
    </aside>
  );
}
