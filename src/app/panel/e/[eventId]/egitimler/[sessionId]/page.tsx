import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, ExternalLink, FileText, MapPin, MessageCircleQuestion, Star, Trash2, Users, Banknote, CheckCircle2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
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

  return (
    <>
      <Link href={base} className="link mb-3 inline-flex items-center gap-1 text-sm"><ArrowLeft className="h-4 w-4" /> Eğitim programı</Link>
      <PageHeader
        eyebrow="Eğitim oturumu" title={s.title}
        description={<span className="flex flex-wrap gap-x-5 gap-y-1">
          <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />{fmtDateTime(s.startsAt)} · {fmtMinutes(s.plannedMinutes)}</span>
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{s.location}</span>
        </span>}
        actions={s.actualApprovedAt ? <Badge tone="green">Tamamlandı · {fmtMinutes(s.actualMinutes ?? 0)}</Badge> : started ? <Badge tone="yellow">Başladı</Badge> : <Badge>Yaklaşan</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {(s.description || s.staff.length > 0) && (
            <Card><CardBody className="space-y-3">
              {s.description && <p className="whitespace-pre-line text-sm">{s.description}</p>}
              <div className="flex flex-wrap items-center gap-2 text-sm"><Users className="h-4 w-4 text-muted" />
                {s.staff.length === 0 ? <span className="text-muted">Eğitmen atanmadı.</span> : s.staff.map((x) => <Badge key={x.id} tone={x.role === "INSTRUCTOR" ? "brand" : "gray"}>{nameOf(x.userId)} · {ROLE_LABEL[x.role]}</Badge>)}
              </div>
            </CardBody></Card>
          )}

          {/* Materyaller */}
          <Card>
            <CardHeader icon={<FileText className="h-5 w-5" />} title="Materyaller" description="Not, bağlantı, video, sunum, PDF ve kaynak kodlar." />
            <CardBody className="space-y-4">
              {s.materials.length === 0 ? <EmptyState title="Henüz materyal yok" description={canManage ? "Aşağıdan ilk materyali ekleyin." : "Eğitmen materyal eklediğinde burada görünecek."} /> : (
                <ul className="divide-y divide-border">
                  {s.materials.map((m) => {
                    const f = files.find((x) => x.id === m.fileId);
                    return (
                      <li key={m.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2"><Badge tone="brand">{MATERIAL_LABEL[m.type] ?? m.type}</Badge><span className="font-medium">{m.title}</span></div>
                          {m.body && <p className="mt-2 whitespace-pre-line rounded-xl bg-surface-2 p-3 text-sm">{m.body}</p>}
                          <div className="mt-1 text-xs text-muted">{nameOf(m.uploaderId)} · {fmtDateTime(m.createdAt)}{f && ` · ${f.originalName} (${(f.size / 1024 / 1024).toFixed(2)} MB)`}</div>
                          <div className="mt-2 flex gap-2">
                            {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary btn-sm"><ExternalLink className="h-3.5 w-3.5" /> Aç</a>}
                            {m.fileId && <a href={fileUrl(m.fileId)} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm"><FileText className="h-3.5 w-3.5" /> Dosyayı aç / indir</a>}
                          </div>
                        </div>
                        {(isOrg || m.uploaderId === ctx.user.id) && (
                          <ActionButton action={deleteMaterial} fields={{ eventId, materialId: m.id }} className="btn-ghost btn-sm text-danger" confirm={`«${m.title}» materyali silinsin mi?`}><Trash2 className="h-4 w-4" /> Sil</ActionButton>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {canManage && <div className="border-t border-border pt-4"><h4 className="mb-3 text-sm font-semibold">Materyal ekle</h4><MaterialForm action={addMaterial} eventId={eventId} sessionId={s.id} /></div>}
            </CardBody>
          </Card>

          {/* Soru-cevap */}
          <Card>
            <CardHeader icon={<MessageCircleQuestion className="h-5 w-5" />} title="Soru - cevap" description="Katılımcılar soru sorar; eğitmenler cevaplar." />
            <CardBody className="space-y-4">
              {isParticipant && (
                <ActionForm action={askQuestion} resetOnSuccess className="space-y-2">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="sessionId" value={s.id} />
                  <label className="label" htmlFor="q-body">Sorunuz</label>
                  <textarea id="q-body" name="body" required minLength={5} maxLength={1000} rows={3} className="input" placeholder="Eğitmene sorunuzu yazın…" />
                  <SubmitButton pendingText="Gönderiliyor…">Soruyu gönder</SubmitButton>
                </ActionForm>
              )}
              {s.questions.length === 0 ? <EmptyState title="Henüz soru yok" /> : (
                <ul className="space-y-4">
                  {s.questions.map((q) => (
                    <li key={q.id} className="rounded-xl border border-border p-4">
                      <div className="text-xs text-muted">{q.authorId === ctx.user.id ? "Siz" : canManage ? nameOf(q.authorId) : "Bir katılımcı"} · {fmtDateTime(q.createdAt)}</div>
                      <p className="mt-1 whitespace-pre-line text-sm font-medium">{q.body}</p>
                      {q.answer ? (
                        <div className="mt-3 rounded-lg bg-brand/5 p-3 text-sm"><div className="mb-1 flex items-center gap-1 text-xs font-semibold text-brand"><CheckCircle2 className="h-3.5 w-3.5" /> {q.answeredById ? nameOf(q.answeredById) : "Eğitmen"} · {fmtDateTime(q.answeredAt)}</div><p className="whitespace-pre-line">{q.answer}</p></div>
                      ) : <Badge tone="yellow" className="mt-2">Cevap bekliyor</Badge>}
                      {canManage && (
                        <ActionForm action={answerQuestion} className="mt-3 space-y-2" resetOnSuccess>
                          <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="questionId" value={q.id} />
                          <textarea name="answer" required minLength={2} maxLength={3000} rows={2} defaultValue={q.answer ?? ""} className="input" placeholder="Cevap yazın…" aria-label="Cevap" />
                          <SubmitButton className="btn-secondary btn-sm" pendingText="Kaydediliyor…">{q.answer ? "Cevabı güncelle" : "Cevapla"}</SubmitButton>
                        </ActionForm>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Değerlendirme */}
          <Card>
            <CardHeader icon={<Star className="h-5 w-5" />} title="Eğitim değerlendirmesi" />
            <CardBody className="space-y-4">
              {isParticipant && (
                myFeedback ? (
                  <div className="rounded-xl bg-success/10 p-3 text-sm text-success">Değerlendirmeniz alındı: {"★".repeat(myFeedback.rating)}{"☆".repeat(5 - myFeedback.rating)}{myFeedback.comment && <p className="mt-1 text-fg">“{myFeedback.comment}”</p>}</div>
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
                            <span className="grid h-10 w-10 place-items-center rounded-xl border border-border font-semibold transition peer-checked:border-brand peer-checked:bg-brand peer-checked:text-brand-fg peer-focus-visible:ring-2 peer-focus-visible:ring-brand">{n}</span>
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
                    <div className="flex items-end gap-2"><span className="font-display text-4xl font-semibold">{avg.toFixed(2)}</span><span className="pb-1 text-sm text-muted">/ 5 · {s.feedback.length} değerlendirme</span></div>
                    <ul className="mt-3 space-y-2">
                      {s.feedback.filter((f) => f.comment).map((f) => <li key={f.id} className="rounded-lg bg-surface-2 p-2.5 text-sm"><span className="text-warning">{"★".repeat(f.rating)}</span> <span className="text-xs text-muted">(anonim)</span><p>{f.comment}</p></li>)}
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
