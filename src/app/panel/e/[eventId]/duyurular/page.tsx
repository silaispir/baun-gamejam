import { Megaphone, CalendarClock, BellRing, Trash2, Mail } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { Card, CardHeader, CardBody, PageHeader, Badge, EmptyState, Field } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { dispatchDueAnnouncements } from "@/server/notify-core";
import { createAnnouncement, deleteAnnouncement, sendReminder } from "@/server/announcements";

export const dynamic = "force-dynamic";
const AUDIENCE_LABEL: Record<string, string> = { ALL: "Herkes", ...ROLE_LABEL };
const REMINDERS: { kind: string; label: string; hint: string }[] = [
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

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Etkinlik" title="Duyurular" description="Etkinlikle ilgili güncel duyurular." />

      {isOrg && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader icon={<Megaphone className="h-4 w-4" />} title="Yeni duyuru" description="İleri bir tarih seçerseniz duyuru planlanır ve zamanı gelince otomatik yayınlanır." />
            <CardBody>
              <ActionForm action={createAnnouncement} resetOnSuccess className="space-y-4">
                <input type="hidden" name="eventId" value={eventId} />
                <Field label="Başlık" htmlFor="a-title" required><input id="a-title" name="title" className="input" required minLength={3} maxLength={140} /></Field>
                <Field label="Metin" htmlFor="a-body" required><textarea id="a-body" name="body" className="input min-h-[120px]" required minLength={3} maxLength={5000} /></Field>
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
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sendEmail" className="h-4 w-4 rounded border-border" /> Ayrıca e-posta olarak gönder</label>
                <SubmitButton pendingText="Kaydediliyor…">Duyuruyu kaydet</SubmitButton>
              </ActionForm>
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon={<BellRing className="h-4 w-4" />} title="Hatırlatmalar" description="İlgili kişilere bildirim ve e-posta gönderir. Aynı hatırlatma 12 saat içinde tekrarlanmaz." />
            <CardBody className="space-y-3">
              {REMINDERS.map((r) => (
                <div key={r.kind} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <div className="min-w-0"><div className="text-sm font-medium">{r.label}</div><div className="text-xs text-muted">{r.hint}</div></div>
                  <ActionButton action={sendReminder} fields={{ eventId, kind: r.kind }} confirm={`"${r.label}" hatırlatması ilgili kişilere gönderilsin mi?`}><Mail className="h-3.5 w-3.5" /> Gönder</ActionButton>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      )}

      {isOrg && (
        <Card>
          <CardHeader icon={<CalendarClock className="h-4 w-4" />} title="Planlanmış duyurular" />
          {planned.length === 0 ? (
            <CardBody><EmptyState title="Planlanmış duyuru yok" description="İleri bir yayın zamanıyla oluşturduğunuz duyurular burada görünür." /></CardBody>
          ) : (
            <ul className="divide-y divide-border">
              {planned.map((a) => (
                <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <div className="font-medium">{a.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone="yellow">{fmtDateTime(a.publishAt)}</Badge><Badge>{AUDIENCE_LABEL[a.audience] ?? a.audience}</Badge>{a.sendEmail && <Badge tone="brand">E-posta</Badge>}
                    </div>
                  </div>
                  <ActionButton action={deleteAnnouncement} fields={{ eventId, id: a.id }} className="btn-danger btn-sm" confirm="Planlanmış duyuru silinsin mi?"><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <div>
        <h2 className="mb-3 text-lg font-semibold">Yayınlanan duyurular</h2>
        {published.length === 0 ? (
          <EmptyState title="Henüz duyuru yok" description="Yeni duyurular yayınlandığında burada görünecek." icon={<Megaphone className="h-5 w-5" />} />
        ) : (
          <div className="space-y-4">
            {published.map((a) => (
              <Card key={a.id}>
                <CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-base font-semibold">{a.title}</h3>
                    <div className="flex items-center gap-2 text-xs text-muted">
                      {isOrg && <Badge>{AUDIENCE_LABEL[a.audience] ?? a.audience}</Badge>}
                      <span>{fmtDateTime(a.publishAt)}</span>
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{a.body}</p>
                  {isOrg && (
                    <div className="mt-3 flex justify-end">
                      <ActionButton action={deleteAnnouncement} fields={{ eventId, id: a.id }} className="btn-ghost btn-sm text-danger" confirm="Duyuru kalıcı olarak silinsin mi? Gönderilmiş bildirimler silinmez."><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                    </div>
                  )}
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
