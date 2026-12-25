import Link from "next/link";
import { db } from "@/lib/db";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { EmptyState, cn } from "@/components/ui";
import { PhaseBadge } from "@/components/events/sections";
import { loadTheme } from "@/components/events/data";
import { GameCard } from "@/components/games/GameCard";
import { resultsVisible } from "@/server/game-utils";
import { CampusHero } from "@/components/scene/Campus";
import { StageTrack, type Stage } from "@/components/home/StageTrack";
import { JamLab } from "@/components/home/JamLab";
import { Rooms } from "@/components/home/Rooms";
import { RoleShowcase } from "@/components/home/RoleShowcase";
import { Faq, RollingCountdown } from "@/components/home/interactive";

export const dynamic = "force-dynamic";

const STEPS: Omit<Stage, "when">[] = [
  { title: "Başvuru", text: "Üniversite e-postasıyla hesap açılır, e-Devlet transkripti yüklenir; sınıf ve GNO otomatik okunur.", points: ["Üniversite e-postası doğrulaması", "Transkriptten sınıf, GNO ve dersler", "Başvuru durumunu anlık takip"] },
  { title: "Seçim", text: "Organizatörler adayları bağımsız puanlar; GitHub, programlama dersleri ve GNO puanı otomatik hesaplanır.", points: ["Bağımsız organizatör puanları", "GitHub ve ders puanı otomatik", "Asil ve yedek önerisi, ilan"] },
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
const longDay = (d: Date) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long" }).format(d);
const clock = (d: Date) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" }).format(d).replace(":", ".");

export default async function HomePage() {
  const [events, gameCount, appCount, teamCount, games] = await Promise.all([
    db.event.findMany({ where: { status: "PUBLISHED" }, orderBy: { jamStart: "desc" } }),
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
  const others = withPhase.filter((x) => x.e.id !== featured?.e.id);
  const themes = new Map(await Promise.all(events.map(async (e) => [e.id, await loadTheme(e.id)] as const)));
  const faqs = featured ? await db.faq.findMany({ where: { eventId: featured.e.id }, orderBy: { order: "asc" }, take: 4 }) : [];
  const now = new Date();
  const level = featured ? LEVEL_OF[featured.phase] ?? -1 : -1;
  const applyOpen = featured?.phase === "APPLICATION";
  const steps: Stage[] = STEPS.map((s, i) => {
    if (!featured) return s;
    const st = stages(featured.e)[i]!;
    return { ...s, when: i === 1 || i === 4 ? short(st.from) : `${short(st.from)} – ${short(st.to)}` };
  });
  const faqItems = [...faqs.map((f) => ({ q: f.question, a: f.answer })), ...PLATFORM_FAQ].slice(0, 6);
  const cta = featured && (applyOpen
    ? { href: `/etkinlik/${featured.e.slug}/basvuru`, label: `${featured.e.name} başvurusu` }
    : { href: `/etkinlik/${featured.e.slug}`, label: `${featured.e.name} sayfası` });

  return (
    <>
      <CampusHero startsAt={featured?.e.jamStart.toISOString()} hours={featured ? Math.max(1, (featured.e.jamEnd.getTime() - featured.e.jamStart.getTime()) / 36e5) : 48}>
        <h1 className="max-w-[9ch] font-display text-[clamp(60px,min(9.6vw,17vh),150px)] leading-[0.8]">Işıklar 48 saat sönmüyor</h1>
        <p className="mt-6 max-w-[42ch] text-[18px] font-medium leading-relaxed">
          Balıkesir Üniversitesi Oyun Geliştirme Kampı ve Game Jam.
          {featured && now < featured.e.jamEnd && <> Tema {longDay(featured.e.jamStart)} {clock(featured.e.jamStart)}, teslim {longDay(featured.e.jamEnd)} {clock(featured.e.jamEnd)}. Arası takımınla geçer.</>}
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          {cta ? <Link href={cta.href} className="btn-primary px-6 py-3.5 text-[17px]">{cta.label}</Link> : <Link href="/arsiv" className="btn-primary px-6 py-3.5 text-[17px]">Geçmiş jam&apos;lere bak</Link>}
          <Link href="#jam-masasi" className="nav-link font-semibold">Küçük bir oyun yap</Link>
        </div>
      </CampusHero>

      <section id="etkinlikler" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-20 sm:px-6">
        <Head title="Yayındaki etkinlikler" action={<Link href="/arsiv" className="link">Geçmiş etkinlikler</Link>} />
        {!featured ? (
          <EmptyState title="Şu anda yayında etkinlik yok" description="Yeni etkinlik yayınlandığında takvimi burada görünür." action={<Link href="/arsiv" className="btn-secondary btn-sm">Arşive git</Link>} />
        ) : (
          <>
            <FeaturedPanel f={featured} now={now} />
            {others.length > 0 && (
              <ul className="mt-6 divide-y-2 divide-border border-y-2 border-border">
                {others.map(({ e, phase }) => (
                  <li key={e.id}>
                    <Link href={`/etkinlik/${e.slug}`} className="group flex flex-wrap items-center gap-x-6 gap-y-2 py-5">
                      <span className="h-10 w-3 shrink-0" style={{ background: themes.get(e.id)!.primaryColor }} aria-hidden />
                      <h3 className="min-w-0 flex-1 basis-56 font-display text-[30px] leading-none group-hover:underline group-hover:decoration-[3px] group-hover:underline-offset-4">{e.name}</h3>
                      <span className="text-[15px] text-muted">{fmtDate(e.jamStart)} – {fmtDate(e.jamEnd)}, {e.location}</span>
                      <PhaseBadge phase={phase} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section id="jam-masasi" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-28 sm:px-6">
        <Head title="Eskizden oyuna, sen yap" sub="Bölümü çiz, gri kutularla dene, sonra bitmiş oyunu oyna." />
        <JamLab />
      </section>

      <StageTrack stages={steps} current={level} eventName={featured?.e.name} />

      <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6">
        <Head title="Binanın içinde ne oluyor" sub="Bir odaya bas, ışığı yansın. Her oda platformun bir işini yapıyor." />
        <Rooms />
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-28 sm:px-6">
        <Head title="Herkes kendi ekranını görür" sub="Yetkiler etkinlik bazında verilir. Aynı kişi bir jam'de katılımcı, diğerinde jüri olabilir." />
        <RoleShowcase />
      </section>

      {games.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-28 sm:px-6">
          <Head title="Bu binadan çıkan oyunlar" sub={`Şimdiye kadar ${appCount} başvuru, ${teamCount} takım ve yayında ${gameCount} oyun. Hepsi tarayıcıda oynanır.`} action={<Link href="/oyunlar" className="btn-secondary">Tüm oyunlar</Link>} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => <GameCard key={g.id} slug={g.slug} title={g.title} cover={g.coverUrl} genre={g.genre} engine={g.engine} team={g.team.name} eventName={g.event.name} awards={resultsVisible(g.event) ? g.awards.map((a) => a.name) : []} />)}
          </div>
        </section>
      )}

      <section id="sss" className="mx-auto grid max-w-7xl scroll-mt-20 gap-x-14 px-4 pt-28 sm:px-6 lg:grid-cols-[0.7fr_1.3fr]">
        <Head title="Sorular" sub={featured ? `${featured.e.name} ve platform hakkında en çok sorulanlar.` : "Platform hakkında en çok sorulanlar."} />
        <Faq items={faqItems} />
      </section>
    </>
  );
}

function Head({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-9 flex flex-wrap self-start items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h2 className="max-w-[26ch] font-display text-[44px] leading-[0.95] sm:text-[64px]">{title}</h2>
        {sub && <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** Öne çıkan etkinlik: solda ne ve nerede, sağda sarı blokta sıradaki tarih; altta beş aşamanın takvimi. */
function FeaturedPanel({ f, now }: { f: { e: Ev & { name: string; slug: string; location: string }; phase: string }; now: Date }) {
  const st = stages(f.e);
  const next = f.phase === "APPLICATION" ? { at: f.e.applicationEnd, label: "Başvuruların kapanmasına" }
    : now < f.e.trainingStart ? { at: f.e.trainingStart, label: "Eğitim kampına" }
    : now < f.e.jamStart ? { at: f.e.jamStart, label: "Game Jam başlangıcına" }
    : now < f.e.jamEnd ? { at: f.e.jamEnd, label: "Teslim süresinin dolmasına" } : null;
  const cur = st.findIndex((s) => now >= s.from && now <= s.to);
  return (
    <article className="frame" aria-label="Öne çıkan etkinlik">
      <div className="grid lg:grid-cols-[1.35fr_1fr]">
        <div className="p-6 sm:p-9">
          <p className="flex items-center gap-2.5 text-[15px] font-semibold"><span className="live-dot" aria-hidden />{PHASE_LABEL[f.phase as keyof typeof PHASE_LABEL]}</p>
          <h3 className="mt-3 font-display text-[44px] leading-[0.92] sm:text-[60px]">{f.e.name}</h3>
          <p className="mt-3 text-[16px] text-muted">{f.e.location}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {f.phase === "APPLICATION" && <Link href={`/etkinlik/${f.e.slug}/basvuru`} className="btn-primary">Başvuru yap</Link>}
            <Link href={`/etkinlik/${f.e.slug}`} className={f.phase === "APPLICATION" ? "btn-secondary" : "btn-primary"}>Etkinlik sayfası</Link>
          </div>
        </div>
        <div className="flex flex-col justify-center border-t-4 border-night bg-lamp p-6 text-night dark:border-border sm:p-9 lg:border-l-4 lg:border-t-0">
          {next && next.at > now ? <RollingCountdown to={next.at.toISOString()} label={next.label} /> : (
            <p className="font-display text-[40px] leading-[0.95]">{now < f.e.resultsAt ? `Sonuçlar ${longDay(f.e.resultsAt)} günü açıklanır` : "Sonuçlar açıklandı"}</p>
          )}
        </div>
      </div>
      <ol className="grid grid-cols-5 border-t-4 border-night dark:border-border" aria-label="Etkinlik takvimi">
        {st.map((s, i) => {
          const state = now > s.to ? "done" : i === cur ? "now" : "next";
          return (
            <li key={s.key} className={cn("min-w-0 border-l-2 border-border px-2 py-3 first:border-l-0 sm:px-5 sm:py-4", state === "now" && "bg-lamp/30")} aria-current={state === "now" ? "step" : undefined}>
              <span className={cn("block truncate text-[13px] sm:text-[15.5px]", state === "now" ? "font-bold" : "font-medium", state === "done" && "text-muted")}>{s.label}</span>
              <span className="block truncate text-[13px] text-muted sm:text-[14px]">{state === "done" ? "bitti" : short(s.from)}</span>
            </li>
          );
        })}
      </ol>
    </article>
  );
}
