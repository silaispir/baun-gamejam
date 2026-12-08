import Link from "next/link";
import { AlertTriangle, CheckCircle2, MailWarning, ArrowRight, CalendarDays, Megaphone } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/constants";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { expireInvitations } from "@/server/invitations";

export const metadata = { title: "Panel" };
export const dynamic = "force-dynamic";

export default async function PanelHome({ searchParams }: { searchParams: Promise<{ sifre?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const now = new Date();

  // Kendi başvurularımın etkinliklerinde süresi dolan davetleri işle
  const myApps = await db.application.findMany({ where: { userId: user.id }, select: { id: true, eventId: true, status: true } });
  for (const eid of new Set(myApps.map((a) => a.eventId))) await expireInvitations(eid).catch(() => 0);

  const roleEventIds = [...new Set(user.eventRoles.map((r) => r.eventId))];
  const [events, pending, openEvents] = await Promise.all([
    db.event.findMany({ where: { id: { in: roleEventIds } }, orderBy: { jamStart: "desc" } }),
    db.invitation.findMany({ where: { status: "PENDING", deadline: { gt: now }, application: { userId: user.id, status: "ACCEPTED" } }, include: { application: { include: { event: { select: { name: true } } } } } }),
    db.event.findMany({ where: { status: "PUBLISHED", applicationStart: { lte: now }, applicationEnd: { gte: now } }, orderBy: { applicationEnd: "asc" } }),
  ]);
  const applied = new Set(myApps.map((a) => a.eventId));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={`Hoş geldin, ${user.name.split(" ")[0]}`} description="Başvurularını, etkinliklerini ve duyuruları buradan takip edebilirsin." />

      <div className="space-y-3">
        {sp.sifre && (
          <p role="status" className="flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 px-4 py-3 text-sm text-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Şifreniz başarıyla güncellendi.
          </p>
        )}
        {!user.emailVerifiedAt && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
            <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="font-semibold text-warning">E-posta adresiniz doğrulanmamış</p>
              <p className="text-muted"><strong>{user.email}</strong> adresine gönderilen bağlantıya tıklayarak doğrulayın. Doğrulanmadan etkinliklere başvuru yapılamaz.</p>
            </div>
          </div>
        )}
        {pending.map((inv) => (
          <div key={inv.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{inv.application.event.name} — başvurunuz kabul edildi!</p>
              <p className="text-muted">Katılımınızı <strong>{fmtDateTime(inv.deadline)}</strong> tarihine kadar onaylamazsanız hakkınız sona erer.</p>
            </div>
            <Link href="/panel/basvurularim" className="btn-primary btn-sm">Katılımı onayla <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Etkinliklerim</h2>
        {events.length === 0 ? (
          <EmptyState title="Henüz bir etkinlikte rolün yok" description="Bir etkinliğe başvurup kabul edildiğinde ve katılımını onayladığında etkinlik çalışma alanın burada görünür." icon={<CalendarDays className="h-5 w-5" />} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {events.map((e) => {
              const roles = user.eventRoles.filter((r) => r.eventId === e.id).map((r) => r.role);
              return (
                <Link key={e.id} href={`/panel/e/${e.id}`} className="card group p-5 transition hover:border-brand/40 hover:shadow-lg">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold group-hover:text-brand">{e.name}</h3>
                    <Badge tone="brand">{PHASE_LABEL[eventPhase(e)]}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">{fmtDate(e.jamStart)} – {fmtDate(e.jamEnd)} · {e.location}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">{roles.map((r) => <Badge key={r}>{ROLE_LABEL[r] ?? r}</Badge>)}</div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-8">
        <Card>
          <CardHeader title="Başvuruya açık etkinlikler" icon={<Megaphone className="h-4 w-4" />} />
          <CardBody>
            {openEvents.length === 0 ? (
              <p className="text-sm text-muted">Şu anda başvuruya açık etkinlik bulunmuyor.</p>
            ) : (
              <ul className="divide-y divide-border">
                {openEvents.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="font-medium">{e.name}</p>
                      <p className="text-xs text-muted">Son başvuru: {fmtDateTime(e.applicationEnd)}</p>
                    </div>
                    {applied.has(e.id)
                      ? <Link href="/panel/basvurularim" className="btn-secondary btn-sm">Başvurun alındı · Takip et</Link>
                      : <Link href={`/etkinlik/${e.slug}/basvuru`} className="btn-primary btn-sm">Başvur</Link>}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </section>
    </div>
  );
}
