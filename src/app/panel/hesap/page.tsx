import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, Field, PageHeader, Badge } from "@/components/ui";
import { updateProfileAction, revokeOtherSessionsAction } from "@/server/auth-actions";
import { ROLE_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Hesabım" };
export default async function AccountPage() {
  const u = await requireUser();
  const sessions = await db.session.findMany({ where: { userId: u.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  const roles = await db.eventRole.findMany({ where: { userId: u.id, active: true }, include: { event: { select: { name: true } } } });
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Hesabım" description="Profil bilgilerini, rollerini ve aktif oturumlarını yönet." />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader title="Profil" />
          <CardBody>
            <ActionForm action={updateProfileAction} className="space-y-4">
              <Field label="Ad soyad" htmlFor="name"><input id="name" name="name" defaultValue={u.name} className="input" required /></Field>
              <Field label="E-posta" htmlFor="email" hint="E-posta adresi değiştirilemez."><input id="email" value={u.email} disabled className="input" /></Field>
              <Field label="Telefon" htmlFor="phone"><input id="phone" name="phone" defaultValue={u.phone ?? ""} className="input" /></Field>
              <Field label="Hakkımda" htmlFor="bio"><textarea id="bio" name="bio" defaultValue={u.bio ?? ""} rows={3} className="input" maxLength={500} /></Field>
              <SubmitButton>Kaydet</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Rollerim" />
            <CardBody className="space-y-2">
              {u.systemRole === "ADMIN" && <Badge tone="red">Sistem Yöneticisi</Badge>}
              {roles.length === 0 && u.systemRole !== "ADMIN" && <p className="text-sm text-muted">Başvuru sahibi / ziyaretçi</p>}
              {roles.map((r) => <div key={r.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{r.event.name}</span><Badge tone="brand">{ROLE_LABEL[r.role]}</Badge></div>)}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Güvenlik" />
            <CardBody className="space-y-3 text-sm">
              <Link href="/hesap/sifre" className="btn-secondary w-full">Şifre değiştir</Link>
              <p className="text-muted">{sessions.length} aktif oturum</p>
              <ul className="space-y-1 text-xs text-muted">{sessions.slice(0, 5).map((s) => <li key={s.id} className="truncate">{fmtDateTime(s.createdAt)} · {s.userAgent?.slice(0, 40) ?? "Bilinmeyen cihaz"}</li>)}</ul>
              <ActionButton action={revokeOtherSessionsAction} className="btn-danger btn-sm w-full" confirm="Diğer tüm cihazlardaki oturumlar kapatılacak. Emin misiniz?">Diğer oturumları kapat</ActionButton>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
