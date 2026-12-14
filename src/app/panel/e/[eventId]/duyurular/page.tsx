import { Megaphone, CalendarClock, BellRing, Trash2, Mail } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Badge, EmptyState, Field } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { dispatchDueAnnouncements } from "@/server/notify-core";
import { createAnnouncement, deleteAnnouncement, sendReminder } from "@/server/announcements";

export const dynamic = "force-dynamic";
const AUDIENCE_LABEL: Record<string, string> = { ALL: "Herkes", ...ROLE_LABEL };
const REMINDERS: { kind: string; label: string; hint: string }[] = [
  { kind: "APPLICATION_DEADLINE", label: "Başvuru son tarihi", hint: "Hesabı olup bu etkinliğe henüz başvurmamış kullanıcılar (başvurular açıkken)" },
  { kind: "PENDING_INVITES", label: "Onay bekleyen davetler", hint: "Katılımını henüz onaylamayan kabul edilmiş adaylar" },
  { kind: "MISSING_CREATIVE", label: "Eksik yaratıcı girdi", hint: "Yaratıcı girdi alanlarını tamamlamayan katılımcılar" },
  { kind: "TOMORROW_TRAINING", label: "Yarınki eğitimler", hint: "Tüm katılımcılara yarınki eğitim hatırlatması" },
  { kind: "NO_GAME", label: "Oyun teslim etmeyen takımlar", hint: "Henüz teslim yapmamış takımların üyeleri" },
  { kind: "MISSING_JURY", label: "Eksik jüri değerlendirmesi", hint: "Tüm oyunları göndermemiş jüri üyeleri" },
];

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"]);
  await dispatchDueAnnouncements(eventId);
  const isOrg = ctx.is("ORGANIZER");
  const now = new Date();
  const audiences = ["ALL", ...ctx.roles];

  const published = await db.announcement.findMany({
    where: { eventId, publishAt: { lte: now }, ...(isOrg ? {} : { audience: { in: audiences } }) },
    orderBy: { publishAt: "desc" },
    take: 100,
  });
  const planned = isOrg ? await db.announcement.findMany({ where: { eventId, publishAt: { gt: now } }, orderBy: { publishAt: "asc" } }) : [];
  const label = "ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]";
  let sec = 0;
  const no = () => String(++sec).padStart(2, "0");

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Etkinlik" title="Duyurular" description="Etkinlikle ilgili güncel duyurular." />

      {/* Özet */}
      <section className="ink-panel !mt-0 p-6 sm:p-8" aria-label="Duyuru özeti">
        <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-end sm:gap-10">
          <div className="flex items-end gap-8">
            <div>
              <p className="big-num text-[64px]"><CountUp value={published.length} duration={1100} /></p>
              <p className={`${label} mt-2`}>Yayında</p>
            </div>
            {isOrg && (
              <div className="ink-stat">
                <p className="big-num text-[40px]"><CountUp value={planned.length} duration={1100} /></p>
                <p className={`${label} mt-2`}>Planlı</p>
              </div>
            )}
          </div>
          <div className="sm:border-l sm:border-white/15 sm:pl-10">
            <p className={`${label} flex items-center gap-2`}><span className="live-dot" aria-hidden />Son duyuru</p>
            {published[0] ? (
              <>
                <p className="mt-2 break-words font-display text-[22px] font-semibold leading-tight tracking-tight">{published[0].title}</p>
                <p className="ink-muted mt-1 text-sm">{fmtDateTime(published[0].publishAt)}</p>
              </>
            ) : <p className="ink-muted mt-2 text-sm">Henüz duyuru yok</p>}
          </div>
        </div>
      </section>

      {isOrg && (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <section aria-labelledby="yeni-duyuru-baslik">
            <div className="sec-head"><span className="sec-no">{no()}</span><h2 id="yeni-duyuru-baslik">Yeni duyuru</h2></div>
            <div className="card p-5 sm:p-6">
              <p className="mb-5 flex items-start gap-3 text-sm text-muted"><span className="kit-ico h-9 w-9"><Megaphone className="h-4 w-4" aria-hidden /></span><span className="pt-1">İleri bir tarih seçerseniz duyuru planlanır ve zamanı gelince otomatik yayınlanır.</span></p>
              <ActionForm action={createAnnouncement} resetOnSuccess className="space-y-4">
                <input type="hidden" name="eventId" value={eventId} />
                <Field label="Başlık" htmlFor="a-title" required><input id="a-title" name="title" className="input" required minLength={3} maxLength={140} /></Field>
                <Field label="Metin" htmlFor="a-body" required><textarea id="a-body" name="body" className="input min-h-[140px]" required minLength={3} maxLength={5000} /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Hedef kitle" htmlFor="a-aud">
                    <select id="a-aud" name="audience" className="input" defaultValue="ALL">
                      {Object.entries(AUDIENCE_LABEL).filter(([k]) => ["ALL", "PARTICIPANT", "INSTRUCTOR", "ASSISTANT", "JURY", "ORGANIZER"].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Yayın zamanı" htmlFor="a-at" hint="Boş bırakırsanız hemen yayınlanır.">
                    <input id="a-at" name="publishAt" type="datetime-local" className="input" />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-fg/15 pt-4">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sendEmail" className="h-4 w-4 rounded border-border accent-[rgb(var(--coral))]" /> Ayrıca e-posta olarak gönder</label>
                  <SubmitButton pendingText="Kaydediliyor…">Duyuruyu kaydet</SubmitButton>
                </div>
              </ActionForm>
            </div>
          </section>

          <section aria-labelledby="hatirlatma-baslik">
            <div className="sec-head"><span className="sec-no">{no()}</span><h2 id="hatirlatma-baslik">Hatırlatmalar</h2></div>
            <p className="-mt-1 mb-4 flex items-start gap-2.5 text-sm text-muted"><BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--coral-text))]" aria-hidden />İlgili kişilere bildirim ve e-posta gönderir. Aynı hatırlatma 12 saat içinde tekrarlanmaz.</p>
            <div className="stagger grid gap-2.5">
              {REMINDERS.map((r, i) => (
                <div key={r.kind} className="tile tile-hover flex items-center justify-between gap-3 !py-3" style={{ ["--i" as string]: i }}>
                  <div className="min-w-0"><div className="text-sm font-medium">{r.label}</div><div className="text-xs text-muted">{r.hint}</div></div>
                  <ActionButton action={sendReminder} fields={{ eventId, kind: r.kind }} confirm={`"${r.label}" hatırlatması ilgili kişilere gönderilsin mi?`}><Mail className="h-3.5 w-3.5" /> Gönder</ActionButton>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {isOrg && (
        <section aria-labelledby="planli-baslik">
          <div className="sec-head"><span className="sec-no">{no()}</span><h2 id="planli-baslik">Planlanmış duyurular</h2></div>
          {planned.length === 0 ? (
            <EmptyState title="Planlanmış duyuru yok" description="İleri bir yayın zamanıyla oluşturduğunuz duyurular burada görünür." icon={<CalendarClock className="h-5 w-5" />} />
          ) : (
            <ul className="stagger grid gap-3 md:grid-cols-2">
              {planned.map((a, i) => (
                <li key={a.id} className="tile flex flex-wrap items-start justify-between gap-3 border-dashed" style={{ ["--i" as string]: Math.min(i, 8) }}>
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="kit-ico mt-0.5 h-9 w-9"><CalendarClock className="h-4 w-4" aria-hidden /></span>
                    <div className="min-w-0">
                      <div className="font-medium">{a.title}</div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <Badge tone="yellow">{fmtDateTime(a.publishAt)}</Badge><Badge>{AUDIENCE_LABEL[a.audience] ?? a.audience}</Badge>{a.sendEmail && <Badge tone="brand">E-posta</Badge>}
                      </div>
                    </div>
                  </div>
                  <ActionButton action={deleteAnnouncement} fields={{ eventId, id: a.id }} className="btn-danger btn-sm" confirm="Planlanmış duyuru silinsin mi?"><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="yayin-baslik">
        <div className="sec-head"><span className="sec-no">{no()}</span><h2 id="yayin-baslik">Yayınlanan duyurular</h2></div>
        {published.length === 0 ? (
          <EmptyState title="Henüz duyuru yok" description="Yeni duyurular yayınlandığında burada görünecek." icon={<Megaphone className="h-5 w-5" />} />
        ) : (
          <ol className="tl max-w-4xl">
            {published.map((a, i) => (
              <li key={a.id} data-on={i === 0 ? "" : undefined} style={{ ["--i" as string]: Math.min(i, 8) }}>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                  <span>{fmtDateTime(a.publishAt)}</span>
                  {isOrg && <Badge className="font-sans normal-case tracking-normal">{AUDIENCE_LABEL[a.audience] ?? a.audience}</Badge>}
                </div>
                <article className="card mt-2 p-5">
                  <h3 className="font-display text-[18px] font-semibold tracking-tight">{a.title}</h3>
                  <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed">{a.body}</p>
                  {isOrg && (
                    <div className="mt-3 flex justify-end">
                      <ActionButton action={deleteAnnouncement} fields={{ eventId, id: a.id }} className="btn-ghost btn-sm text-danger" confirm="Duyuru kalıcı olarak silinsin mi? Gönderilmiş bildirimler silinmez."><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                    </div>
                  )}
                </article>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
