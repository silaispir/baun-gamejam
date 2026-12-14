import Link from "next/link";
import { KeyRound, MonitorSmartphone, ShieldCheck, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, Field, PageHeader, Badge, Avatar } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { updateProfileAction, revokeOtherSessionsAction } from "@/server/auth-actions";
import { ROLE_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Hesabım" };
export default async function AccountPage() {
  const u = await requireUser();
  const sessions = await db.session.findMany({ where: { userId: u.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  const roles = await db.eventRole.findMany({ where: { userId: u.id, active: true }, include: { event: { select: { name: true } } } });
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Hesabım" description="Profil bilgilerini, rollerini ve aktif oturumlarını yönet." />

      <section className="ink-panel mb-8 p-6 sm:p-8" aria-label="Profil özeti">
        <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
          <div className="flex min-w-0 flex-wrap items-center gap-5">
            <span className="pop-in shrink-0 rounded-full ring-4 ring-[rgb(var(--coral))] ring-offset-4 ring-offset-[rgb(var(--mark-ink))]"><Avatar name={u.name} size={76} /></span>
            <div className="min-w-0">
              <p className="break-words font-display text-[28px] font-semibold leading-[1.05] tracking-tight sm:text-[36px]">{u.name}</p>
              <p className="mt-1.5 break-all font-mono text-[12px] ink-muted">{u.email}</p>
              <div className="stagger mt-4 flex flex-wrap gap-2">
                <span className="ink-chip" style={{ ["--i" as string]: 0 }}><span className={`h-1.5 w-1.5 rounded-full ${u.emailVerifiedAt ? "bg-success" : "bg-warning"}`} aria-hidden />{u.emailVerifiedAt ? "E-posta doğrulandı" : "E-posta doğrulanmadı"}</span>
                {u.systemRole === "ADMIN" && <span className="ink-chip" style={{ ["--i" as string]: 1 }}><ShieldCheck className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden />Yönetici</span>}
              </div>
            </div>
          </div>
          <dl className="stagger flex flex-wrap gap-x-7 gap-y-4">
            {[{ l: "Etkinlik rolü", v: roles.length }, { l: "Aktif oturum", v: sessions.length }].map((s, i) => (
              <div key={s.l} className="ink-stat" style={{ ["--i" as string]: i }}>
                <dd className="big-num text-[38px]"><CountUp value={s.v} duration={900} /></dd>
                <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">{s.l}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader title="Profil" icon={<UserRound />} />
          <CardBody>
            <ActionForm action={updateProfileAction} className="grid gap-4 sm:grid-cols-2">
              <Field label="Ad soyad" htmlFor="name"><input id="name" name="name" defaultValue={u.name} className="input" required /></Field>
              <Field label="Telefon" htmlFor="phone"><input id="phone" name="phone" defaultValue={u.phone ?? ""} className="input" /></Field>
              <Field label="E-posta" htmlFor="email" hint="E-posta adresi değiştirilemez." className="sm:col-span-2"><input id="email" value={u.email} disabled className="input" /></Field>
              <Field label="Hakkımda" htmlFor="bio" className="sm:col-span-2"><textarea id="bio" name="bio" defaultValue={u.bio ?? ""} rows={4} className="input" maxLength={500} /></Field>
              <div className="sm:col-span-2"><SubmitButton>Kaydet</SubmitButton></div>
            </ActionForm>
          </CardBody>
        </Card>

        <div className="grid gap-6">
          <Card>
            <CardHeader title="Rollerim" icon={<ShieldCheck />} />
            <CardBody className="stagger space-y-2">
              {u.systemRole === "ADMIN" && <Badge tone="red">Sistem Yöneticisi</Badge>}
              {roles.length === 0 && u.systemRole !== "ADMIN" && <p className="text-sm text-muted">Başvuru sahibi / ziyaretçi</p>}
              {roles.map((r, i) => (
                <div key={r.id} className="tile tile-hover !px-4 !py-3" style={{ ["--i" as string]: i }}>
                  <div className="flex items-center justify-between gap-2 text-sm"><span className="truncate font-medium">{r.event.name}</span><Badge tone="brand">{ROLE_LABEL[r.role]}</Badge></div>
                </div>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Güvenlik" icon={<KeyRound />} />
            <CardBody className="space-y-4 text-sm">
              <Link href="/hesap/sifre" className="btn-secondary w-full">Şifre değiştir</Link>
              <p className="flex items-center gap-2 text-muted"><MonitorSmartphone className="h-4 w-4" aria-hidden />{sessions.length} aktif oturum</p>
              <ul className="tl text-xs text-muted">{sessions.slice(0, 5).map((s, i) => <li key={s.id} data-on={i === 0 ? "" : undefined} className="min-w-0" style={{ ["--i" as string]: i }}><span className="block truncate pt-0.5">{fmtDateTime(s.createdAt)} · {s.userAgent?.slice(0, 40) ?? "Bilinmeyen cihaz"}</span></li>)}</ul>
              <ActionButton action={revokeOtherSessionsAction} className="btn-danger btn-sm w-full" confirm="Diğer tüm cihazlardaki oturumlar kapatılacak. Emin misiniz?">Diğer oturumları kapat</ActionButton>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
