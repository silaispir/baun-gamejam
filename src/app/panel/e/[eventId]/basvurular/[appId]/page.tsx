import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink, FileText, Github, GraduationCap, RefreshCw, ShieldCheck, ShieldOff, TriangleAlert } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL, CATEGORY_LABEL, INVITE_STATUS_LABEL } from "@/lib/constants";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { fileUrl } from "@/lib/files";
import { Avatar, Badge, EmptyState, Field, StatusBadge } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { addApplicationNote, refreshGithub, saveMyScores, setStudentVerified } from "@/server/applications";
import { getGithubSummary, type GithubResult } from "@/server/github";
import { autoCriterionValue, githubScore, SOURCE_LABEL, appliesTo } from "@/server/auto-score";
import { parseStoredTranscript, programmingSummary, transcriptAgeDays, isProgrammingCourse, latestAttempts } from "@/server/transcript";
import { FIXED_KEYS, parseExtra } from "@/components/applications/shared";

export const metadata = { title: "Başvuru detayı" };
export const dynamic = "force-dynamic";

function Sec({ no, title, description, children }: { no: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="sec-head"><span className="sec-no">{no}</span><h2>{title}</h2></div>
      {description && <p className="-mt-1 mb-4 text-sm text-muted">{description}</p>}
      {children}
    </section>
  );
}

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
    db.criterion.findMany({ where: { eventId, scope: "SELECTION" }, orderBy: [{ order: "asc" }, { name: "asc" }] }).then((cs) => cs.filter((c) => appliesTo(c, app.category))),
    db.formField.findMany({ where: { eventId } }),
    db.storedFile.findUnique({ where: { id: app.transcriptId }, select: { id: true, originalName: true, size: true } }),
    db.application.findMany({ where: { studentNo: app.studentNo, NOT: { id: app.id } }, orderBy: { createdAt: "desc" }, include: { event: { select: { name: true, year: true } } } }),
  ]);
  const authorIds = [...new Set(app.notes.map((n) => n.authorId))];
  const authors = authorIds.length ? await db.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, name: true } }) : [];
  const authorName = new Map(authors.map((a) => [a.id, a.name]));

  const tr = parseStoredTranscript(app.transcriptData);
  const prog = tr ? programmingSummary(tr.courses) : null;
  const trAge = tr ? transcriptAgeDays(tr) : null;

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
  const ghBreak = gh.summary ? githubScore(gh.summary) : null;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
      {/* Kimlik kartı */}
      <aside className="space-y-4 lg:sticky lg:top-24" aria-label="Aday özeti">
        <section className="ink-panel p-6">
          <Link href={base} className="ink-muted text-sm transition-colors hover:text-white">← Başvurular</Link>
          <div className="mt-6 flex items-center gap-4">
            <span className="pop-in shrink-0 rounded-full ring-2 ring-white/20 ring-offset-2 ring-offset-[rgb(var(--mark-ink))]"><Avatar name={app.fullName} size={56} /></span>
            <div className="min-w-0">
              <p className="ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]">{CATEGORY_LABEL[app.category]} · {app.classYear}. sınıf</p>
              <h1 className="mt-1 break-words font-display text-[26px] font-semibold leading-[1.08] tracking-[-0.025em]">{app.fullName}</h1>
            </div>
          </div>
          <div className="mt-8">
            <p className="ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]">Hesaplanan puan</p>
            <p className="big-num pop-in mt-2 text-[68px] text-[rgb(var(--coral))]">{app.computedScore == null ? "—" : app.computedScore.toFixed(1)}</p>
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-4">
            <div className="ink-stat"><dd className="big-num text-[26px]">{app.gpa.toFixed(2)}</dd><dt className="ink-muted mt-1 font-mono text-[10px] uppercase tracking-[0.14em]">GNO</dt></div>
            <div className="ink-stat"><dd className="big-num text-[26px]">{app.notes.length}</dd><dt className="ink-muted mt-1 font-mono text-[10px] uppercase tracking-[0.14em]">Not</dt></div>
          </dl>
        </section>
        <div className="card space-y-4 p-5">
          <div>
            <p className="eyebrow mb-2.5">Durum</p>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge status={app.status} labels={APP_STATUS_LABEL} />
              {app.invitation && <Badge tone="brand">Davet: {INVITE_STATUS_LABEL[app.invitation.status]}</Badge>}
              {app.studentVerified && <Badge tone="green">Öğrenci doğrulandı</Badge>}
              {app.previouslyRejected && <Badge tone="orange">Daha önce reddedilmiş</Badge>}
            </div>
          </div>
          <Link href={`/panel/e/${eventId}/secim`} className="btn-secondary btn-sm group w-full">Seçim ve kabul <ArrowRight className="nudge h-3.5 w-3.5" aria-hidden /></Link>
        </div>
      </aside>

      {/* Dosya */}
      <div className="min-w-0 space-y-10">
        <Sec no="01" title="Başvuru bilgileri">
          <div className="card p-5 sm:p-6">
            <dl className="stagger grid gap-x-6 gap-y-5 text-sm sm:grid-cols-2 xl:grid-cols-3">
              {rows.map(([k, v], i) => <div key={k} className="border-l-2 border-fg/10 pl-3" style={{ ["--i" as string]: Math.min(i, 8) }}><dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{k}</dt><dd className="mt-0.5 break-words font-medium">{v}</dd></div>)}
            </dl>
            {app.manualReason && <p className="mt-5 rounded-2xl border border-dashed border-fg/15 bg-surface-2/60 p-4 text-sm"><span className="text-xs text-muted">Karar gerekçesi: </span>{app.manualReason}</p>}
          </div>
        </Sec>

        <Sec no="02" title="Profil ve motivasyon">
          <div className="card divide-y divide-border text-sm">
            {([["Deneyim", app.experience], ["Bilinen teknoloji / araçlar", app.tools], ["Motivasyon", app.motivation]] as const).map(([k, v]) => (
              <div key={k} className="grid gap-1 p-5 sm:grid-cols-[180px_1fr] sm:gap-6"><div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted sm:pt-0.5">{k}</div><p className="whitespace-pre-wrap break-words leading-relaxed">{v || <span className="text-muted">Belirtilmemiş</span>}</p></div>
            ))}
            <div className="grid gap-1 p-5 sm:grid-cols-[180px_1fr] sm:gap-6">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted sm:pt-0.5">Portfolyo</div>
              <div>{app.portfolio ? <a href={app.portfolio} target="_blank" rel="noopener noreferrer" className="link inline-flex items-center gap-1 break-all">{app.portfolio} <ExternalLink className="h-3 w-3 shrink-0" /></a> : <span className="text-muted">Belirtilmemiş</span>}</div>
            </div>
            {extraRows.map((r) => <div key={r.label} className="grid gap-1 p-5 sm:grid-cols-[180px_1fr] sm:gap-6"><div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted sm:pt-0.5">{r.label}</div><p className="whitespace-pre-wrap break-words leading-relaxed">{r.value}</p></div>)}
          </div>
        </Sec>

        <Sec no="03" title="Transkript analizi" description={tr ? `${tr.courses.length} ders satırı · ${tr.credits ?? "?"} kredi başarılmış · belge tarihi ${tr.issuedAt ?? "—"}` : undefined}>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="card p-5 text-sm sm:p-6">
              <div className="mb-4 flex items-center gap-3"><span className="kit-ico h-9 w-9"><GraduationCap className="h-4 w-4" aria-hidden /></span><h3 className="font-display text-[16.5px] font-semibold tracking-tight">Dersler ve ortalamalar</h3></div>
              {!tr || !prog ? <p className="text-muted">Bu başvuruda ayrıştırılmış transkript verisi yok (eski başvuru veya manuel giriş). PDF&apos;i açarak inceleyin.</p> : (
                <div className="space-y-5">
                  <div className="stagger grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-3">
                    <div className="rounded-2xl border border-fg/10 bg-surface-2/40 p-3.5"><div className="eyebrow !text-[10px]">GNO</div><div className="big-num mt-2 text-[26px]">{tr.gpa.toFixed(2)}</div></div>
                    <div className="rounded-2xl border border-fg/10 bg-surface-2/40 p-3.5" style={{ ["--i" as string]: 1 }}><div className="eyebrow !text-[10px]">Programlama</div><div className="big-num mt-2 text-[26px]">{prog.avg?.toFixed(2) ?? "—"} <span className="text-sm font-medium tracking-normal text-[rgb(var(--coral-text))]">({prog.score.toFixed(0)}/100)</span></div></div>
                    <div className="rounded-2xl border border-fg/10 bg-surface-2/40 p-3.5" style={{ ["--i" as string]: 2 }}><div className="eyebrow !text-[10px]" title="Programlama derslerinde kalınan deneme sayısı">Kalınan deneme</div><div className="big-num mt-2 text-[26px]">{prog.failedAttempts}</div></div>
                  </div>
                  {prog.courses.length > 0 ? (
                    <div>
                      <div className="mb-2 text-xs font-medium text-muted">Programlama dersleri (son denemeler, AKTS ağırlıklı)</div>
                      <div className="flex flex-wrap gap-1.5">
                        {prog.courses.map((c) => (
                          <span key={c.code} className="inline-flex items-center gap-1.5 rounded-full border border-fg/15 bg-surface px-2.5 py-1 text-xs">
                            <span className="font-mono text-[10.5px] text-muted">{c.code}</span> {c.name}
                            <strong className={["AA", "BA"].includes(c.grade) ? "text-success" : ["DD", "DC", "FD", "FF"].includes(c.grade) ? "text-danger" : ""}>{c.grade}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : <p className="text-muted">Transkriptte programlama ile ilgili ders bulunamadı.</p>}
                  <details className="group">
                    <summary className="cursor-pointer text-xs font-medium text-[rgb(var(--coral-text))]">Tüm dersler ({tr.courses.length})</summary>
                    <div className="mt-2 max-h-80 overflow-auto rounded-xl border border-border">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-surface"><tr className="text-left text-muted"><th className="px-2 py-1.5">Dönem</th><th className="px-2 py-1.5">Kod</th><th className="px-2 py-1.5">Ders</th><th className="px-2 py-1.5">AKTS</th><th className="px-2 py-1.5">Not</th></tr></thead>
                        <tbody>
                          {tr.courses.map((c, i) => (
                            <tr key={i} className={`border-t border-border ${isProgrammingCourse(c) ? "bg-[rgb(var(--coral)/0.08)]" : ""}`}>
                              <td className="px-2 py-1 text-muted">{c.term}</td><td className="px-2 py-1">{c.code}</td><td className="px-2 py-1">{c.name}{c.status === "S" ? <span className="text-muted"> (seçmeli)</span> : null}</td>
                              <td className="px-2 py-1 tabular-nums">{c.ects}</td><td className={`px-2 py-1 font-semibold ${c.passed ? "" : "text-danger"}`}>{c.grade}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-1 text-xs text-muted">Vurgulu satırlar programlama dersleri. Tekrar edilen derslerde son not geçerlidir ({latestAttempts(tr.courses).length} farklı ders).</p>
                  </details>
                </div>
              )}
            </div>

            <div className="card space-y-3 p-5 text-sm">
              <div className="mb-1 flex items-center gap-3"><span className="kit-ico h-9 w-9"><FileText className="h-4 w-4" aria-hidden /></span><h3 className="font-display text-[16.5px] font-semibold tracking-tight">Transkript ve doğrulama</h3></div>
              {transcript ? (
                <a href={fileUrl(transcript.id)} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full"><FileText className="h-4 w-4" /> Transkripti aç ({(transcript.size / 1024 / 1024).toFixed(2)} MB)</a>
              ) : <p className="text-muted">Transkript dosyası yok (saklama süresi dolduğu için silinmiş olabilir).</p>}
              {tr && (
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl border border-fg/10 p-3 text-xs">
                  <div><dt className="text-muted">Öğrenim durumu</dt><dd className="font-medium">{tr.statusText}</dd></div>
                  <div><dt className="text-muted">Sınıf / dönem</dt><dd className="font-medium">{tr.classYear}. sınıf{tr.semester ? ` / ${tr.semester}` : ""}</dd></div>
                  <div className="col-span-2"><dt className="text-muted">Program</dt><dd className="font-medium">{tr.faculty} — {tr.program}</dd></div>
                  <div className="col-span-2"><dt className="text-muted">Barkod (e-Devlet doğrulama)</dt><dd className="break-all font-mono font-medium">{tr.barcode ?? "—"}</dd></div>
                </dl>
              )}
              {trAge !== null && trAge > 90 && <p className="flex items-start gap-2 alert alert-warning text-xs text-warning"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> Belge {trAge} gün önce düzenlenmiş; güncel olmayabilir.</p>}
              {tr?.barcode && <a href="https://www.turkiye.gov.tr/belge-dogrulama" target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm w-full"><ExternalLink className="h-4 w-4" /> e-Devlet&apos;te barkodu doğrula</a>}
              <p className="text-xs text-muted">Sınıf, GNO ve dersler transkriptten otomatik okunur. OBS entegrasyonu yoktur; belgeyi barkodla doğruladıktan sonra öğrencilik durumunu işaretleyin.</p>
              {!archived && (
                <ActionButton action={setStudentVerified} fields={{ eventId, appId, value: app.studentVerified ? "0" : "1" }}
                  className={app.studentVerified ? "btn-secondary btn-sm w-full" : "btn-primary btn-sm w-full"}
                  confirm={app.studentVerified ? "Doğrulama işareti kaldırılacak. Emin misiniz?" : "Transkripti inceleyip öğrencinin durumunu doğrulandı olarak işaretliyorsunuz. Onaylıyor musunuz?"}>
                  {app.studentVerified ? <><ShieldOff className="h-4 w-4" /> Doğrulamayı kaldır</> : <><ShieldCheck className="h-4 w-4" /> Öğrenci durumu doğrulandı</>}
                </ActionButton>
              )}
            </div>
          </div>
        </Sec>

        <Sec no="04" title="GitHub özeti">
          <div className="card p-5 text-sm sm:p-6">
            {!app.github ? <p className="flex items-center gap-3 text-muted"><span className="kit-ico h-9 w-9"><Github className="h-4 w-4" aria-hidden /></span>Aday GitHub profili belirtmemiş.</p> : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <a href={app.github} target="_blank" rel="noopener noreferrer" className="link inline-flex min-w-0 items-center gap-2 break-all"><Github className="h-4 w-4 shrink-0" aria-hidden />{app.github} <ExternalLink className="h-3 w-3 shrink-0" /></a>
                  <ActionButton action={refreshGithub} fields={{ eventId, appId }}><RefreshCw className="h-3.5 w-3.5" /> Yenile</ActionButton>
                </div>
                {gh.unavailable && (
                  <p className="mt-3 flex items-start gap-2 alert alert-warning text-warning"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> GitHub&apos;a şu an ulaşılamıyor.{gh.stale ? " Son önbelleğe alınan veri gösteriliyor." : ""}</p>
                )}
                {gh.summary && (
                  <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_260px]">
                    <div className="space-y-4">
                      <div className="stagger grid grid-cols-3 gap-2.5">
                        <div className="rounded-2xl bg-surface-2 p-3.5"><div className="big-num text-[26px]">{gh.summary.publicRepos}</div><div className="mt-1.5 text-xs text-muted">Herkese açık repo</div></div>
                        <div className="rounded-2xl bg-surface-2 p-3.5" style={{ ["--i" as string]: 1 }}><div className="big-num text-[26px]">{gh.summary.followers}</div><div className="mt-1.5 text-xs text-muted">Takipçi</div></div>
                        <div className="rounded-2xl bg-surface-2 p-3.5" style={{ ["--i" as string]: 2 }}><div className="pt-1.5 text-sm font-bold">{gh.summary.lastActivity ? fmtDate(gh.summary.lastActivity) : "—"}</div><div className="mt-1.5 text-xs text-muted">Son aktivite</div></div>
                      </div>
                      <div>
                        <div className="mb-1.5 text-xs text-muted">En çok kullanılan diller</div>
                        {gh.summary.languages.length ? <div className="flex flex-wrap gap-1.5">{gh.summary.languages.map((l) => <Badge key={l.name} tone="brand">{l.name} · {l.count}</Badge>)}</div> : <span className="text-muted">Veri yok</span>}
                      </div>
                      <p className="text-xs text-muted">Veri zamanı: {fmtDateTime(gh.summary.fetchedAt)}</p>
                    </div>
                    {ghBreak && (
                      <div className="rounded-2xl border border-[rgb(var(--coral)/0.35)] bg-[rgb(var(--coral)/0.07)] p-4">
                        <div className="font-medium">Otomatik GitHub puanı</div>
                        <strong className="big-num mt-2 block text-[34px] text-[rgb(var(--coral-text))]">{ghBreak.total.toFixed(0)} / 100</strong>
                        <ul className="mt-3 space-y-2 text-xs text-muted">
                          {([["Depo", ghBreak.repos, 35], ["Aktivite", ghBreak.activity, 30], ["Dil çeşitliliği", ghBreak.languages, 20], ["Takipçi", ghBreak.followers, 15]] as const).map(([l, v, m], i) => (
                            <li key={l}>
                              <span className="flex justify-between"><span>{l}: {v}/{m}</span></span>
                              <span className="mt-1 block h-1 overflow-hidden rounded-full bg-fg/10" aria-hidden><span className="bar-fill block h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${Math.max(0, Math.min(100, (v / m) * 100))}%`, animationDelay: `${200 + i * 80}ms` }} /></span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
                {!gh.summary && !gh.unavailable && <p className="mt-3 text-muted">Özet alınamadı.</p>}
              </>
            )}
          </div>
        </Sec>

        <div className="grid items-start gap-8 xl:grid-cols-2">
          <Sec no="05" title="Bağımsız puanlama" description="Puanınızı kendi başınıza verin. Diğer organizatörlerin ortalaması, kendi puanınızı verdikten sonra görünür.">
            {criteria.length === 0 ? (
              <EmptyState title="Değerlendirme kriteri yok" description="Seçim ve kabul sayfasından kriter ekleyin." action={<Link href={`/panel/e/${eventId}/secim?tab=kriterler`} className="btn-secondary btn-sm">Kriterler</Link>} />
            ) : (
              <div className="card p-5 sm:p-6">
                <ActionForm action={saveMyScores} className="space-y-4">
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="appId" value={appId} />
                  {criteria.filter((c) => c.source !== "MANUAL").map((c) => {
                    const v = autoCriterionValue(c.source, { gpa: app.gpa, transcriptData: app.transcriptData, githubSummary: gh?.summary ? JSON.stringify(gh.summary) : app.githubSummary });
                    return (
                      <div key={c.id} className="rounded-2xl border border-fg/10 bg-surface-2/50 px-3.5 py-3 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <span>{c.name} <span className="text-xs text-muted">({SOURCE_LABEL[c.source]}, ağırlık {c.weight})</span></span>
                          <strong className="whitespace-nowrap font-mono tabular-nums">{v === null ? "—" : `${v.toFixed(0)} / 100`}</strong>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fg/10" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${v === null ? 0 : Math.max(0, Math.min(100, v))}%` }} /></div>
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
              </div>
            )}
          </Sec>

          <Sec no="06" title="Özel notlar" description="Yalnızca organizatörler görür.">
            <div className="space-y-5">
              {!archived && (
                <ActionForm action={addApplicationNote} resetOnSuccess className="card space-y-2 p-4">
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="appId" value={appId} />
                  <textarea name="body" rows={3} required minLength={2} maxLength={2000} className="input" placeholder="Not ekle…" aria-label="Not" />
                  <SubmitButton className="btn-secondary btn-sm">Notu ekle</SubmitButton>
                </ActionForm>
              )}
              {app.notes.length === 0 ? <p className="text-sm text-muted">Henüz not yok.</p> : (
                <ol className="tl">
                  {app.notes.map((n, i) => (
                    <li key={n.id} data-on={i === 0 ? "" : undefined} style={{ ["--i" as string]: Math.min(i, 8) }} className="text-sm">
                      <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted">{authorName.get(n.authorId) ?? "Organizatör"} · {fmtDateTime(n.createdAt)}</p>
                      <p className="mt-1.5 whitespace-pre-wrap break-words rounded-2xl bg-surface p-3.5 shadow-[0_0_0_1px_rgb(var(--fg)/0.08)]">{n.body}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </Sec>
        </div>

        <Sec no="07" title="Önceki başvurular" description="Aynı öğrenci numarasıyla yapılmış diğer başvurular.">
          {history.length === 0 ? <p className="card p-5 text-sm text-muted">Önceki başvuru bulunmuyor.</p> : (
            <ul className="stagger grid gap-2.5 text-sm sm:grid-cols-2">
              {history.map((h, i) => (
                <li key={h.id} className="tile flex flex-wrap items-center justify-between gap-2" style={{ ["--i" as string]: Math.min(i, 8) }}>
                  <span>{h.event.name} <span className="text-muted">({h.event.year}) · {CATEGORY_LABEL[h.category]}</span></span>
                  <StatusBadge status={h.status} labels={APP_STATUS_LABEL} />
                </li>
              ))}
            </ul>
          )}
        </Sec>
      </div>
    </div>
  );
}
