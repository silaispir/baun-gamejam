import { Lock, Trash2, UserPlus, UserRoundPlus } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { ROLE_LABEL } from "@/lib/constants";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { Avatar, Badge, Card, CardBody, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui";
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

  return (
    <>
      <PageHeader title="Ekip ve roller" description="Organizatör, eğitmen, yardımcı ve jüri atamaları. Katılımcı rolü kabul akışıyla otomatik verilir." />
      {archived && <p role="status" className="mb-6 flex items-center gap-2 rounded-xl border border-brand/25 bg-brand/10 px-4 py-3 text-sm text-brand"><Lock className="h-4 w-4" aria-hidden /> Arşivlenmiş etkinlikte roller değiştirilemez.</p>}

      <fieldset disabled={archived} className="mb-8 grid gap-6 border-0 p-0 lg:grid-cols-2">
        <Card>
          <CardHeader title="Rol ata" description="Kayıtlı bir kullanıcıyı e-postasıyla bulun." icon={<UserPlus className="h-4 w-4" />} />
          <CardBody>
            <ActionForm action={addRoleAction} resetOnSuccess className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="E-posta" htmlFor="email" required><input id="email" name="email" type="email" required className="input" placeholder="ad@balikesir.edu.tr" /></Field>
              <Field label="Rol" htmlFor="role-add">{roleSelect}</Field>
              <SubmitButton pendingText="Atanıyor…">Rolü ata</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Personel hesabı oluştur" description="Sistemde hesabı olmayan eğitmen/jüri için. Rastgele şifreli hesap açılır; kişi e-postadaki bağlantıyla şifresini belirler (48 saat)." icon={<UserRoundPlus className="h-4 w-4" />} />
          <CardBody>
            <ActionForm action={createStaffAction} resetOnSuccess confirm="Hesap oluşturulacak ve aktivasyon e-postası gönderilecek. Devam edilsin mi?" className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Ad soyad" htmlFor="staff-name" required><input id="staff-name" name="name" required minLength={3} maxLength={80} className="input" /></Field>
              <Field label="E-posta" htmlFor="staff-email" required><input id="staff-email" name="email" type="email" required className="input" /></Field>
              <Field label="Rol" htmlFor="staff-role">{roleSelect}</Field>
              <SubmitButton pendingText="Oluşturuluyor…">Hesap oluştur ve davet et</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </fieldset>

      <Card>
        <CardHeader title="Etkinlik ekibi" description={`${list.length} kişi`} />
        {list.length === 0 ? <CardBody><EmptyState title="Ekip üyesi yok" /></CardBody> : (
          <ul className="divide-y divide-border">
            {list.map(({ user, roles }) => (
              <li key={user.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Avatar name={user.name} />
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{user.name}{user.id === ctx.user.id && <span className="text-xs text-muted"> (siz)</span>}</div><div className="truncate text-xs text-muted">{user.email}{!user.isActive && " · pasif"}</div></div>
                <div className="flex flex-wrap gap-2">
                  {roles.map((r) => r.role === "PARTICIPANT" ? <Badge key={r.id} tone="gray">{ROLE_LABEL.PARTICIPANT}</Badge> : (
                    <span key={r.id} className="inline-flex items-center gap-1">
                      <Badge tone="brand">{ROLE_LABEL[r.role]}</Badge>
                      {!archived && <ActionButton action={removeRoleAction} fields={{ eventId, roleId: r.id }} className="btn-ghost btn-sm !px-1.5 text-danger" confirm={`${user.name} kişisinin "${ROLE_LABEL[r.role]}" rolü kaldırılsın mı?`}><Trash2 className="h-3.5 w-3.5" aria-label={`${ROLE_LABEL[r.role]} rolünü kaldır`} /></ActionButton>}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Katılımcılar" description={`${participants.length} kişi — kabul akışıyla otomatik atanır`} />
        {participants.length === 0 ? <CardBody><p className="text-sm text-muted">Henüz onaylı katılımcı yok.</p></CardBody> : (
          <ul className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map(({ user }) => <li key={user.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm"><Avatar name={user.name} size={28} /><span className="truncate">{user.name}</span></li>)}
          </ul>
        )}
      </Card>
    </>
  );
}
