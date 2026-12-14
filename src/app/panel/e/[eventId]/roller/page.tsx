import { Lock, Trash2, UserPlus, UserRoundPlus } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { ROLE_LABEL } from "@/lib/constants";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { Avatar, Badge, EmptyState, Field, PageHeader } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { addRoleAction, createStaffAction, removeRoleAction } from "@/server/events";

const ASSIGNABLE = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY"] as const;

export default async function RolesPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const archived = ctx.event.status === "ARCHIVED";
  const rows = await db.eventRole.findMany({
    where: { eventId, active: true }, orderBy: { createdAt: "asc" },
    select: { id: true, role: true, user: { select: { id: true, name: true, email: true, isActive: true } } },
  });
  const people = new Map<string, { user: (typeof rows)[number]["user"]; roles: { id: string; role: string }[] }>();
  for (const r of rows) {
    const p = people.get(r.user.id) ?? { user: r.user, roles: [] };
    p.roles.push({ id: r.id, role: r.role });
    people.set(r.user.id, p);
  }
  const list = [...people.values()].filter((p) => p.roles.some((r) => r.role !== "PARTICIPANT")).sort((a, b) => a.user.name.localeCompare(b.user.name, "tr"));
  const participants = [...people.values()].filter((p) => p.roles.every((r) => r.role === "PARTICIPANT"));
  const roleSelect = (
    <select name="role" className="input" defaultValue="INSTRUCTOR" aria-label="Rol">
      {ASSIGNABLE.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
    </select>
  );

  const roleN = (role: string) => [...people.values()].filter((p) => p.roles.some((r) => r.role === role)).length;
  const label = "ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]";

  return (
    <>
      <PageHeader title="Ekip ve roller" description="Organizatör, eğitmen, yardımcı ve jüri atamaları. Katılımcı rolü kabul akışıyla otomatik verilir." />
      {archived && <p role="status" className="mb-6 flex items-center gap-2 alert alert-brand text-sm text-brand"><Lock className="h-4 w-4" aria-hidden /> Arşivlenmiş etkinlikte roller değiştirilemez.</p>}

      {/* Rol dağılımı */}
      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Rol dağılımı">
        <div className="grid gap-8 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-14">
          <div>
            <p className="big-num text-[72px] sm:text-[88px]"><CountUp value={list.length} duration={1200} /></p>
            <p className={`${label} mt-2`}>Ekip üyesi</p>
          </div>
          <dl className="stagger grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-5">
            {[...ASSIGNABLE, "PARTICIPANT" as const].map((r, i) => (
              <div key={r} className="ink-stat" style={{ ["--i" as string]: i }}>
                <dd className={`big-num text-[34px] ${r === "PARTICIPANT" ? "text-[rgb(var(--coral))]" : ""}`}><CountUp value={r === "PARTICIPANT" ? participants.length : roleN(r)} duration={1100} /></dd>
                <dt className={`${label} mt-1.5`}>{ROLE_LABEL[r]}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="ekip-baslik">
            <div className="sec-head"><span className="sec-no">01</span><h2 id="ekip-baslik">Etkinlik ekibi</h2></div>
            <p className="-mt-1 mb-4 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">{`${list.length} kişi`}</p>
            {list.length === 0 ? <EmptyState title="Ekip üyesi yok" /> : (
              <ul className="stagger grid gap-2.5">
                {list.map(({ user, roles }, i) => (
                  <li key={user.id} className="tile tile-hover flex flex-wrap items-center gap-3 !py-3" style={{ ["--i" as string]: Math.min(i, 10) }}>
                    <Avatar name={user.name} size={40} />
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{user.name}{user.id === ctx.user.id && <span className="text-xs text-muted"> (siz)</span>}</div><div className="truncate font-mono text-[11px] text-muted">{user.email}{!user.isActive && " · pasif"}</div></div>
                    <div className="flex flex-wrap gap-2">
                      {roles.map((r) => r.role === "PARTICIPANT" ? <Badge key={r.id} tone="gray">{ROLE_LABEL.PARTICIPANT}</Badge> : (
                        <span key={r.id} className="inline-flex items-center gap-1">
                          <Badge dot tone="brand">{ROLE_LABEL[r.role]}</Badge>
                          {!archived && <ActionButton action={removeRoleAction} fields={{ eventId, roleId: r.id }} className="btn-ghost btn-sm !px-1.5 text-danger" confirm={`${user.name} kişisinin "${ROLE_LABEL[r.role]}" rolü kaldırılsın mı?`}><Trash2 className="h-3.5 w-3.5" aria-label={`${ROLE_LABEL[r.role]} rolünü kaldır`} /></ActionButton>}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="katilimci-baslik">
            <div className="sec-head"><span className="sec-no">02</span><h2 id="katilimci-baslik">Katılımcılar</h2></div>
            <p className="-mt-1 mb-4 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">{`${participants.length} kişi — kabul akışıyla otomatik atanır`}</p>
            {participants.length === 0 ? <p className="card p-5 text-sm text-muted">Henüz onaylı katılımcı yok.</p> : (
              <ul className="flex flex-wrap gap-2">
                {participants.map(({ user }) => <li key={user.id} className="flex max-w-full items-center gap-2 rounded-full border border-fg/10 bg-surface py-1 pl-1 pr-3.5 text-sm transition-colors hover:border-[rgb(var(--coral)/0.6)]"><Avatar name={user.name} size={28} /><span className="truncate">{user.name}</span></li>)}
              </ul>
            )}
          </section>
        </div>

        <fieldset disabled={archived} className="min-w-0 space-y-5 border-0 p-0 lg:sticky lg:top-24">
          <div className="card p-5 sm:p-6">
            <div className="mb-1 flex items-center gap-3"><span className="kit-ico h-10 w-10"><UserPlus className="h-4 w-4" aria-hidden /></span><h2 className="font-display text-[19px] font-semibold tracking-tight">Rol ata</h2></div>
            <p className="mb-5 text-[13px] leading-relaxed text-muted">Kayıtlı bir kullanıcıyı e-postasıyla bulun.</p>
            <ActionForm action={addRoleAction} resetOnSuccess className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="E-posta" htmlFor="email" required><input id="email" name="email" type="email" required className="input" placeholder="ad@balikesir.edu.tr" /></Field>
              <Field label="Rol" htmlFor="role-add">{roleSelect}</Field>
              <SubmitButton pendingText="Atanıyor…">Rolü ata</SubmitButton>
            </ActionForm>
          </div>
          <details className="card group p-5 sm:p-6" open>
            <summary className="flex cursor-pointer list-none items-center gap-3"><span className="kit-ico h-10 w-10"><UserRoundPlus className="h-4 w-4" aria-hidden /></span><h2 className="font-display text-[19px] font-semibold tracking-tight">Personel hesabı oluştur</h2></summary>
            <p className="mb-5 mt-2 text-[13px] leading-relaxed text-muted">Sistemde hesabı olmayan eğitmen/jüri için. Rastgele şifreli hesap açılır; kişi e-postadaki bağlantıyla şifresini belirler (48 saat).</p>
            <ActionForm action={createStaffAction} resetOnSuccess confirm="Hesap oluşturulacak ve aktivasyon e-postası gönderilecek. Devam edilsin mi?" className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Ad soyad" htmlFor="staff-name" required><input id="staff-name" name="name" required minLength={3} maxLength={80} className="input" /></Field>
              <Field label="E-posta" htmlFor="staff-email" required><input id="staff-email" name="email" type="email" required className="input" /></Field>
              <Field label="Rol" htmlFor="staff-role">{roleSelect}</Field>
              <SubmitButton pendingText="Oluşturuluyor…">Hesap oluştur ve davet et</SubmitButton>
            </ActionForm>
          </details>
        </fieldset>
      </div>
    </>
  );
}
