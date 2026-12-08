import Link from "next/link";
import { LifeBuoy, UserCheck } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Card, CardBody, EmptyState, StatusBadge, Tabs, Field, Badge } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { claimTicket, respondTicket } from "@/server/support";

const LABEL: Record<string, string> = { OPEN: "Açık", IN_PROGRESS: "İşlemde", RESOLVED: "Çözüldü" };
const NEXT: Record<string, string[]> = { OPEN: ["OPEN", "IN_PROGRESS", "RESOLVED"], IN_PROGRESS: ["IN_PROGRESS", "RESOLVED"], RESOLVED: ["RESOLVED", "IN_PROGRESS"] };

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ durum?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
  const filter = ["OPEN", "IN_PROGRESS", "RESOLVED"].includes(sp.durum ?? "") ? sp.durum! : "ALL";
  const [tickets, counts] = await Promise.all([
    db.supportTicket.findMany({ where: { eventId, ...(filter !== "ALL" ? { status: filter } : {}) }, include: { team: { select: { name: true } } }, orderBy: [{ createdAt: "desc" }], take: 200 }),
    db.supportTicket.groupBy({ by: ["status"], where: { eventId }, _count: true }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count])) as Record<string, number>;
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const users = await db.user.findMany({ where: { id: { in: [...new Set(tickets.flatMap((t) => [t.authorId, t.assignedToId].filter(Boolean) as string[]))] } }, select: { id: true, name: true } });
  const name = new Map(users.map((u) => [u.id, u.name]));
  const tabs = [
    { key: "ALL", label: `Tümü (${total})`, href: "?" },
    { key: "OPEN", label: `Açık (${c.OPEN ?? 0})`, href: "?durum=OPEN" },
    { key: "IN_PROGRESS", label: `İşlemde (${c.IN_PROGRESS ?? 0})`, href: "?durum=IN_PROGRESS" },
    { key: "RESOLVED", label: `Çözüldü (${c.RESOLVED ?? 0})`, href: "?durum=RESOLVED" },
  ];
  return (
    <>
      <PageHeader eyebrow="Game Jam" title="Destek talepleri" description="Takımların teknik ve organizasyonel talepleri. Üstlenin, yanıtlayın ve durumu ilerletin; takıma bildirim gider." />
      <Tabs items={tabs} active={filter} />
      {tickets.length === 0 ? (
        <EmptyState icon={<LifeBuoy className="h-5 w-5" />} title="Talep yok" description={filter === "ALL" ? "Takımlar destek talebi oluşturduğunda burada görünür." : "Bu durumda talep bulunmuyor."} action={filter !== "ALL" ? <Link href="?" className="btn-secondary btn-sm">Filtreyi temizle</Link> : undefined} />
      ) : (
        <div className="space-y-4">
          {tickets.map((t) => (
            <Card key={t.id}>
              <CardBody className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{t.title}</h3><StatusBadge status={t.status} labels={LABEL} /><Badge tone="brand">{t.team.name}</Badge>
                  <span className="ml-auto text-xs text-muted">{name.get(t.authorId) ?? "—"} · {fmtDateTime(t.createdAt)}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm">{t.body}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" /> {t.assignedToId ? `Üstlenen: ${name.get(t.assignedToId) ?? "—"}` : "Üstlenen yok"}</span>
                  {t.assignedToId !== ctx.user.id && t.status !== "RESOLVED" && <ActionButton action={claimTicket} fields={{ eventId, ticketId: t.id }}>Üstlen</ActionButton>}
                </div>
                {t.response && <p className="whitespace-pre-wrap rounded-lg bg-brand/5 p-2.5 text-sm"><span className="font-semibold">Yanıt: </span>{t.response}</p>}
                <ActionForm action={respondTicket} className="grid gap-2 border-t border-border pt-3 sm:grid-cols-[1fr_160px_auto]">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="ticketId" value={t.id} />
                  <Field label="Yanıt" htmlFor={`r-${t.id}`}><textarea id={`r-${t.id}`} name="response" rows={2} maxLength={2000} className="input" placeholder={t.response ? "Yeni yanıt yazarsanız öncekinin yerine geçer" : "Takıma yanıt yazın…"} /></Field>
                  <Field label="Durum" htmlFor={`s-${t.id}`}>
                    <select id={`s-${t.id}`} name="status" defaultValue={t.status} className="input">{NEXT[t.status]!.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select>
                  </Field>
                  <div className="self-end"><SubmitButton pendingText="Kaydediliyor…">Gönder</SubmitButton></div>
                </ActionForm>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
