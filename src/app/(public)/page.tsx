import Link from "next/link";
import { ArrowRight, CalendarDays, Gamepad2, GraduationCap, MapPin, Send, Trophy, Users, Archive } from "lucide-react";
import { db } from "@/lib/db";
import { eventPhase } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { EmptyState } from "@/components/ui";
import { Countdown } from "@/components/ui/client";
import { PhaseBadge } from "@/components/events/sections";
import { loadTheme } from "@/components/events/data";
import { safeAssetUrl } from "@/components/events/theme";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: Send, title: "Başvur", text: "Üniversite e-postanla hesap aç, başvuru formunu ve transkriptini yükle." },
  { icon: Users, title: "Seçil", text: "Başvurular şeffaf ölçütlerle puanlanır; kabul edilirsen bağlantıyla katılımını onaylarsın." },
  { icon: GraduationCap, title: "Öğren", text: "Eğitim kampında oyun geliştirmenin temellerini deneyimli eğitmenlerden öğren, yoklamayı QR ile ver." },
  { icon: Gamepad2, title: "Oyun yap", text: "Takımlar kurulur, jam teması açıklanır ve süre dolmadan oyununu teslim edersin." },
  { icon: Trophy, title: "Kazan", text: "Jüri değerlendirir, sonuçlar ilan edilir; belgeni doğrulanabilir şekilde indirirsin." },
];

export default async function HomePage() {
  const [events, archived, gameCount] = await Promise.all([
    db.event.findMany({ where: { status: "PUBLISHED" }, orderBy: { jamStart: "desc" } }),
    db.event.count({ where: { status: "ARCHIVED" } }),
    db.game.count({ where: { published: true } }),
  ]);
  const withPhase = events.map((e) => ({ e, phase: eventPhase(e) }));
  const featured = withPhase.find((x) => x.phase === "APPLICATION") ?? withPhase.find((x) => x.phase !== "COMPLETED") ?? null;
  const themes = new Map(await Promise.all(events.map(async (e) => [e.id, await loadTheme(e.id)] as const)));

  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-border">
        <div className="grid-bg absolute inset-0 -z-10" aria-hidden />
        <div className="glow absolute inset-0 -z-10" aria-hidden />
        <div className="mx-auto max-w-5xl px-4 py-20 text-center sm:px-6 sm:py-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand">
            <Gamepad2 className="h-3.5 w-3.5" aria-hidden /> Balıkesir Üniversitesi
          </span>
          <h1 className="pixel-text mt-6 text-4xl font-bold leading-[1.05] sm:text-6xl lg:text-7xl">
            Oyun geliştirme kampı <span className="bg-gradient-to-r from-brand to-accent bg-clip-text text-transparent">ve Game Jam</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-muted sm:text-lg">
            Başvurudan sertifikaya tüm süreç tek platformda: eğitim kampında öğren, takımını kur, oyununu yap, jüri karşısına çık.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {featured && featured.phase === "APPLICATION" ? (
              <Link href={`/etkinlik/${featured.e.slug}/basvuru`} className="btn-primary px-6 py-3">Hemen başvur <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            ) : (
              <Link href="#etkinlikler" className="btn-primary px-6 py-3">Etkinlikleri gör <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            )}
            <Link href="/arsiv" className="btn-secondary px-6 py-3"><Archive className="h-4 w-4" aria-hidden /> Geçmiş etkinlikler</Link>
          </div>
          {featured && featured.phase === "APPLICATION" && (
            <div className="mt-10 flex justify-center">
              <Countdown to={featured.e.applicationEnd.toISOString()} label={`${featured.e.name} · başvuruların kapanmasına`} />
            </div>
          )}
          <dl className="mx-auto mt-12 grid max-w-xl grid-cols-3 gap-4 text-center">
            {[{ v: events.length, l: "Yayındaki etkinlik" }, { v: archived, l: "Arşivlenen etkinlik" }, { v: gameCount, l: "Yayınlanan oyun" }].map((s) => (
              <div key={s.l} className="card p-4"><dt className="text-xs text-muted">{s.l}</dt><dd className="font-display text-3xl font-bold">{s.v}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section id="etkinlikler" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-20 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-brand">Etkinlikler</div>
            <h2 className="text-2xl font-bold sm:text-3xl">Yayındaki etkinlikler</h2>
          </div>
          <Link href="/arsiv" className="link inline-flex items-center gap-1 text-sm">Arşivi incele <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
        </div>
        {withPhase.length === 0 ? (
          <EmptyState title="Şu anda yayında etkinlik yok" description="Yeni etkinlikler yayınlandığında burada görünecek. Geçmiş etkinlikler için arşive göz atabilirsiniz." action={<Link href="/arsiv" className="btn-secondary btn-sm">Arşive git</Link>} />
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {withPhase.map(({ e, phase }) => {
              const t = themes.get(e.id)!;
              const cover = safeAssetUrl(t.coverUrl);
              return (
                <li key={e.id}>
                  <Link href={`/etkinlik/${e.slug}`} className="card group flex h-full flex-col overflow-hidden transition hover:-translate-y-1 hover:border-brand/50">
                    <div className="relative h-36" style={{ background: `linear-gradient(135deg, ${t.primaryColor}, ${t.accentColor})` }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" aria-hidden />
                      <div className="absolute left-4 top-4"><PhaseBadge phase={phase} /></div>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <h3 className="text-lg font-bold group-hover:text-brand">{e.name}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-muted">{e.description}</p>
                      <div className="mt-auto space-y-1 pt-4 text-xs text-muted">
                        <div className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Jam: {fmtDate(e.jamStart)}</div>
                        <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden /> {e.location}</div>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="nasil-calisir" className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-24 sm:px-6">
        <div className="mb-8">
          <div className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-brand">Nasıl çalışır</div>
          <h2 className="text-2xl font-bold sm:text-3xl">Beş adımda Game Jam</h2>
        </div>
        <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card relative p-5">
              <span className="absolute right-4 top-3 font-display text-4xl font-bold text-border">{i + 1}</span>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand"><s.icon className="h-5 w-5" aria-hidden /></span>
              <h3 className="mt-4 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
