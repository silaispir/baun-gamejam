import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, FileText, Github, RefreshCw, ShieldCheck, ShieldOff, TriangleAlert } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL, CATEGORY_LABEL, INVITE_STATUS_LABEL } from "@/lib/constants";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { fileUrl } from "@/lib/files";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, StatusBadge } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { addApplicationNote, refreshGithub, saveMyScores, setStudentVerified } from "@/server/applications";
import { getGithubSummary, type GithubResult } from "@/server/github";
import { autoCriterionValue, githubScore, SOURCE_LABEL } from "@/server/auto-score";
import { FIXED_KEYS, parseExtra } from "@/components/applications/shared";

export const metadata = { title: "Başvuru detayı" };
export const dynamic = "force-dynamic";

export default async function ApplicationDetail({ params }: { params: Promise<{ eventId: string; appId: string }> }) {
  const { eventId, appId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const app = await db.application.findUnique({
    where: { id: appId },
    include: { faculty: true, department: true, scores: true, notes: { orderBy: { createdAt: "desc" } }, invitation: true },
  });
  if (!app || app.eventId !== eventId) notFound(); // IDOR: başka etkinliğin başvurusu görüntülenemez
  const archived = ctx.event.status === "ARCHIVED";

  const [criteria, formFields, transcript, history] = await Promise.all([
    db.criterion.findMany({ where: { eventId, scope: "SELECTION" }, orderBy: [{ order: "asc" }, { name: "asc" }] }),
    db.formField.findMany({ where: { eventId } }),
    db.storedFile.findUnique({ where: { id: app.transcriptId }, select: { id: true, originalName: true, size: true } }),
    db.application.findMany({ where: { studentNo: app.studentNo, NOT: { id: app.id } }, orderBy: { createdAt: "desc" }, include: { event: { select: { name: true, year: true } } } }),
  ]);
  const authorIds = [...new Set(app.notes.map((n) => n.authorId))];
  const authors = authorIds.length ? await db.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, name: true } }) : [];
  const authorName = new Map(authors.map((a) => [a.id, a.name]));

  let gh: GithubResult = { summary: null, stale: false, unavailable: false };
  if (app.github) gh = await getGithubSummary(app).catch(() => ({ summary: null, stale: false, unavailable: true }));

  const myScore = new Map(app.scores.filter((s) => s.organizerId === ctx.user.id).map((s) => [s.criterionId, s.score]));
  const otherAgg = (cid: string) => {
    const o = app.scores.filter((s) => s.criterionId === cid && s.organizerId !== ctx.user.id);
    return { n: o.length, avg: o.length ? o.reduce((s, x) => s + x.score, 0) / o.length : null };
  };
  const extra = parseExtra(app.extra);
  const customFields = formFields.filter((f) => !FIXED_KEYS.includes(f.key));
  const extraRows = Object.entries(extra).map(([k, v]) => ({ label: customFields.find((f) => f.key === k)?.label ?? k, value: v }));
  const base = `/panel/e/${eventId}/basvurular`;

  const rows: [string, React.ReactNode][] = [
    ["Öğrenci no", app.studentNo], ["E-posta", app.email], ["Telefon", app.phone], ["Kategori", CATEGORY_LABEL[app.category]],
    ["Fakülte", app.faculty.name], ["Bölüm", app.department.name], ["Sınıf", `${app.classYear}. sınıf`], ["GNO", app.gpa.toFixed(2)],
    ["Başvuru tarihi", fmtDateTime(app.createdAt)], ["Hesaplanan puan", app.computedScore == null ? "—" : app.computedScore.toFixed(2)],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={base} className="text-sm text-muted hover:text-fg">← Başvurular</Link>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{app.fullName}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusBadge status={app.status} labels={APP_STATUS_LABEL} />
            {app.invitation && <Badge tone="brand">Davet: {INVITE_STATUS_LABEL[app.invitation.status]}</Badge>}
            {app.studentVerified && <Badge tone="green">Öğrenci doğrulandı</Badge>}
            {app.previouslyRejected && <Badge tone="orange">Daha önce reddedilmiş</Badge>}
          </div>
        </div>
        <Link href={`/panel/e/${eventId}/secim`} className="btn-secondary btn-sm">Seçim ve kabul</Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Başvuru bilgileri" />
            <CardBody>
              <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                {rows.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}
              </dl>
              {app.manualReason && <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm"><span className="text-xs text-muted">Karar gerekçesi: </span>{app.manualReason}</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Profil ve motivasyon" />
            <CardBody className="space-y-4 text-sm">
              {([["Deneyim", app.experience], ["Bilinen teknoloji / araçlar", app.tools], ["Motivasyon", app.motivation]] as const).map(([k, v]) => (
                <div key={k}><div className="text-xs text-muted">{k}</div><p className="mt-0.5 whitespace-pre-wrap break-words">{v || <span className="text-muted">Belirtilmemiş</span>}</p></div>
              ))}
              <div>
                <div className="text-xs text-muted">Portfolyo</div>
                {app.portfolio ? <a href={app.portfolio} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 break-all">{app.portfolio} <ExternalLink className="h-3 w-3 shrink-0" /></a> : <span className="text-muted">Belirtilmemiş</span>}
              </div>
              {extraRows.map((r) => <div key={r.label}><div className="text-xs text-muted">{r.label}</div><p className="mt-0.5 whitespace-pre-wrap break-words">{r.value}</p></div>)}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="GitHub özeti" icon={<Github className="h-4 w-4" />}
              action={app.github ? <ActionButton action={refreshGithub} fields={{ eventId, appId }}><RefreshCw className="h-3.5 w-3.5" /> Yenile</ActionButton> : undefined} />
            <CardBody className="text-sm">
              {!app.github ? <p className="text-muted">Aday GitHub profili belirtmemiş.</p> : (
                <>
                  <a href={app.github} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 break-all">{app.github} <ExternalLink className="h-3 w-3 shrink-0" /></a>
                  {gh.unavailable && (
                    <p className="mt-3 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-warning"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> GitHub&apos;a şu an ulaşılamıyor.{gh.stale ? " Son önbelleğe alınan veri gösteriliyor." : ""}</p>
                  )}
                  {gh.summary && (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div className="rounded-xl bg-surface-2 p-3"><div className="text-xl font-bold">{gh.summary.publicRepos}</div><div className="text-xs text-muted">Herkese açık repo</div></div>
                        <div className="rounded-xl bg-surface-2 p-3"><div className="text-xl font-bold">{gh.summary.followers}</div><div className="text-xs text-muted">Takipçi</div></div>
                        <div className="rounded-xl bg-surface-2 p-3"><div className="text-sm font-bold">{gh.summary.lastActivity ? fmtDate(gh.summary.lastActivity) : "—"}</div><div className="text-xs text-muted">Son aktivite</div></div>
                      </div>
                      <div>
                        <div className="mb-1 text-xs text-muted">En çok kullanılan diller</div>
                        {gh.summary.languages.length ? <div className="flex flex-wrap gap-1.5">{gh.summary.languages.map((l) => <Badge key={l.name} tone="brand">{l.name} · {l.count}</Badge>)}</div> : <span className="text-muted">Veri yok</span>}
                      </div>
                      {(() => { const b = githubScore(gh.summary); return b && (
                        <div className="rounded-xl border border-brand/25 bg-brand/5 p-3">
                          <div className="flex items-center justify-between"><span className="font-medium">Otomatik GitHub puanı</span><strong className="text-lg text-brand tabular-nums">{b.total.toFixed(0)} / 100</strong></div>
                          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-4">
                            <span>Depo: {b.repos}/35</span><span>Aktivite: {b.activity}/30</span><span>Dil çeşitliliği: {b.languages}/20</span><span>Takipçi: {b.followers}/15</span>
                          </div>
                        </div>); })()}
                      <p className="text-xs text-muted">Veri zamanı: {fmtDateTime(gh.summary.fetchedAt)}</p>
                    </div>
                  )}
                  {!gh.summary && !gh.unavailable && <p className="mt-3 text-muted">Özet alınamadı.</p>}
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Önceki başvurular" description="Aynı öğrenci numarasıyla yapılmış diğer başvurular." />
            <CardBody>
              {history.length === 0 ? <p className="text-sm text-muted">Önceki başvuru bulunmuyor.</p> : (
                <ul className="divide-y divide-border text-sm">
                  {history.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                      <span>{h.event.name} <span className="text-muted">({h.event.year}) · {CATEGORY_LABEL[h.category]}</span></span>
                      <StatusBadge status={h.status} labels={APP_STATUS_LABEL} />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Transkript ve doğrulama" icon={<FileText className="h-4 w-4" />} />
            <CardBody className="space-y-3 text-sm">
              {transcript ? (
                <a href={fileUrl(transcript.id)} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full"><FileText className="h-4 w-4" /> Transkripti aç ({(transcript.size / 1024 / 1024).toFixed(2)} MB)</a>
              ) : <p className="text-muted">Transkript dosyası bulunamadı.</p>}
              <p className="text-xs text-muted">OBS entegrasyonu yoktur; transkripti inceledikten sonra öğrencilik durumunu işaretleyin.</p>
              {!archived && (
                <ActionButton action={setStudentVerified} fields={{ eventId, appId, value: app.studentVerified ? "0" : "1" }}
                  className={app.studentVerified ? "btn-secondary btn-sm w-full" : "btn-primary btn-sm w-full"}
                  confirm={app.studentVerified ? "Doğrulama işareti kaldırılacak. Emin misiniz?" : "Transkripti inceleyip öğrencinin durumunu doğrulandı olarak işaretliyorsunuz. Onaylıyor musunuz?"}>
                  {app.studentVerified ? <><ShieldOff className="h-4 w-4" /> Doğrulamayı kaldır</> : <><ShieldCheck className="h-4 w-4" /> Öğrenci durumu doğrulandı</>}
                </ActionButton>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Bağımsız puanlama" description="Puanınızı kendi başınıza verin. Diğer organizatörlerin ortalaması, kendi puanınızı verdikten sonra görünür." />
            <CardBody>
              {criteria.length === 0 ? (
                <EmptyState title="Değerlendirme kriteri yok" description="Seçim ve kabul sayfasından kriter ekleyin." action={<Link href={`/panel/e/${eventId}/secim?tab=kriterler`} className="btn-secondary btn-sm">Kriterler</Link>} />
              ) : (
                <ActionForm action={saveMyScores} className="space-y-4">
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="appId" value={appId} />
                  {criteria.filter((c) => c.source !== "MANUAL").map((c) => {
                    const v = autoCriterionValue(c.source, { gpa: app.gpa, githubSummary: gh?.summary ? JSON.stringify(gh.summary) : app.githubSummary });
                    return (
                      <div key={c.id} className="flex items-center justify-between rounded-xl border border-border bg-surface-2/50 px-3 py-2 text-sm">
                        <span>{c.name} <span className="text-xs text-muted">({SOURCE_LABEL[c.source]}, ağırlık {c.weight})</span></span>
                        <strong className="tabular-nums">{v === null ? "—" : `${v.toFixed(0)} / 100`}</strong>
                      </div>
                    );
                  })}
                  {criteria.filter((c) => c.source === "MANUAL").map((c) => {
                    const mine = myScore.get(c.id);
                    const o = otherAgg(c.id);
                    return (
                      <Field key={c.id} label={`${c.name} (${c.minScore}–${c.maxScore}, ağırlık ${c.weight})`} htmlFor={`c_${c.id}`}
                        hint={mine === undefined ? "Diğer puanlar için önce kendi puanınızı kaydedin." : o.n ? `Diğer organizatörler (${o.n}) ortalaması: ${o.avg!.toFixed(2)}` : "Henüz başka puan yok."}>
                        <input id={`c_${c.id}`} name={`c_${c.id}`} type="number" step={1} min={c.minScore} max={c.maxScore} defaultValue={mine} disabled={archived} className="input" />
                      </Field>
                    );
                  })}
                  {!archived && <SubmitButton pendingText="Kaydediliyor…">Puanlarımı kaydet</SubmitButton>}
                </ActionForm>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Özel notlar" description="Yalnızca organizatörler görür." />
            <CardBody className="space-y-4">
              {!archived && (
                <ActionForm action={addApplicationNote} resetOnSuccess className="space-y-2">
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="appId" value={appId} />
                  <textarea name="body" rows={3} required minLength={2} maxLength={2000} className="input" placeholder="Not ekle…" aria-label="Not" />
                  <SubmitButton className="btn-secondary btn-sm">Notu ekle</SubmitButton>
                </ActionForm>
              )}
              {app.notes.length === 0 ? <p className="text-sm text-muted">Henüz not yok.</p> : (
                <ul className="space-y-3">
                  {app.notes.map((n) => (
                    <li key={n.id} className="rounded-xl bg-surface-2 p-3 text-sm">
                      <p className="whitespace-pre-wrap break-words">{n.body}</p>
                      <p className="mt-1 text-xs text-muted">{authorName.get(n.authorId) ?? "Organizatör"} · {fmtDateTime(n.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
