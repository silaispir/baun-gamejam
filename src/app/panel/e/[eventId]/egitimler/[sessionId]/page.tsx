import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink, FileText, MapPin, MessageCircleQuestion, Star, Trash2, Users, Banknote, CheckCircle2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton, Countdown } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { fmtDateTime, fmtMinutes, fmtMoney } from "@/lib/format";
import { fileUrl } from "@/lib/files";
import { MATERIAL_LABEL, PAYOUT_STATUS_LABEL, ROLE_LABEL } from "@/lib/constants";
import { addMaterial, deleteMaterial, askQuestion, answerQuestion, submitFeedback } from "@/server/training";
import { approveActualMinutes } from "@/server/payouts";
import { MaterialForm } from "@/components/training/MaterialForm";

export const metadata = { title: "Eğitim ayrıntısı" };

export default async function SessionDetailPage({ params }: { params: Promise<{ eventId: string; sessionId: string }> }) {
  const { eventId, sessionId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "PARTICIPANT"]);
  const s = await db.trainingSession.findUnique({
    where: { id: sessionId },
    include: { staff: true, materials: { orderBy: { createdAt: "desc" } }, questions: { orderBy: { createdAt: "desc" } }, feedback: { orderBy: { createdAt: "desc" } } },
  });
  if (!s || s.eventId !== eventId) notFound(); // IDOR: başka etkinliğin oturumu
  const isOrg = ctx.is("ORGANIZER");
  const isStaff = s.staff.some((x) => x.userId === ctx.user.id);
  const canManage = isOrg || isStaff;
  const isParticipant = ctx.roles.includes("PARTICIPANT");
  const started = s.startsAt.getTime() <= Date.now();
  const base = `/panel/e/${eventId}/egitimler`;

  const userIds = [...new Set([...s.staff.map((x) => x.userId), ...s.materials.map((m) => m.uploaderId), ...s.questions.map((q) => q.authorId), ...s.questions.flatMap((q) => (q.answeredById ? [q.answeredById] : []))])];
  const users = await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } });
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? "—";
  const fileIds = s.materials.flatMap((m) => (m.fileId ? [m.fileId] : []));
  const files = fileIds.length ? await db.storedFile.findMany({ where: { id: { in: fileIds } }, select: { id: true, originalName: true, size: true } }) : [];

  const myFeedback = s.feedback.find((f) => f.userId === ctx.user.id);
  const avg = s.feedback.length ? s.feedback.reduce((a, f) => a + f.rating, 0) / s.feedback.length : 0;
  const payouts = isOrg ? await db.payout.findMany({ where: { sessionId: s.id }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "asc" } }) : [];
  const answered = s.questions.filter((q) => q.answer).length;

  return (
    <>
      <Link href={base} className="link group mb-3 inline-flex items-center gap-1 text-sm"><ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" /> Eğitim programı</Link>
      <PageHeader
        eyebrow="Eğitim oturumu" title={s.title}
        description={<span className="flex flex-wrap gap-x-5 gap-y-1">
          <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />{fmtDateTime(s.startsAt)} · {fmtMinutes(s.plannedMinutes)}</span>
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{s.location}</span>
        </span>}
        actions={s.actualApprovedAt ? <Badge tone="green">Tamamlandı · {fmtMinutes(s.actualMinutes ?? 0)}</Badge> : started ? <Badge tone="yellow">Başladı</Badge> : <Badge>Yaklaşan</Badge>}
      />

      {/* Oturum kimliği: açıklama, ekip ve sayılar */}
      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Oturum özeti">
        <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ink-muted">
              {!s.actualApprovedAt && started && <span className="live-dot" aria-hidden />}
              {s.actualApprovedAt ? "Oturum tamamlandı" : started ? "Oturum başladı" : "Oturum yaklaşıyor"}
            </p>
            {!started && <Countdown to={s.startsAt.toISOString()} label="Oturumun başlamasına" className="mt-4" />}
            {(s.description || s.staff.length > 0) && (
              <div className="mt-4 space-y-4">
                {s.description && <p className="max-w-2xl whitespace-pre-line break-words text-[15px] leading-relaxed text-white/85">{s.description}</p>}
                <div className="stagger flex flex-wrap items-center gap-2 text-sm"><Users className="h-4 w-4 ink-muted" aria-hidden />
                  {s.staff.length === 0 ? <span className="ink-muted">Eğitmen atanmadı.</span> : s.staff.map((x, i) => <span key={x.id} className="ink-chip" style={{ ["--i" as string]: i }}>{x.role === "INSTRUCTOR" && <span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--coral))]" aria-hidden />}{nameOf(x.userId)} · {ROLE_LABEL[x.role]}</span>)}
                </div>
              </div>
            )}
          </div>
          <dl className="stagger grid grid-cols-3 gap-4">
            <div className="ink-stat" style={{ ["--i" as string]: 0 }}>
              <dd className="big-num text-[34px]"><CountUp value={s.materials.length} duration={900} /></dd>
              <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">Materyal</dt>
            </div>
            <div className="ink-stat" style={{ ["--i" as string]: 1 }}>
              <dd className="big-num text-[34px]"><CountUp value={s.questions.length} duration={900} /></dd>
              <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">Soru</dt>
            </div>
            <div className="ink-stat" style={{ ["--i" as string]: 2 }}>
              <dd className="big-num text-[34px]"><CountUp value={answered} duration={900} /></dd>
              <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">Cevaplandı</dt>
            </div>
          </dl>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-10">
          {/* Materyaller */}
          <section aria-labelledby="sec-materyal">
            <div className="sec-head"><span className="sec-no">01</span><h2 id="sec-materyal" className="inline-flex items-center gap-2"><FileText className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden />Materyaller</h2></div>
            <p className="-mt-1 mb-4 text-[13px] text-muted">Not, bağlantı, video, sunum, PDF ve kaynak kodlar.</p>
            <div className="space-y-4">
              {s.materials.length === 0 ? <EmptyState title="Henüz materyal yok" description={canManage ? "Aşağıdan ilk materyali ekleyin." : "Eğitmen materyal eklediğinde burada görünecek."} /> : (
                <ul className="stagger grid gap-3">
                  {s.materials.map((m, i) => {
                    const f = files.find((x) => x.id === m.fileId);
                    return (
                      <li key={m.id} className="tile tile-hover min-w-0" style={{ ["--i" as string]: Math.min(i, 8) }}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2"><Badge tone="orange">{MATERIAL_LABEL[m.type] ?? m.type}</Badge><span className="break-words font-display text-[16px] font-semibold tracking-tight">{m.title}</span></div>
                            {m.body && <p className="mt-2 whitespace-pre-line break-words rounded-xl bg-surface-2 p-3 text-sm">{m.body}</p>}
                            <div className="mt-1.5 break-words font-mono text-[11px] text-muted">{nameOf(m.uploaderId)} · {fmtDateTime(m.createdAt)}{f && ` · ${f.originalName} (${(f.size / 1024 / 1024).toFixed(2)} MB)`}</div>
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary btn-sm"><ExternalLink className="h-3.5 w-3.5" /> Aç</a>}
                              {m.fileId && <a href={fileUrl(m.fileId)} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm"><FileText className="h-3.5 w-3.5" /> Dosyayı aç / indir</a>}
                            </div>
                          </div>
                          {(isOrg || m.uploaderId === ctx.user.id) && (
                            <ActionButton action={deleteMaterial} fields={{ eventId, materialId: m.id }} className="btn-ghost btn-sm text-danger" confirm={`«${m.title}» materyali silinsin mi?`}><Trash2 className="h-4 w-4" /> Sil</ActionButton>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {canManage && <div className="rounded-[20px] border-2 border-dashed border-[rgb(var(--coral)/0.5)] bg-[rgb(var(--coral)/0.05)] p-5"><h3 className="mb-3 font-display text-[15px] font-semibold tracking-tight">Materyal ekle</h3><MaterialForm action={addMaterial} eventId={eventId} sessionId={s.id} /></div>}
            </div>
          </section>

          {/* Soru-cevap */}
          <section aria-labelledby="sec-soru">
            <div className="sec-head"><span className="sec-no">02</span><h2 id="sec-soru" className="inline-flex items-center gap-2"><MessageCircleQuestion className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden />Soru - cevap</h2></div>
            <p className="-mt-1 mb-4 text-[13px] text-muted">Katılımcılar soru sorar; eğitmenler cevaplar.</p>
            <div className="space-y-5">
              {isParticipant && (
                <ActionForm action={askQuestion} resetOnSuccess className="card space-y-2 p-5">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="sessionId" value={s.id} />
                  <label className="label" htmlFor="q-body">Sorunuz</label>
                  <textarea id="q-body" name="body" required minLength={5} maxLength={1000} rows={3} className="input" placeholder="Eğitmene sorunuzu yazın…" />
                  <SubmitButton pendingText="Gönderiliyor…">Soruyu gönder</SubmitButton>
                </ActionForm>
              )}
              {s.questions.length === 0 ? <EmptyState title="Henüz soru yok" /> : (
                <ul className="tl">
                  {s.questions.map((q, i) => (
                    <li key={q.id} data-on={q.answer ? undefined : ""} className="min-w-0" style={{ ["--i" as string]: Math.min(i, 8) }}>
                      <div className="tile">
                        <div className="font-mono text-[11px] text-muted">{q.authorId === ctx.user.id ? "Siz" : canManage ? nameOf(q.authorId) : "Bir katılımcı"} · {fmtDateTime(q.createdAt)}</div>
                        <p className="mt-1.5 whitespace-pre-line break-words text-[15px] font-medium leading-relaxed">{q.body}</p>
                        {q.answer ? (
                          <div className="mt-3 rounded-[12px] border-l-[3px] border-[rgb(var(--coral))] bg-[rgb(var(--coral)/0.08)] p-3 text-sm"><div className="mb-1 flex flex-wrap items-center gap-1 text-xs font-semibold text-[rgb(var(--coral-text))]"><CheckCircle2 className="h-3.5 w-3.5" /> {q.answeredById ? nameOf(q.answeredById) : "Eğitmen"} · {fmtDateTime(q.answeredAt)}</div><p className="whitespace-pre-line break-words">{q.answer}</p></div>
                        ) : <Badge tone="yellow" className="mt-2">Cevap bekliyor</Badge>}
                        {canManage && (
                          <ActionForm action={answerQuestion} className="mt-3 space-y-2" resetOnSuccess>
                            <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="questionId" value={q.id} />
                            <textarea name="answer" required minLength={2} maxLength={3000} rows={2} defaultValue={q.answer ?? ""} className="input" placeholder="Cevap yazın…" aria-label="Cevap" />
                            <SubmitButton className="btn-secondary btn-sm" pendingText="Kaydediliyor…">{q.answer ? "Cevabı güncelle" : "Cevapla"}</SubmitButton>
                          </ActionForm>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        <div className="grid min-w-0 gap-6">
          {/* Değerlendirme */}
          <Card>
            <CardHeader icon={<Star className="h-5 w-5" />} title="Eğitim değerlendirmesi" />
            <CardBody className="space-y-4">
              {isParticipant && (
                myFeedback ? (
                  <div className="pop-in rounded-xl bg-success/10 p-3 text-sm text-success">Değerlendirmeniz alındı: {"★".repeat(myFeedback.rating)}{"☆".repeat(5 - myFeedback.rating)}{myFeedback.comment && <p className="mt-1 text-fg">“{myFeedback.comment}”</p>}</div>
                ) : !started ? (
                  <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">Değerlendirme oturum başladıktan sonra açılır.</p>
                ) : (
                  <ActionForm action={submitFeedback} className="space-y-3" confirm="Değerlendirme tek seferlik gönderilir ve sonradan değiştirilemez. Gönderilsin mi?">
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="sessionId" value={s.id} />
                    <fieldset>
                      <legend className="label">Puan</legend>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <label key={n} className="cursor-pointer">
                            <input type="radio" name="rating" value={n} required className="peer sr-only" />
                            <span className="grid h-11 w-11 place-items-center rounded-full border border-fg/15 font-display font-semibold transition duration-200 hover:-translate-y-0.5 hover:border-[rgb(var(--coral))] peer-checked:scale-110 peer-checked:border-[rgb(var(--coral))] peer-checked:bg-[rgb(var(--coral))] peer-checked:text-[rgb(var(--mark-ink))] peer-focus-visible:ring-2 peer-focus-visible:ring-[rgb(var(--coral))]">{n}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <div><label className="label" htmlFor="fb-comment">Yorum (isteğe bağlı)</label><textarea id="fb-comment" name="comment" rows={3} maxLength={1000} className="input" /></div>
                    <SubmitButton pendingText="Gönderiliyor…">Değerlendirmeyi gönder</SubmitButton>
                  </ActionForm>
                )
              )}
              {canManage && (
                s.feedback.length === 0 ? <p className="text-sm text-muted">Henüz değerlendirme yok.</p> : (
                  <div>
                    <div className="flex items-end gap-2"><span className="big-num text-[52px]">{avg.toFixed(2)}</span><span className="pb-1.5 text-sm text-muted">/ 5 · {s.feedback.length} değerlendirme</span></div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${(avg / 5) * 100}%` }} /></div>
                    <ul className="stagger mt-4 space-y-2">
                      {s.feedback.filter((f) => f.comment).map((f, i) => <li key={f.id} className="break-words rounded-[12px] bg-surface-2 p-3 text-sm" style={{ ["--i" as string]: Math.min(i, 8) }}><span className="text-warning">{"★".repeat(f.rating)}</span> <span className="text-xs text-muted">(anonim)</span><p>{f.comment}</p></li>)}
                    </ul>
                  </div>
                )
              )}
              {!isParticipant && !canManage && <p className="text-sm text-muted">Değerlendirmeleri yalnızca oturumun eğitmenleri ve organizatör görür.</p>}
            </CardBody>
          </Card>

          {/* Gerçekleşen süre + hakediş */}
          {isOrg && (
            <Card>
              <CardHeader icon={<Banknote className="h-5 w-5" />} title="Gerçekleşen süre ve hakediş" description={`Planlanan: ${fmtMinutes(s.plannedMinutes)}`} />
              <CardBody className="space-y-4">
                {!started ? <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">Oturum başladıktan sonra gerçekleşen süre onaylanabilir.</p> : (
                  <ActionForm action={approveActualMinutes} className="space-y-3"
                    confirm="Gerçekleşen süre onaylanınca eğitmen/yardımcı eğitmenler için hakediş kayıtları oluşturulur (bekleyen hakedişler güncellenir; onaylı/ödenmiş olanlar değişmez). Onaylansın mı?">
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="sessionId" value={s.id} />
                    <div><label className="label" htmlFor="act-min">Gerçekleşen süre (dk)</label><input id="act-min" name="minutes" type="number" min={1} max={1440} required defaultValue={s.actualMinutes ?? s.plannedMinutes} className="input" /></div>
                    {s.actualApprovedAt && <p className="text-xs text-muted">Son onay: {fmtDateTime(s.actualApprovedAt)}</p>}
                    <SubmitButton pendingText="Onaylanıyor…">{s.actualApprovedAt ? "Süreyi yeniden onayla" : "Süreyi onayla ve hakedişleri oluştur"}</SubmitButton>
                  </ActionForm>
                )}
                {payouts.length > 0 && (
                  <TableWrap><table className="table"><thead><tr><th>Kişi</th><th>Tutar</th><th>Durum</th></tr></thead><tbody>
                    {payouts.map((p) => <tr key={p.id}><td>{p.user.name}<div className="text-xs text-muted">{ROLE_LABEL[p.role]} · {fmtMinutes(p.minutes)}</div></td><td className="tabular-nums">{fmtMoney(p.amount)}</td><td><StatusBadge status={p.status} labels={PAYOUT_STATUS_LABEL} /></td></tr>)}
                  </tbody></table></TableWrap>
                )}
                <Link href={`/panel/e/${eventId}/ucretler?tab=hakedisler`} className="link text-sm">Tüm hakedişleri yönet →</Link>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
