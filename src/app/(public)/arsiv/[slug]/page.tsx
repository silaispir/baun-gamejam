import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Gamepad2, Trophy, Users, FileText, Award as AwardIcon } from "lucide-react";
import { db } from "@/lib/db";
import { eventPhase, parseCfg, visibilityConfigSchema } from "@/lib/settings";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { ThemeScope } from "@/components/events/ThemeScope";
import { loadPeople, loadSponsors, loadTheme, mediaSrc } from "@/components/events/data";
import { ContactLine, EventHero, PeopleGroup, SectionTitle, SponsorGroups, Timeline } from "@/components/events/sections";
import { EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const e = await db.event.findUnique({ where: { slug }, select: { name: true, status: true } });
  return { title: e && e.status === "ARCHIVED" ? `${e.name} (Arşiv)` : "Arşiv" };
}

export default async function ArchiveEventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await db.event.findUnique({ where: { slug } });
  if (!event || event.status === "DRAFT") notFound();
  if (event.status === "PUBLISHED") redirect(`/etkinlik/${event.slug}`);

  const vis = parseCfg(visibilityConfigSchema, event.visibilityConfig);
  const [theme, people, sponsors, teams, sessions, games, awards, media, appCount, participantCount] = await Promise.all([
    loadTheme(event.id),
    loadPeople(event.id),
    vis.showSponsors ? loadSponsors(event.id) : [],
    db.team.findMany({
      where: { eventId: event.id }, orderBy: { name: "asc" },
      select: { id: true, name: true, members: { where: { leftAt: null }, select: { role: true, user: { select: { name: true } } }, orderBy: { joinedAt: "asc" } } },
    }),
    db.trainingSession.findMany({ where: { eventId: event.id }, orderBy: { startsAt: "asc" }, select: { id: true, title: true, startsAt: true } }),
    db.game.findMany({ where: { eventId: event.id, published: true }, orderBy: { title: "asc" }, select: { id: true, slug: true, title: true, genre: true, engine: true, team: { select: { name: true } } } }),
    db.award.findMany({ where: { eventId: event.id }, orderBy: [{ rank: "asc" }, { name: "asc" }], select: { id: true, name: true, rank: true, game: { select: { title: true, slug: true, published: true, team: { select: { name: true } } } } } }),
    db.mediaPost.findMany({ where: { eventId: event.id, visibility: "PUBLIC", status: "VISIBLE", mediaType: "IMAGE" }, orderBy: { createdAt: "desc" }, take: 24, select: { id: true, fileId: true, url: true, caption: true } }),
    db.application.count({ where: { eventId: event.id } }),
    db.eventRole.count({ where: { eventId: event.id, role: "PARTICIPANT", active: true } }),
  ]);
  const stats = [
    { l: "Başvuru", v: appCount }, { l: "Katılımcı", v: participantCount }, { l: "Takım", v: teams.length }, { l: "Oyun", v: games.length },
  ];
  const winners = awards.filter((a) => a.game);

  return (
    <ThemeScope theme={theme} className="min-h-screen">
      <div className="border-b border-border bg-surface-2 px-4 py-2 text-center text-xs text-muted">
        Bu sayfa kalıcı bir arşiv kaydıdır · <Link href="/arsiv" className="link">Tüm arşiv</Link>
      </div>
      <EventHero event={event} theme={theme} phase={eventPhase(event)} cta={
        <>
          <Link href={`/oyunlar?etkinlik=${event.slug}`} className="btn-primary px-6 py-3"><Gamepad2 className="h-4 w-4" aria-hidden /> Oyunlara göz at</Link>
          {event.resultsPublished && <Link href={`/etkinlik/${event.slug}/sonuclar`} className="btn-secondary px-6 py-3"><Trophy className="h-4 w-4" aria-hidden /> Sonuçlar</Link>}
        </>
      } />

      <div className="mx-auto max-w-5xl space-y-20 px-4 py-16 sm:px-6">
        <section>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map((s) => <div key={s.l} className="card p-4 text-center"><dt className="text-xs text-muted">{s.l}</dt><dd className="font-display text-3xl font-semibold">{s.v}</dd></div>)}
          </dl>
        </section>

        <section>
          <SectionTitle eyebrow="Hakkında" title="Etkinlik" />
          <p className="whitespace-pre-line leading-relaxed">{event.description}</p>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <span>Konum: <b className="text-fg">{event.location}</b></span>
            <span>Game Jam: <b className="text-fg">{fmtDate(event.jamStart)} – {fmtDate(event.jamEnd)}</b></span>
            <ContactLine contact={event.contact} />
          </div>
          {event.jamTheme && <div className="card mt-6 p-5"><div className="text-xs font-semibold uppercase tracking-wider text-brand">Yarışma teması</div><p className="mt-1 font-display text-2xl font-semibold">{event.jamTheme}</p></div>}
        </section>

        <section>
          <SectionTitle eyebrow="Takvim" title="Etkinlik süreci" />
          <Timeline e={event} />
        </section>

        {winners.length > 0 && (
          <section>
            <SectionTitle eyebrow="Ödüller" title="Kazananlar" />
            <ul className="grid gap-3 sm:grid-cols-2">
              {winners.map((a) => (
                <li key={a.id} className="card flex items-center gap-4 p-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><AwardIcon className="h-6 w-6" aria-hidden /></span>
                  <div className="min-w-0">
                    <div className="text-xs text-muted">{a.name}</div>
                    <div className="truncate font-semibold">{a.game!.published ? <Link href={`/oyun/${a.game!.slug}`} className="hover:text-brand">{a.game!.title}</Link> : a.game!.title}</div>
                    <div className="text-xs text-muted">{a.game!.team.name}</div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <SectionTitle eyebrow="Oyunlar" title="Yayınlanan oyunlar" />
          {games.length === 0 ? <EmptyState icon={<Gamepad2 className="h-5 w-5" />} title="Yayınlanmış oyun yok" /> : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {games.map((g) => (
                <li key={g.id}><Link href={`/oyun/${g.slug}`} className="card block p-4 transition hover:border-brand/50">
                  <div className="font-semibold">{g.title}</div><div className="text-xs text-muted">{g.team.name} · {g.genre} · {g.engine}</div>
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionTitle eyebrow="Takımlar" title="Takımlar ve üyeler" />
          {teams.length === 0 ? <EmptyState icon={<Users className="h-5 w-5" />} title="Takım kaydı yok" /> : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teams.map((t) => (
                <li key={t.id} className="card p-4">
                  <h3 className="font-semibold">{t.name}</h3>
                  <ul className="mt-2 space-y-1 text-sm text-muted">
                    {t.members.map((m, i) => <li key={i}>{m.user.name} <span className="text-xs">· {m.role === "DESIGNER" ? "Tasarımcı" : "Programcı"}</span></li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>

        {sessions.length > 0 && (
          <section>
            <SectionTitle eyebrow="Eğitim" title="Eğitim programı" />
            <ul className="card divide-y divide-border">
              {sessions.map((s) => <li key={s.id} className="flex items-center gap-3 px-5 py-3 text-sm"><FileText className="h-4 w-4 text-brand" aria-hidden /><span className="font-medium">{s.title}</span><span className="ml-auto text-muted">{fmtDateTime(s.startsAt)}</span></li>)}
            </ul>
          </section>
        )}

        <section className="space-y-8">
          <SectionTitle eyebrow="Ekip" title="Organizatörler, eğitmenler ve jüri" />
          {vis.showOrganizers && <PeopleGroup title="Organizatörler" names={people.organizers} />}
          {vis.showInstructors && <PeopleGroup title="Eğitmenler" names={people.instructors} />}
          {vis.showInstructors && <PeopleGroup title="Yardımcı eğitmenler" names={people.assistants} />}
          <PeopleGroup title="Jüri" names={people.jury} />
        </section>

        {vis.showSponsors && sponsors.length > 0 && (
          <section><SectionTitle eyebrow="Destekçiler" title="Sponsorlar" /><SponsorGroups groups={sponsors} /></section>
        )}

        {media.length > 0 && (
          <section>
            <SectionTitle eyebrow="Galeri" title="Etkinlikten kareler" />
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {media.map((m) => {
                const src = mediaSrc(m);
                return src ? (
                  <li key={m.id} className="card overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={m.caption || "Etkinlik fotoğrafı"} loading="lazy" className="aspect-square w-full object-cover" />
                  </li>
                ) : null;
              })}
            </ul>
          </section>
        )}
      </div>
    </ThemeScope>
  );
}
