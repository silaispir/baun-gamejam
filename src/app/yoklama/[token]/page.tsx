import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, QrCode, TimerOff } from "lucide-react";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import { fmtDateTime } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { joinByQr, getAttendanceConfig } from "@/server/attendance";

export const metadata = { title: "Yoklamaya katıl" };
export const dynamic = "force-dynamic";

function Shell({ icon, title, children, tone = "brand" }: { icon: ReactNode; title: string; children?: ReactNode; tone?: "brand" | "danger" | "success" | "warning" }) {
  const c = { brand: "bg-brand/10 text-brand", danger: "bg-danger/10 text-danger", success: "bg-success/10 text-success", warning: "bg-warning/10 text-warning" }[tone];
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-10">
      <div className="card w-full max-w-sm p-7 text-center">
        <div className={`mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl ${c}`}>{icon}</div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="mt-3 space-y-3 text-sm text-muted">{children}</div>
      </div>
    </main>
  );
}

export default async function QrAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/giris?next=${encodeURIComponent(`/yoklama/${token}`)}`);
  if (user.mustChangePassword) redirect("/hesap/sifre?zorunlu=1");

  // Yalnızca okuma: bu sayfa GET'te hiçbir kayıt oluşturmaz.
  const t = await db.attendanceToken.findUnique({ where: { tokenHash: sha256(token) }, include: { session: { include: { event: { select: { name: true, status: true } } } } } });
  if (!t) return <Shell tone="danger" icon={<AlertTriangle className="h-7 w-7" />} title="Geçersiz kod"><p>Bu yoklama bağlantısı tanınmıyor. Lütfen eğitmenin gösterdiği QR kodu yeniden okutun.</p></Shell>;
  if (t.expiresAt <= new Date()) return <Shell tone="warning" icon={<TimerOff className="h-7 w-7" />} title="Kodun süresi dolmuş"><p>Bu QR kodu artık geçerli değil. Eğitmenden yeni bir kod göstermesini isteyin.</p></Shell>;

  const s = t.session;
  const back = `/panel/e/${s.eventId}/yoklamam`;
  if (t.session.event.status === "ARCHIVED") return <Shell tone="danger" icon={<AlertTriangle className="h-7 w-7" />} title="Etkinlik arşivlendi"><p>Bu etkinlik için yoklama alınamaz.</p></Shell>;
  const role = await db.eventRole.findFirst({ where: { eventId: s.eventId, userId: user.id, role: "PARTICIPANT", active: true } });
  if (!role) return <Shell tone="danger" icon={<AlertTriangle className="h-7 w-7" />} title="Katılım yetkiniz yok"><p>Bu etkinlikte aktif katılımcı olarak kayıtlı değilsiniz; yoklamaya katılamazsınız.</p><Link href="/panel" className="btn-secondary w-full">Panele dön</Link></Shell>;
  const existing = await db.attendance.findUnique({ where: { sessionId_userId: { sessionId: s.id, userId: user.id } } });
  if (existing) return <Shell tone="success" icon={<CheckCircle2 className="h-7 w-7" />} title="Yoklamanız zaten kaydedildi"><p>{s.title}</p><Link href={back} className="btn-secondary w-full">Devam durumumu gör</Link></Shell>;

  const { lateAfterMin } = await getAttendanceConfig(s.eventId);
  const late = Date.now() > s.startsAt.getTime() + lateAfterMin * 60e3;
  return (
    <Shell icon={<QrCode className="h-7 w-7" />} title="Yoklamaya katıl">
      <div className="rounded-xl bg-surface-2 p-3 text-left text-fg"><div className="font-semibold">{s.title}</div><div className="text-xs text-muted">{t.session.event.name} · {fmtDateTime(s.startsAt)} · {s.location}</div></div>
      <p>{user.name} olarak katılıyorsunuz.{late && <span className="mt-1 block text-warning">Oturum başlangıcından {lateAfterMin} dakika geçtiği için “geç katıldı” olarak kaydedilecek.</span>}</p>
      <ActionForm action={joinByQr}>
        <input type="hidden" name="token" value={token} />
        <SubmitButton className="btn-primary w-full" pendingText="Kaydediliyor…">Yoklamaya katıl</SubmitButton>
      </ActionForm>
      <Link href={back} className="link block text-xs">Devam durumuma git</Link>
    </Shell>
  );
}
