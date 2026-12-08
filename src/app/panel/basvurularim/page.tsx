import Link from "next/link";
import { CheckCircle2, FileText, Pencil, Clock } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL, CATEGORY_LABEL, INVITE_STATUS_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card, CardBody, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/ui/client";
import { confirmParticipation, declineInvitation } from "@/server/applications";
import { expireInvitations } from "@/server/invitations";

export const metadata = { title: "Başvurularım" };
export const dynamic = "force-dynamic";

const RESULT_TEXT: Record<string, string> = {
  SUBMITTED: "Başvurunuz alındı ve değerlendirme sırasında. Sonuç açıklandığında e-posta ve bildirim alacaksınız.",
  WAITLIST: "Yedek listesindesiniz. Boş kontenjan oluşursa size e-posta ile bildirilecek.",
  REJECTED: "Bu dönem başvurunuz kabul edilemedi. Gelecek etkinliklere yeniden başvurabilirsiniz.",
  WITHDRAWN: "Başvurunuz geri çekildi veya katılım onay süresi doldu.",
};

export default async function MyApplicationsPage({ searchParams }: { searchParams: Promise<{ yeni?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const first = await db.application.findMany({ where: { userId: user.id }, select: { eventId: true } });
  for (const eid of new Set(first.map((a) => a.eventId))) await expireInvitations(eid).catch(() => 0);
  const apps = await db.application.findMany({
    where: { userId: user.id }, orderBy: { createdAt: "desc" },
    include: { event: true, invitation: true, faculty: { select: { name: true } }, department: { select: { name: true } } },
  });
  const now = new Date();

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Başvurularım" description="Başvurularının durumunu, sonuçları ve katılım davetlerini buradan takip et." />
      {sp.yeni && (
        <p role="status" className="mb-6 flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 px-4 py-3 text-sm text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Başvurunuz alındı. Onay e-postası adresinize gönderildi.
        </p>
      )}
      {apps.length === 0 ? (
        <EmptyState title="Henüz başvurun yok" description="Başvuruya açık etkinlikleri panel ana sayfasında bulabilirsin." icon={<FileText className="h-5 w-5" />} action={<Link href="/panel" className="btn-primary btn-sm">Panele git</Link>} />
      ) : (
        <div className="space-y-5">
          {apps.map((a) => {
            const editable = a.status === "SUBMITTED" && a.event.status === "PUBLISHED" && now >= a.event.applicationStart && now <= a.event.applicationEnd;
            const inv = a.invitation;
            const pending = inv?.status === "PENDING" && inv.deadline > now && a.status === "ACCEPTED";
            return (
              <Card key={a.id}>
                <CardBody className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">{a.event.name}</h2>
                      <p className="text-xs text-muted">{CATEGORY_LABEL[a.category]} · {a.faculty.name} / {a.department.name} · {fmtDateTime(a.createdAt)}</p>
                    </div>
                    <StatusBadge status={a.status} labels={APP_STATUS_LABEL} />
                  </div>

                  {a.status === "ACCEPTED" && inv ? (
                    <div className={`rounded-xl border p-4 text-sm ${pending ? "border-brand/30 bg-brand/5" : "border-border bg-surface-2/50"}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{inv.status === "CONFIRMED" ? "Katılımınız onaylandı" : "Başvurunuz kabul edildi"}</span>
                        <Badge tone={inv.status === "CONFIRMED" ? "green" : inv.status === "PENDING" ? "yellow" : "gray"}>{INVITE_STATUS_LABEL[inv.status]}</Badge>
                      </div>
                      {pending && (
                        <>
                          <p className="mt-2 flex items-center gap-1.5 text-muted"><Clock className="h-4 w-4" /> Son onay tarihi: <strong className="text-fg">{fmtDateTime(inv.deadline)}</strong></p>
                          <p className="mt-1 text-xs text-muted">Süre içinde onaylamazsanız kontenjan hakkınız yedek adaylara devredilir.</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <ActionButton action={confirmParticipation} fields={{ appId: a.id }} className="btn-primary btn-sm" confirm="Etkinliğe katılımınızı onaylıyor musunuz?">Katılımı onayla</ActionButton>
                            <ActionButton action={declineInvitation} fields={{ appId: a.id }} className="btn-danger btn-sm" confirm="Davet reddedilecek ve başvurunuz geri çekilecek. Bu işlem geri alınamaz. Emin misiniz?">Reddet</ActionButton>
                          </div>
                        </>
                      )}
                      {inv.status === "CONFIRMED" && <div className="mt-3"><Link href={`/panel/e/${a.eventId}`} className="btn-primary btn-sm">Etkinlik çalışma alanı</Link></div>}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">{RESULT_TEXT[a.status] ?? ""}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    <Badge tone={a.studentVerified ? "green" : "gray"}>{a.studentVerified ? "Öğrenci durumu doğrulandı" : "Öğrenci durumu inceleniyor"}</Badge>
                    {editable
                      ? <Link href={`/etkinlik/${a.event.slug}/basvuru`} className="btn-secondary btn-sm"><Pencil className="h-3.5 w-3.5" /> Düzenle (son: {fmtDateTime(a.event.applicationEnd)})</Link>
                      : <Link href={`/etkinlik/${a.event.slug}/basvuru`} className="link">Başvuruyu görüntüle</Link>}
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
