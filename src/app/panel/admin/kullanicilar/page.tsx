import Link from "next/link";
import { KeyRound, Search, ShieldCheck, ShieldOff, Unlock, UserCheck, UserX } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { ActionButton } from "@/components/ui/client";
import { Badge, Card, EmptyState, PageHeader, Pagination, TableWrap } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { sendResetLinkAction, setUserActiveAction, setUserAdminAction, unlockUserAction } from "@/server/admin";

const PER = 20;
const maskPhone = (p: string | null) => (p ? `••• ••• •• ${p.replace(/\D/g, "").slice(-2)}` : "—");
const maskNo = (n: string | null) => (n ? `${"•".repeat(Math.max(0, n.length - 3))}${n.slice(-3)}` : "—");

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; sayfa?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const where = q ? { OR: [{ name: { contains: q } }, { email: { contains: q.toLowerCase() } }] } : {};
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
          <TableWrap>
            <table className="table">
              <thead><tr><th>Kullanıcı</th><th>Telefon</th><th>Öğrenci no</th><th>Durum</th><th>Kayıt</th><th className="text-right">İşlemler</th></tr></thead>
              <tbody>
                {users.map((u) => {
                  const self = u.id === me.id, locked = !!u.lockedUntil && u.lockedUntil > now;
                  return (
                    <tr key={u.id}>
                      <td><div className="font-medium">{u.name}{self && <span className="text-xs text-muted"> (siz)</span>}</div><div className="text-xs text-muted">{u.email}</div></td>
                      <td className="font-mono text-xs">{maskPhone(u.phone)}</td>
                      <td className="font-mono text-xs">{maskNo(u.studentNo)}</td>
                      <td><div className="flex flex-wrap gap-1">
                        {u.systemRole === "ADMIN" && <Badge tone="red">Yönetici</Badge>}
                        <Badge tone={u.isActive ? "green" : "gray"}>{u.isActive ? "Aktif" : "Pasif"}</Badge>
                        {!u.emailVerifiedAt && <Badge tone="yellow">Doğrulanmadı</Badge>}
                        {locked && <Badge tone="orange">Kilitli</Badge>}
                      </div></td>
                      <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(u.createdAt)}</td>
                      <td><div className="flex flex-wrap justify-end gap-1.5">
                        {!self && (u.isActive
                          ? <ActionButton action={setUserActiveAction} fields={{ userId: u.id, active: "0" }} className="btn-danger btn-sm" confirm={`${u.name} pasifleştirilecek ve tüm oturumları kapatılacak. Emin misiniz?`}><UserX className="h-3.5 w-3.5" aria-hidden /> Pasifleştir</ActionButton>
                          : <ActionButton action={setUserActiveAction} fields={{ userId: u.id, active: "1" }} className="btn-secondary btn-sm"><UserCheck className="h-3.5 w-3.5" aria-hidden /> Etkinleştir</ActionButton>)}
                        {!self && (u.systemRole === "ADMIN"
                          ? <ActionButton action={setUserAdminAction} fields={{ userId: u.id, admin: "0" }} className="btn-secondary btn-sm" confirm={`${u.name} kullanıcısının yönetici yetkisi alınsın mı?`}><ShieldOff className="h-3.5 w-3.5" aria-hidden /> Yetkiyi al</ActionButton>
                          : <ActionButton action={setUserAdminAction} fields={{ userId: u.id, admin: "1" }} className="btn-secondary btn-sm" confirm={`${u.name} kullanıcısına TAM YÖNETİCİ yetkisi verilsin mi?`}><ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Yönetici yap</ActionButton>)}
                        {u.isActive && <ActionButton action={sendResetLinkAction} fields={{ userId: u.id }} className="btn-ghost btn-sm" confirm={`${u.name} adresine şifre sıfırlama bağlantısı gönderilsin mi?`}><KeyRound className="h-3.5 w-3.5" aria-hidden /> Şifre sıfırla</ActionButton>}
                        {locked && <ActionButton action={unlockUserAction} fields={{ userId: u.id }} className="btn-ghost btn-sm"><Unlock className="h-3.5 w-3.5" aria-hidden /> Kilidi kaldır</ActionButton>}
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
        <Pagination page={page} pageCount={pageCount} makeHref={href} />
      </Card>
    </>
  );
}
