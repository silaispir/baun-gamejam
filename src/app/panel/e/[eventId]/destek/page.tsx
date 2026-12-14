import Link from "next/link";
import { LifeBuoy, UserCheck } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, EmptyState, StatusBadge, Tabs, Field, Badge } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { claimTicket, respondTicket } from "@/server/support";

const LABEL: Record<string, string> = { OPEN: "Açık", IN_PROGRESS: "İşlemde", RESOLVED: "Çözüldü" };
const NEXT: Record<string, string[]> = { OPEN: ["OPEN", "IN_PROGRESS", "RESOLVED"], IN_PROGRESS: ["IN_PROGRESS", "RESOLVED"], RESOLVED: ["RESOLVED", "IN_PROGRESS"] };
const STRIP: Record<string, string> = { OPEN: "rgb(var(--coral))", IN_PROGRESS: "rgb(var(--warning))", RESOLVED: "rgb(var(--success))" };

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
  const open = c.OPEN ?? 0;
  const resolvedPct = total ? Math.round(((c.RESOLVED ?? 0) / total) * 100) : 0;
  return (
    <>
      <PageHeader eyebrow="Game Jam" title="Destek talepleri" description="Takımların teknik ve organizasyonel talepleri. Üstlenin, yanıtlayın ve durumu ilerletin; takıma bildirim gider." />

      {total > 0 && (
        <section className="ink-panel mb-8 p-6 sm:p-8" aria-label="Talep özeti">
          <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ink-muted">{open > 0 && <span className="live-dot" aria-hidden />}Destek masası</p>
              <p className="mt-3 font-display text-[26px] font-semibold leading-[1.1] tracking-tight sm:text-[32px]">
                {open > 0 ? <>Yanıt bekleyen <span className="text-[rgb(var(--coral))]">{open} açık talep</span></> : "Bekleyen açık talep yok"}
              </p>
              <div className="mt-5 max-w-md">
                <div className="flex items-center justify-between gap-3 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted"><span>Çözülme oranı</span><span>%{resolvedPct}</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Çözülme oranı" aria-valuenow={resolvedPct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${resolvedPct}%` }} />
                </div>
              </div>
            </div>
            <dl className="stagger flex flex-wrap gap-x-7 gap-y-4">
              {(["OPEN", "IN_PROGRESS", "RESOLVED"] as const).map((k, i) => (
                <div key={k} className="ink-stat" style={{ ["--i" as string]: i }}>
                  <dd className="big-num text-[38px]"><CountUp value={c[k] ?? 0} duration={1000} /></dd>
                  <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">{LABEL[k]}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      <Tabs items={tabs} active={filter} />
      {tickets.length === 0 ? (
        <EmptyState icon={<LifeBuoy className="h-5 w-5" />} title="Talep yok" description={filter === "ALL" ? "Takımlar destek talebi oluşturduğunda burada görünür." : "Bu durumda talep bulunmuyor."} action={filter !== "ALL" ? <Link href="?" className="btn-secondary btn-sm">Filtreyi temizle</Link> : undefined} />
      ) : (
        <ul className="stagger grid gap-5">
          {tickets.map((t, i) => (
            <li key={t.id} className="ws-card card overflow-hidden" style={{ ["--i" as string]: Math.min(i, 8), ["--ev" as string]: STRIP[t.status] }}>
              <div className="grid lg:grid-cols-[1.35fr_1fr]">
                <div className="min-w-0 space-y-3 p-5 pl-7 sm:p-6 sm:pl-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={t.status} labels={LABEL} /><Badge tone="brand">{t.team.name}</Badge>
                    <span className="ml-auto font-mono text-[11px] text-muted">{name.get(t.authorId) ?? "—"} · {fmtDateTime(t.createdAt)}</span>
                  </div>
                  <h3 className="break-words font-display text-[19px] font-semibold leading-tight tracking-tight">{t.title}</h3>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{t.body}</p>
                  {t.response && <p className="whitespace-pre-wrap break-words rounded-[12px] border-l-[3px] border-[rgb(var(--coral))] bg-[rgb(var(--coral)/0.08)] p-3 text-sm"><span className="font-semibold">Yanıt: </span>{t.response}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span className="inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" /> {t.assignedToId ? `Üstlenen: ${name.get(t.assignedToId) ?? "—"}` : "Üstlenen yok"}</span>
                    {t.assignedToId !== ctx.user.id && t.status !== "RESOLVED" && <ActionButton action={claimTicket} fields={{ eventId, ticketId: t.id }}>Üstlen</ActionButton>}
                  </div>
                </div>
                <ActionForm action={respondTicket} className="grid min-w-0 content-start gap-3 border-t border-border bg-surface-2/50 p-5 pl-7 sm:p-6 sm:pl-8 lg:border-l lg:border-t-0 lg:pl-6">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="ticketId" value={t.id} />
                  <Field label="Yanıt" htmlFor={`r-${t.id}`}><textarea id={`r-${t.id}`} name="response" rows={3} maxLength={2000} className="input" placeholder={t.response ? "Yeni yanıt yazarsanız öncekinin yerine geçer" : "Takıma yanıt yazın…"} /></Field>
                  <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                    <Field label="Durum" htmlFor={`s-${t.id}`}>
                      <select id={`s-${t.id}`} name="status" defaultValue={t.status} className="input">{NEXT[t.status]!.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}</select>
                    </Field>
                    <div className="self-end"><SubmitButton pendingText="Kaydediliyor…">Gönder</SubmitButton></div>
                  </div>
                </ActionForm>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
