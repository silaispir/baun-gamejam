import Link from "next/link";
import { AlertTriangle, CheckCircle2, MailWarning, ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { isAdmin } from "@/lib/authz";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/constants";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { Badge, EmptyState } from "@/components/ui";
import { Countdown } from "@/components/ui/client";
import { WordsIn, JamCube } from "@/components/home/sketch";
import { CountUp } from "@/components/home/motion";
import { loadTheme } from "@/components/events/data";
import { expireInvitations } from "@/server/invitations";

export const metadata = { title: "Panel" };
export const dynamic = "force-dynamic";

export default async function PanelHome({ searchParams }: { searchParams: Promise<{ sifre?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const now = new Date();

  // Kendi başvurularımın etkinliklerinde süresi dolan davetleri işle
  const myApps = await db.application.findMany({ where: { userId: user.id }, select: { id: true, eventId: true, status: true } });
  for (const eid of new Set(myApps.map((a) => a.eventId))) await expireInvitations(eid).catch(() => 0);

  const roleEventIds = [...new Set(user.eventRoles.map((r) => r.eventId))];
  const [events, pending, openEvents] = await Promise.all([
    db.event.findMany({ where: isAdmin(user) ? { status: { not: "ARCHIVED" } } : { id: { in: roleEventIds } }, orderBy: { jamStart: "desc" } }),
    db.invitation.findMany({ where: { status: "PENDING", deadline: { gt: now }, application: { userId: user.id, status: "ACCEPTED" } }, include: { application: { include: { event: { select: { name: true } } } } } }),
    db.event.findMany({ where: { status: "PUBLISHED", applicationStart: { lte: now }, applicationEnd: { gte: now } }, orderBy: { applicationEnd: "asc" } }),
  ]);
  const applied = new Set(myApps.map((a) => a.eventId));
  const [unread, themes] = await Promise.all([
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    Promise.all(events.map(async (e) => [e.id, (await loadTheme(e.id)).primaryColor] as const)).then((x) => new Map(x)),
  ]);
  const first = user.name.replace(/^((Prof|Doç|Dr|Öğr|Üyesi|Arş|Gör)\.?\s*)+/u, "").split(" ")[0] || user.name;
  const roleNames = isAdmin(user) ? ["Sistem yöneticisi"] : [...new Set(user.eventRoles.map((r) => ROLE_LABEL[r.role] ?? r.role))];
  const ORDER = ["UPCOMING", "APPLICATION", "SELECTION", "TRAINING", "JAM", "JUDGING", "COMPLETED", "ARCHIVED"];
  const STEPS = ["Başvuru", "Seçim", "Eğitim", "Jam", "Sonuç"];
  const live = events.find((e) => !["COMPLETED", "ARCHIVED", "DRAFT"].includes(eventPhase(e))) ?? events[0];
  const toApply = openEvents.find((e) => !applied.has(e.id));
  // Sıradaki adım: en acil işi tek kartta göster
  const next = pending[0] ? { title: "Katılımını onayla", text: `${pending[0].application.event.name} için kabul edildin. Son tarih ${fmtDateTime(pending[0].deadline)}.`, href: "/panel/basvurularim", cta: "Onayla" }
    : !user.emailVerifiedAt ? { title: "E-postanı doğrula", text: "Doğrulama bağlantısı e-posta adresine gönderildi; doğrulamadan başvuru yapılamaz.", href: "/panel/hesap", cta: "Hesabım" }
    : unread > 0 ? { title: `${unread} okunmamış bildirimin var`, text: "Duyurular, program değişiklikleri ve hatırlatmalar seni bekliyor.", href: "/panel/bildirimler", cta: "Bildirimleri aç" }
    : live ? { title: `${live.name} çalışma alanına git`, text: `Etkinlik şu an “${PHASE_LABEL[eventPhase(live)]}” aşamasında.`, href: `/panel/e/${live.id}`, cta: "Çalışma alanı" }
    : toApply ? { title: `${toApply.name} başvuruları açık`, text: `Son başvuru ${fmtDateTime(toApply.applicationEnd)}.`, href: `/etkinlik/${toApply.slug}/basvuru`, cta: "Başvur" }
    : null;

  return (
    <div className="mx-auto max-w-6xl">
      {/* Karşılama */}
      <section className="welcome px-6 py-8 sm:px-10 sm:py-10" aria-label="Karşılama">
        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">{now.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            <WordsIn as="h1" now text={`Hoş geldin, [[${first}]]`} className="mt-3 font-display text-[36px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[52px]" />
            <div className="mt-5 flex flex-wrap gap-2">
              {(roleNames.length ? roleNames : ["Kullanıcı"]).map((r, i) => (
                <span key={r} className="auth-chip" style={{ animationDelay: `${300 + i * 80}ms, ${-i * 1.5}s` }}><span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--coral))]" aria-hidden />{r}</span>
              ))}
            </div>
            <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-4">
              {[{ l: "Etkinlik", v: events.length }, { l: "Başvuru", v: myApps.length }, { l: "Okunmamış bildirim", v: unread }].map((s, i) => (
                <div key={s.l} className="welcome-stat" style={{ animationDelay: `${420 + i * 90}ms` }}>
                  <dd className="font-display text-[34px] font-semibold leading-none tabular-nums"><CountUp value={s.v} duration={1100} /></dd>
                  <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/55">{s.l}</dt>
                </div>
              ))}
            </dl>
          </div>
          <div className="hidden lg:block" aria-hidden><JamCube className="cube-sm" scroll={false} /></div>
        </div>
      </section>

      <div className="mt-4 space-y-3">
        {sp.sifre && (
          <p role="status" className="flex items-start gap-2 alert alert-success text-sm text-success">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Şifreniz başarıyla güncellendi.
          </p>
        )}
        {!user.emailVerifiedAt && (
          <div role="alert" className="flex items-start gap-3 alert alert-warning text-sm">
            <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="font-semibold text-warning">E-posta adresiniz doğrulanmamış</p>
              <p className="text-muted"><strong>{user.email}</strong> adresine gönderilen bağlantıya tıklayarak doğrulayın. Doğrulanmadan etkinliklere başvuru yapılamaz.</p>
            </div>
          </div>
        )}
        {pending.map((inv) => (
          <div key={inv.id} className="flex flex-wrap items-center gap-3 alert alert-brand text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{inv.application.event.name} — başvurunuz kabul edildi!</p>
              <p className="text-muted">Katılımınızı <strong>{fmtDateTime(inv.deadline)}</strong> tarihine kadar onaylamazsanız hakkınız sona erer.</p>
            </div>
            <Link href="/panel/basvurularim" className="btn-primary btn-sm">Katılımı onayla <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        ))}
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        <section aria-labelledby="ws-baslik">
          <h2 id="ws-baslik" className="eyebrow mb-3">Etkinlik çalışma alanlarım</h2>
          {events.length === 0 ? (
            <EmptyState title="Henüz bir etkinlikte rolün yok" description="Bir etkinliğe başvurup kabul edildiğinde ve katılımını onayladığında etkinlik çalışma alanın burada görünür." icon={<CalendarDays className="h-5 w-5" />} />
          ) : (
            <ul className="grid gap-3">
              {events.map((e) => {
                const roles = user.eventRoles.filter((r) => r.eventId === e.id).map((r) => r.role);
                const ph = eventPhase(e);
                const step = Math.max(0, Math.min(5, ORDER.indexOf(ph)));
                return (
                  <li key={e.id}>
                    <Link href={`/panel/e/${e.id}`} className="ws-card card lift group block p-5 pl-7" style={{ ["--ev" as string]: themes.get(e.id) }}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate font-display text-[19px] font-semibold tracking-tight">{e.name}</h3>
                            <Badge dot tone={ph === "DRAFT" || ph === "ARCHIVED" || ph === "COMPLETED" ? "gray" : ph === "JAM" || ph === "APPLICATION" ? "green" : "brand"}>{PHASE_LABEL[ph]}</Badge>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-muted">Jam {fmtDate(e.jamStart)} – {fmtDate(e.jamEnd)}</p>
                        </div>
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-fg/15 transition-all duration-300 group-hover:border-transparent group-hover:bg-[rgb(var(--coral))] group-hover:text-[rgb(var(--mark-ink))]"><ArrowRight className="nudge h-4 w-4" aria-hidden /></span>
                      </div>
                      <div className="mt-5" aria-label={`Aşama: ${PHASE_LABEL[ph]}`}>
                        <div className="flex gap-1.5">{STEPS.map((l, i) => <span key={l} className="ws-step">{i < step && <i style={{ animationDelay: `${250 + i * 110}ms` }} />}</span>)}</div>
                        <div className="mt-2 grid grid-cols-5 gap-1.5 font-mono text-[9.5px] uppercase tracking-wider text-muted">{STEPS.map((l, i) => <span key={l} className={i === step - 1 ? "font-semibold text-fg" : ""}>{l}</span>)}</div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-1.5">{(roles.length ? [...new Set(roles)].map((r) => ROLE_LABEL[r] ?? r) : ["Sistem yöneticisi"]).map((r) => <Badge key={r}>{r}</Badge>)}</div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="grid gap-6">
          {next && (
            <section className="next-card p-6" aria-labelledby="next-baslik">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]"><Sparkles className="h-3.5 w-3.5" aria-hidden /> Sıradaki adım</p>
              <h2 id="next-baslik" className="mt-3 font-display text-[24px] font-semibold leading-[1.1] tracking-tight">{next.title}</h2>
              <p className="mt-2 text-[14px] font-medium leading-relaxed opacity-80">{next.text}</p>
              <Link href={next.href} className="btn group mt-5 rounded-full bg-[rgb(var(--mark-ink))] px-5 py-2.5 text-[#fffdf9] hover:bg-[rgb(var(--mark-ink)/0.88)]">{next.cta} <ArrowRight className="nudge h-4 w-4" aria-hidden /></Link>
            </section>
          )}
          <section aria-labelledby="open-baslik">
            <h2 id="open-baslik" className="eyebrow mb-3">Başvuruya açık etkinlikler</h2>
            {openEvents.length === 0 ? (
              <p className="card p-5 text-sm text-muted">Şu anda başvuruya açık etkinlik bulunmuyor.</p>
            ) : (
              <ul className="grid gap-3">
                {openEvents.map((e) => (
                  <li key={e.id} className="card p-5">
                    <div className="flex items-center gap-2"><span className="live-dot" aria-hidden /><p className="font-display text-[17px] font-semibold tracking-tight">{e.name}</p></div>
                    <Countdown to={e.applicationEnd.toISOString()} label="Başvuruların kapanmasına" className="mt-4 [&_.text-3xl]:!text-[26px]" />
                    <div className="mt-4">
                      {applied.has(e.id)
                        ? <Link href="/panel/basvurularim" className="btn-secondary btn-sm w-full">Başvurun alındı · Takip et</Link>
                        : <Link href={`/etkinlik/${e.slug}/basvuru`} className="btn-primary btn-sm w-full">Başvur <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
