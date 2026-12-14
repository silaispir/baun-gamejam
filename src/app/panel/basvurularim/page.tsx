import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, Pencil, Clock } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL, CATEGORY_LABEL, INVITE_STATUS_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { Badge, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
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
const STEPS = ["Başvuru", "Değerlendirme", "Sonuç", "Katılım"];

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
  const isPending = (a: (typeof apps)[number]) => a.invitation?.status === "PENDING" && a.invitation.deadline > now && a.status === "ACCEPTED";
  const waiting = apps.filter(isPending);
  const summary = [
    { l: "Toplam başvuru", v: apps.length },
    { l: "Kabul edilen", v: apps.filter((a) => a.status === "ACCEPTED").length },
    { l: "Değerlendirmede", v: apps.filter((a) => a.status === "SUBMITTED").length },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Başvurularım" description="Başvurularının durumunu, sonuçları ve katılım davetlerini buradan takip et." />
      {sp.yeni && (
        <p role="status" className="mb-6 flex items-start gap-2 alert alert-success text-sm text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Başvurunuz alındı. Onay e-postası adresinize gönderildi.
        </p>
      )}
      {apps.length === 0 ? (
        <EmptyState title="Henüz başvurun yok" description="Başvuruya açık etkinlikleri panel ana sayfasında bulabilirsin." icon={<FileText className="h-5 w-5" />} action={<Link href="/panel" className="btn-primary btn-sm">Panele git</Link>} />
      ) : (
        <>
          <section className="ink-panel mb-8 p-6 sm:p-8" aria-label="Başvuru özeti">
            <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] ink-muted">Durum özeti</p>
                <p className="mt-3 font-display text-[26px] font-semibold leading-[1.1] tracking-tight sm:text-[32px]">
                  {waiting.length > 0 ? <>Onayını bekleyen <span className="text-[rgb(var(--coral))]">{waiting.length} davet</span> var</> : "Başvuruların tek bakışta"}
                </p>
                {waiting.length > 0 && <p className="mt-2 flex items-center gap-2 text-sm ink-muted"><span className="live-dot" aria-hidden /> Süresi dolmadan aşağıdan katılımını onayla.</p>}
              </div>
              <dl className="stagger flex flex-wrap gap-x-7 gap-y-4">
                {summary.map((s, i) => (
                  <div key={s.l} className="ink-stat" style={{ ["--i" as string]: i }}>
                    <dd className="big-num text-[38px]"><CountUp value={s.v} duration={1000} /></dd>
                    <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">{s.l}</dt>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <div className="sec-head"><span className="sec-no">01</span><p className="font-display text-[19px] font-semibold tracking-tight">Tüm başvurular</p></div>
          <ul className="stagger grid gap-5">
            {apps.map((a, idx) => {
              const editable = a.status === "SUBMITTED" && a.event.status === "PUBLISHED" && now >= a.event.applicationStart && now <= a.event.applicationEnd;
              const inv = a.invitation;
              const pending = isPending(a);
              const done = a.status === "SUBMITTED" ? 1 : a.status === "WAITLIST" ? 2 : a.status === "ACCEPTED" ? (inv?.status === "CONFIRMED" ? 4 : 3) : 3;
              const stopped = a.status === "REJECTED" || a.status === "WITHDRAWN";
              return (
                <li key={a.id} className="ws-card card overflow-hidden" style={{ ["--i" as string]: idx, ["--ev" as string]: stopped ? "rgb(var(--muted))" : undefined }}>
                  <div className="grid gap-6 p-5 pl-7 sm:p-6 sm:pl-8 lg:grid-cols-[1.35fr_1fr]">
                    <div className="min-w-0 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="font-display text-[21px] font-semibold leading-tight tracking-tight">{a.event.name}</h2>
                          <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-muted">{CATEGORY_LABEL[a.category]} · {a.faculty.name} / {a.department.name} · {fmtDateTime(a.createdAt)}</p>
                        </div>
                        <StatusBadge status={a.status} labels={APP_STATUS_LABEL} />
                      </div>

                      <div aria-label={`Başvuru aşaması: ${STEPS[done - 1]}`}>
                        <div className="flex gap-1.5">{STEPS.map((l, i) => <span key={l} className="ws-step">{i < done && <i style={{ animationDelay: `${250 + i * 110}ms`, background: stopped ? "rgb(var(--muted))" : undefined }} />}</span>)}</div>
                        <div className="mt-2 grid grid-cols-4 gap-1.5 font-mono text-[9.5px] uppercase tracking-wider text-muted">{STEPS.map((l, i) => <span key={l} className={i === done - 1 ? "font-semibold text-fg" : ""}>{l}</span>)}</div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                        <Badge tone={a.studentVerified ? "green" : "gray"}>{a.studentVerified ? "Öğrenci durumu doğrulandı" : "Öğrenci durumu inceleniyor"}</Badge>
                        {editable
                          ? <Link href={`/etkinlik/${a.event.slug}/basvuru`} className="btn-secondary btn-sm"><Pencil className="h-3.5 w-3.5" /> Düzenle (son: {fmtDateTime(a.event.applicationEnd)})</Link>
                          : <Link href={`/etkinlik/${a.event.slug}/basvuru`} className="link">Başvuruyu görüntüle</Link>}
                      </div>
                    </div>

                    {a.status === "ACCEPTED" && inv ? (
                      <div className={`self-start rounded-[18px] border p-5 text-sm ${pending ? "pop-in border-[rgb(var(--coral)/0.55)] bg-[rgb(var(--coral)/0.09)]" : "border-border bg-surface-2/50"}`}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-[16px] font-semibold tracking-tight">{inv.status === "CONFIRMED" ? "Katılımınız onaylandı" : "Başvurunuz kabul edildi"}</span>
                          <Badge tone={inv.status === "CONFIRMED" ? "green" : inv.status === "PENDING" ? "yellow" : "gray"}>{INVITE_STATUS_LABEL[inv.status]}</Badge>
                        </div>
                        {pending && (
                          <>
                            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-muted"><Clock className="h-4 w-4 text-[rgb(var(--coral-text))]" /> Son onay tarihi: <strong className="text-fg">{fmtDateTime(inv.deadline)}</strong></p>
                            <p className="mt-1 text-xs text-muted">Süre içinde onaylamazsanız kontenjan hakkınız yedek adaylara devredilir.</p>
                            <div className="mt-4 flex flex-wrap gap-2">
                              <ActionButton action={confirmParticipation} fields={{ appId: a.id }} className="btn-primary btn-sm" confirm="Etkinliğe katılımınızı onaylıyor musunuz?">Katılımı onayla</ActionButton>
                              <ActionButton action={declineInvitation} fields={{ appId: a.id }} className="btn-danger btn-sm" confirm="Davet reddedilecek ve başvurunuz geri çekilecek. Bu işlem geri alınamaz. Emin misiniz?">Reddet</ActionButton>
                            </div>
                          </>
                        )}
                        {inv.status === "CONFIRMED" && <div className="mt-4"><Link href={`/panel/e/${a.eventId}`} className="btn-primary btn-sm group">Etkinlik çalışma alanı <ArrowRight className="nudge h-3.5 w-3.5" aria-hidden /></Link></div>}
                      </div>
                    ) : (
                      <p className="self-start rounded-[18px] border border-dashed border-fg/15 p-5 text-sm leading-relaxed text-muted empty:hidden">{RESULT_TEXT[a.status] ?? ""}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
