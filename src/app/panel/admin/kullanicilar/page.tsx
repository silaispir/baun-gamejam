import Link from "next/link";
import { KeyRound, Search, ShieldCheck, ShieldOff, Unlock, UserCheck, UserX } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { ActionButton } from "@/components/ui/client";
import { Avatar, Badge, Card, EmptyState, PageHeader, Pagination } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { sendResetLinkAction, setUserActiveAction, setUserAdminAction, unlockUserAction } from "@/server/admin";
import { ci } from "@/lib/db-search";

const PER = 20;
const maskPhone = (p: string | null) => (p ? `•••• ${p.replace(/\D/g, "").slice(-2)}` : "—");
const maskNo = (n: string | null) => (n ? `${"•".repeat(Math.max(0, n.length - 3))}${n.slice(-3)}` : "—");

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; sayfa?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const where = q ? { OR: [{ name: ci(q) }, { email: ci(q.toLowerCase()) }] } : {};
  const total = await db.user.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / PER));
  const page = Math.min(pageCount, Math.max(1, Number(sp.sayfa) || 1));
  const users = await db.user.findMany({ where, orderBy: [{ createdAt: "desc" }], skip: (page - 1) * PER, take: PER,
    select: { id: true, name: true, email: true, phone: true, studentNo: true, systemRole: true, isActive: true, emailVerifiedAt: true, lockedUntil: true, createdAt: true } });
  const href = (p: number) => `/panel/admin/kullanicilar?${new URLSearchParams({ ...(q ? { q } : {}), sayfa: String(p) })}`;
  const now = new Date();

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Kullanıcılar" description={`${total} kullanıcı. Telefon ve öğrenci numarası maskelenir.`} />
      <form method="get" role="search" className="mb-4 flex gap-2">
        <div className="relative flex-1 sm:max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden /><input name="q" defaultValue={q} placeholder="Ad veya e-posta ara…" aria-label="Kullanıcı ara" className="input pl-9" /></div>
        <button className="btn-primary">Ara</button>{q && <Link href="/panel/admin/kullanicilar" className="btn-ghost">Temizle</Link>}
      </form>
      <Card>
        {users.length === 0 ? <div className="p-5"><EmptyState title="Kullanıcı bulunamadı" description={q ? "Aramanızla eşleşen kullanıcı yok." : undefined} /></div> : (
          <ul className="divide-y divide-border">
            <li className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 bg-surface-2/50 px-5 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted lg:grid" aria-hidden>
              <span>Kullanıcı</span><span>Durum · kayıt</span><span className="text-right">İşlemler</span>
            </li>
            {users.map((u) => {
              const self = u.id === me.id, locked = !!u.lockedUntil && u.lockedUntil > now;
              return (
                <li key={u.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={u.name} size={36} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{u.name}{self && <span className="text-xs font-normal text-muted"> (siz)</span>}</div>
                      <div className="truncate text-xs text-muted">{u.email}</div>
                      <div className="mt-0.5 flex gap-3 font-mono text-[11px] text-muted"><span title="Telefon (maskeli)">Tel {maskPhone(u.phone)}</span><span title="Öğrenci no (maskeli)">No {maskNo(u.studentNo)}</span></div>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap gap-1">
                      {u.systemRole === "ADMIN" && <Badge tone="red">Yönetici</Badge>}
                      <Badge dot tone={u.isActive ? "green" : "gray"}>{u.isActive ? "Aktif" : "Pasif"}</Badge>
                      {!u.emailVerifiedAt && <Badge tone="yellow">Doğrulanmadı</Badge>}
                      {locked && <Badge tone="orange">Kilitli</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-muted">{fmtDateTime(u.createdAt)}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 lg:justify-end">
                    {!self && (u.isActive
                      ? <ActionButton action={setUserActiveAction} fields={{ userId: u.id, active: "0" }} className="btn-danger btn-sm" confirm={`${u.name} pasifleştirilecek ve tüm oturumları kapatılacak. Emin misiniz?`}><UserX className="h-3.5 w-3.5" aria-hidden /> Pasifleştir</ActionButton>
                      : <ActionButton action={setUserActiveAction} fields={{ userId: u.id, active: "1" }} className="btn-secondary btn-sm"><UserCheck className="h-3.5 w-3.5" aria-hidden /> Etkinleştir</ActionButton>)}
                    {!self && (u.systemRole === "ADMIN"
                      ? <ActionButton action={setUserAdminAction} fields={{ userId: u.id, admin: "0" }} className="btn-secondary btn-sm" confirm={`${u.name} kullanıcısının yönetici yetkisi alınsın mı?`}><ShieldOff className="h-3.5 w-3.5" aria-hidden /> Yetkiyi al</ActionButton>
                      : <ActionButton action={setUserAdminAction} fields={{ userId: u.id, admin: "1" }} className="btn-secondary btn-sm" confirm={`${u.name} kullanıcısına TAM YÖNETİCİ yetkisi verilsin mi?`}><ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Yönetici yap</ActionButton>)}
                    {u.isActive && <ActionButton action={sendResetLinkAction} fields={{ userId: u.id }} className="btn-ghost btn-sm" confirm={`${u.name} adresine şifre sıfırlama bağlantısı gönderilsin mi?`}><KeyRound className="h-3.5 w-3.5" aria-hidden /> Şifre sıfırla</ActionButton>}
                    {locked && <ActionButton action={unlockUserAction} fields={{ userId: u.id }} className="btn-ghost btn-sm"><Unlock className="h-3.5 w-3.5" aria-hidden /> Kilidi kaldır</ActionButton>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={page} pageCount={pageCount} makeHref={href} />
      </Card>
    </>
  );
}
