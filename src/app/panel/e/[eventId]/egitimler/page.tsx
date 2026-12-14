import Link from "next/link";
import { CalendarClock, Clock, Lightbulb, MapPin, Plus, Pencil, Trash2, Users, ChevronRight } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { ActionForm, SubmitButton, Countdown } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { fmtDate, fmtDateTime, fmtMinutes, fmtTime } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/constants";
import { saveSession, deleteSession } from "@/server/training";
import { SessionFormFields } from "@/components/training/SessionFormFields";
import { CalendarView, type ScheduleItem } from "@/components/training/ScheduleView";

export const metadata = { title: "Eğitimler" };

const weekday = (d: Date) => d.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", weekday: "long" });

export default async function TrainingListPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ gorunum?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "PARTICIPANT"]);
  const isOrg = ctx.is("ORGANIZER");
  const view = sp.gorunum === "takvim" ? "takvim" : "liste";
  const base = `/panel/e/${eventId}/egitimler`;

  const sessions = await db.trainingSession.findMany({ where: { eventId }, orderBy: { startsAt: "asc" }, include: { staff: true } });
  const userIds = [...new Set(sessions.flatMap((s) => s.staff.map((x) => x.userId)))];
  const users = userIds.length ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }) : [];
  const nameOf = new Map(users.map((u) => [u.id, u.name]));

  let instructors: { id: string; name: string }[] = [], assistants: { id: string; name: string }[] = [];
  if (isOrg) {
    const roles = await db.eventRole.findMany({ where: { eventId, active: true, role: { in: ["INSTRUCTOR", "ASSISTANT"] } }, include: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } });
    instructors = roles.filter((r) => r.role === "INSTRUCTOR").map((r) => ({ id: r.user.id, name: r.user.name }));
    assistants = roles.filter((r) => r.role === "ASSISTANT").map((r) => ({ id: r.user.id, name: r.user.name }));
  }

  const items: ScheduleItem[] = sessions.map((s) => ({
    id: s.id, title: s.title, location: s.location, startsAt: s.startsAt, plannedMinutes: s.plannedMinutes,
    done: !!s.actualApprovedAt, mine: s.staff.some((x) => x.userId === ctx.user.id),
    staffNames: s.staff.map((x) => nameOf.get(x.userId) ?? "—"),
  }));
  const now = Date.now();

  // Ajanda: oturumlar güne göre gruplanır (zaten başlangıca göre sıralı)
  const days: { day: string; weekday: string; list: typeof sessions }[] = [];
  for (const s of sessions) {
    const day = fmtDate(s.startsAt);
    const last = days[days.length - 1];
    if (last && last.day === day) last.list.push(s); else days.push({ day, weekday: weekday(s.startsAt), list: [s] });
  }
  const upcoming = sessions.find((s) => s.startsAt.getTime() > now);
  const doneCount = sessions.filter((s) => s.actualApprovedAt).length;
  const mineCount = items.filter((i) => i.mine).length;
  const donePct = sessions.length ? Math.round((doneCount / sessions.length) * 100) : 0;
  const summary = [
    { l: "Oturum", v: sessions.length },
    { l: "Tamamlandı", v: doneCount },
    ...(mineCount > 0 ? [{ l: "Görevim", v: mineCount }] : [{ l: "Gün", v: days.length }]),
  ];

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Eğitim programı" description="Oturumları liste veya takvim olarak görüntüleyin; ayrıntıdan materyallere, sorulara ve değerlendirmeye ulaşın." />

      {sessions.length > 0 && (
        <section className="ink-panel mb-8 p-6 sm:p-8" aria-label="Program özeti">
          <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ink-muted">{upcoming && <span className="live-dot" aria-hidden />}{upcoming ? "Sıradaki oturum" : "Program"}</p>
              {upcoming ? (
                <>
                  <p className="mt-3 break-words font-display text-[26px] font-semibold leading-[1.08] tracking-tight sm:text-[34px]"><Link href={`${base}/${upcoming.id}`} className="underline decoration-[rgb(var(--coral))] decoration-2 underline-offset-[6px] transition-colors hover:text-[rgb(var(--coral))]">{upcoming.title}</Link></p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="ink-chip"><Clock className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden />{fmtDateTime(upcoming.startsAt)}</span>
                    <span className="ink-chip"><MapPin className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden />{upcoming.location}</span>
                  </div>
                  <Countdown to={upcoming.startsAt.toISOString()} label="Oturumun başlamasına" className="mt-6" />
                </>
              ) : (
                <p className="mt-3 font-display text-[26px] font-semibold leading-[1.08] tracking-tight sm:text-[34px]">Yaklaşan oturum yok</p>
              )}
            </div>
            <div className="min-w-0">
              <dl className="stagger grid grid-cols-3 gap-4">
                {summary.map((s, i) => (
                  <div key={s.l} className="ink-stat" style={{ ["--i" as string]: i }}>
                    <dd className="big-num text-[36px]"><CountUp value={s.v} duration={1000} /></dd>
                    <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">{s.l}</dt>
                  </div>
                ))}
              </dl>
              <div className="mt-6">
                <div className="flex items-center justify-between gap-3 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted"><span>Program ilerlemesi</span><span>%{donePct}</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Program ilerlemesi" aria-valuenow={donePct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${donePct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <Tabs active={view} items={[{ key: "liste", label: "Liste", href: `${base}?gorunum=liste` }, { key: "takvim", label: "Takvim", href: `${base}?gorunum=takvim` }]} />

      {isOrg && (
        <div className="mb-8 overflow-hidden rounded-[20px] border-2 border-dashed border-[rgb(var(--coral)/0.55)] bg-[rgb(var(--coral)/0.05)]">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-display text-[16px] font-semibold tracking-tight">
              <span className="inline-flex items-center gap-3"><span className="kit-ico h-9 w-9"><Plus className="h-4 w-4" aria-hidden /></span> Yeni oturum oluştur</span>
              <ChevronRight className="h-4 w-4 transition group-open:rotate-90" />
            </summary>
            <div className="border-t border-dashed border-[rgb(var(--coral)/0.4)] bg-surface p-5">
              <ActionForm action={saveSession} resetOnSuccess className="space-y-4">
                <SessionFormFields eventId={eventId} instructors={instructors} assistants={assistants} idp="new" />
                <SubmitButton pendingText="Kaydediliyor…">Oturumu oluştur</SubmitButton>
              </ActionForm>
            </div>
          </details>
        </div>
      )}

      {sessions.length === 0 ? (
        <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="Henüz eğitim oturumu yok" description={isOrg ? "Yukarıdan ilk oturumu oluşturun." : "Program yayınlandığında burada görünecek."} />
      ) : view === "takvim" ? (
        <CalendarView items={items} base={base} />
      ) : (
        <div className="space-y-10">
          {days.map((g, gi) => (
            <section key={g.day} aria-label={g.day}>
              <div className="sec-head"><span className="sec-no">{String(gi + 1).padStart(2, "0")}</span><h2>{g.day}</h2><span className="hidden font-mono text-[11px] uppercase tracking-[0.14em] text-muted sm:inline">{g.weekday} · {g.list.length} oturum</span></div>
              <ol className="tl">
                {g.list.map((s, i) => {
                  const started = s.startsAt.getTime() <= now;
                  const staffLine = s.staff.map((x) => ({ name: nameOf.get(x.userId) ?? "—", role: x.role }));
                  return (
                    <li key={s.id} data-on={upcoming?.id === s.id ? "" : undefined} className="min-w-0" style={{ ["--i" as string]: Math.min(i, 8) }}>
                      <Card className={`${isOrg ? "" : "lift"} overflow-hidden ${upcoming?.id === s.id ? "!border-[rgb(var(--coral)/0.6)]" : ""}`}>
                        <div className="grid gap-4 p-5 sm:grid-cols-[104px_1fr_auto] sm:items-start sm:gap-6">
                          <div className="flex items-baseline gap-3 sm:block">
                            <p className={`big-num text-[30px] ${s.actualApprovedAt ? "text-muted" : ""}`}>{fmtTime(s.startsAt)}</p>
                            <p className="font-mono text-[11px] text-muted sm:mt-1.5">{fmtMinutes(s.plannedMinutes)}</p>
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link href={`${base}/${s.id}`} className="break-words font-display text-[19px] font-semibold leading-tight tracking-tight transition-colors hover:text-[rgb(var(--coral-text))]">{s.title}</Link>
                              {s.actualApprovedAt ? <Badge tone="green">Tamamlandı</Badge> : started ? <Badge tone="yellow">Başladı</Badge> : <Badge>Yaklaşan</Badge>}
                              {s.staff.some((x) => x.userId === ctx.user.id) && <Badge tone="brand">Görevim</Badge>}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                              <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />{fmtDateTime(s.startsAt)} · {fmtMinutes(s.plannedMinutes)}</span>
                              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{s.location}</span>
                            </div>
                            {staffLine.length > 0 && (
                              <div className="mt-2 flex items-start gap-1.5 text-sm"><Users className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                                <span>{staffLine.map((x, k) => <span key={k}>{k > 0 && ", "}{x.name} <span className="text-xs text-muted">({ROLE_LABEL[x.role]})</span></span>)}</span>
                              </div>
                            )}
                            {s.description && <p className="mt-2 line-clamp-2 max-w-3xl text-sm text-muted">{s.description}</p>}
                          </div>
                          <Link href={`${base}/${s.id}`} className="btn-secondary btn-sm group w-fit">Ayrıntı <ChevronRight className="nudge h-4 w-4" /></Link>
                        </div>
                        {isOrg && (
                          <details className="border-t border-border">
                            <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-medium text-[rgb(var(--coral-text))]"><Pencil className="h-4 w-4" /> Düzenle / sil</summary>
                            <div className="space-y-4 border-t border-border p-5">
                              <ActionForm action={saveSession} className="space-y-4">
                                <SessionFormFields eventId={eventId} instructors={instructors} assistants={assistants} session={s} idp={s.id} />
                                <SubmitButton pendingText="Kaydediliyor…">Değişiklikleri kaydet</SubmitButton>
                              </ActionForm>
                              <ActionForm action={deleteSession} confirm={`«${s.title}» oturumu ve tüm materyal, soru, yoklama kayıtları silinecek; katılımcılara iptal bildirimi gönderilecek. Bu işlem geri alınamaz. Devam edilsin mi?`} className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                                <input type="hidden" name="eventId" value={eventId} />
                                <input type="hidden" name="sessionId" value={s.id} />
                                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emailNotify" className="h-4 w-4 accent-[rgb(var(--coral))]" /> İptal için e-posta da gönder</label>
                                <SubmitButton className="btn-danger btn-sm"><Trash2 className="h-4 w-4" /> Oturumu sil</SubmitButton>
                              </ActionForm>
                            </div>
                          </details>
                        )}
                      </Card>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
      {!isOrg && sessions.length > 0 && (
        <aside className="mt-10 flex items-start gap-4 rounded-[20px] border border-dashed border-fg/20 bg-surface/70 p-5">
          <span className="kit-ico h-10 w-10"><Lightbulb className="h-4 w-4" aria-hidden /></span>
          <div className="min-w-0"><h3 className="font-display text-[16px] font-semibold tracking-tight">İpucu</h3><p className="mt-1 text-sm leading-relaxed text-muted">Oturum ayrıntısında materyallere erişebilir, eğitmene soru sorabilir ve oturum başladıktan sonra değerlendirme yapabilirsiniz.</p></div>
        </aside>
      )}
    </>
  );
}
