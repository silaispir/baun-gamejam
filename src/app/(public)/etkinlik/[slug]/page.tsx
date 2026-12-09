import Link from "next/link";
import { Reveal } from "@/components/home/motion";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Eye, Gamepad2, Trophy, Send } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { eventPhase, parseCfg, visibilityConfigSchema } from "@/lib/settings";
import { fmtDateTime } from "@/lib/format";
import { ThemeScope } from "@/components/events/ThemeScope";
import { canManage, loadPeople, loadSponsors, loadTheme, nextMilestone } from "@/components/events/data";
import { ContactLine, EventHero, FaqList, PeopleGroup, SectionTitle, SponsorGroups, Timeline } from "@/components/events/sections";

export const dynamic = "force-dynamic";
type SP = { onizleme?: string; tema?: string };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const e = await db.event.findUnique({ where: { slug }, select: { name: true, description: true, status: true } });
  if (!e || e.status === "DRAFT") return { title: "Etkinlik" };
  return { title: e.name, description: e.description.slice(0, 160) };
}

export default async function EventPublicPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const event = await db.event.findUnique({ where: { slug } });
  if (!event) notFound();
  if (event.status === "ARCHIVED") redirect(`/arsiv/${event.slug}`);

  const user = await getCurrentUser();
  const manager = canManage(user, event.id);
  const preview = event.status === "DRAFT";
  if (preview && !(sp.onizleme === "1" && manager)) notFound();

  // Tema önizlemesi yalnızca organizatör/admin için (yayın öncesi versiyon kontrolü)
  const theme = await loadTheme(event.id, manager ? sp.tema : null);
  const vis = parseCfg(visibilityConfigSchema, event.visibilityConfig);
  const phase = eventPhase(event);
  const [faqs, people, sponsors, taken] = await Promise.all([
    vis.showFaq ? db.faq.findMany({ where: { eventId: event.id }, orderBy: [{ order: "asc" }, { id: "asc" }] }) : [],
    loadPeople(event.id),
    vis.showSponsors ? loadSponsors(event.id) : [],
    db.eventRole.count({ where: { eventId: event.id, role: "PARTICIPANT", active: true } }),
  ]);
  const next = nextMilestone(event);
  const now = new Date();
  const applicationOpen = !preview && now >= event.applicationStart && now <= event.applicationEnd;
  const jamStarted = now >= event.jamStart;

  const cta = (
    <>
      {applicationOpen && <Link href={`/etkinlik/${event.slug}/basvuru`} className="btn-primary px-6 py-3"><Send className="h-4 w-4" aria-hidden /> Başvur</Link>}
      {jamStarted && <Link href={`/oyunlar?etkinlik=${event.slug}`} className="btn-secondary px-6 py-3"><Gamepad2 className="h-4 w-4" aria-hidden /> Oyunlar</Link>}
      {event.resultsPublished && <Link href={`/etkinlik/${event.slug}/sonuclar`} className="btn-secondary px-6 py-3"><Trophy className="h-4 w-4" aria-hidden /> Sonuçlar</Link>}
    </>
  );

  return (
    <ThemeScope theme={theme} className="min-h-screen">
      {preview && (
        <div className="sticky top-16 z-30 flex items-center justify-center gap-2 bg-warning px-4 py-2 text-sm font-semibold text-black">
          <Eye className="h-4 w-4" aria-hidden /> Önizleme — bu etkinlik henüz yayınlanmadı{theme.version ? ` · tema v${theme.version}` : ""}
        </div>
      )}
      {!preview && sp.tema && manager && (
        <div className="bg-brand px-4 py-2 text-center text-sm font-semibold text-brand-fg">Tema önizlemesi: versiyon {theme.version} (yalnızca siz görüyorsunuz)</div>
      )}
      <EventHero event={event} theme={theme} phase={phase} cta={cta}
        showCountdown={vis.showCountdown} nextAt={next?.at} nextLabel={next?.label} />

      <div className="mx-auto max-w-5xl space-y-20 px-4 py-16 sm:px-6">
        <Reveal as="section" labelledBy="hakkinda">
          <SectionTitle id="hakkinda" eyebrow="Hakkında" title="Etkinlik hakkında" />
          <p className="whitespace-pre-line text-base leading-relaxed">{event.description}</p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <span>Konum: <b className="text-fg">{event.location}</b></span>
            <ContactLine contact={event.contact} />
          </div>
        </Reveal>

        <Reveal as="section" labelledBy="takvim">
          <SectionTitle id="takvim" eyebrow="Takvim" title="Aşamalar ve takvim" />
          <div className="grid gap-8 md:grid-cols-[1.4fr_1fr]">
            <Timeline e={event} />
            <div className="card h-fit p-5">
              <h3 className="font-semibold">Kontenjan</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-muted">Programcı</dt><dd className="font-semibold">{event.programmerQuota}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Tasarımcı</dt><dd className="font-semibold">{event.designerQuota}</dd></div>
                <div className="flex justify-between border-t border-border pt-2"><dt className="text-muted">Onaylı katılımcı</dt><dd className="font-semibold">{taken}</dd></div>
              </dl>
              {next && <p className="mt-4 border-t border-border pt-3 text-xs text-muted">Sıradaki: <b className="text-fg">{next.label}</b> · {fmtDateTime(next.at)}</p>}
            </div>
          </div>
        </Reveal>

        {event.rules.trim() && (
          <Reveal as="section" labelledBy="kurallar">
            <SectionTitle id="kurallar" eyebrow="Kurallar" title="Katılım kuralları" />
            <div className="card whitespace-pre-line p-5 text-sm leading-relaxed">{event.rules}</div>
          </Reveal>
        )}

        {((vis.showOrganizers && people.organizers.length > 0) || (vis.showInstructors && (people.instructors.length > 0 || people.assistants.length > 0))) && (
          <Reveal as="section" labelledBy="ekip" className="space-y-8">
            <SectionTitle id="ekip" eyebrow="Ekip" title="Organizatörler ve eğitmenler" />
            {vis.showOrganizers && <PeopleGroup title="Organizatörler" names={people.organizers} />}
            {vis.showInstructors && <PeopleGroup title="Eğitmenler" names={people.instructors} />}
            {vis.showInstructors && <PeopleGroup title="Yardımcı eğitmenler" names={people.assistants} />}
          </Reveal>
        )}

        {vis.showSponsors && sponsors.length > 0 && (
          <Reveal as="section" labelledBy="sponsorlar">
            <SectionTitle id="sponsorlar" eyebrow="Destekçiler" title="Sponsorlar" />
            <SponsorGroups groups={sponsors} />
          </Reveal>
        )}

        {vis.showFaq && faqs.length > 0 && (
          <Reveal as="section" labelledBy="sss">
            <SectionTitle id="sss" eyebrow="SSS" title="Sık sorulan sorular" />
            <FaqList items={faqs} />
          </Reveal>
        )}
      </div>
    </ThemeScope>
  );
}
