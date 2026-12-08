import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, XCircle, SearchX, ShieldAlert } from "lucide-react";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/request";
import { rateLimit } from "@/lib/ratelimit";
import { CERT_TYPE_LABEL } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { Card, CardBody } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Belge doğrulama", robots: { index: false, follow: false } };

function Shell({ tone, icon, title, children }: { tone: "ok" | "bad" | "warn"; icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  const c = { ok: "bg-success/10 text-success", bad: "bg-danger/10 text-danger", warn: "bg-warning/10 text-warning" }[tone];
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card>
        <CardBody className="text-center">
          <div className={`mx-auto mb-4 grid h-16 w-16 place-items-center rounded-xl ${c}`}>{icon}</div>
          <h1 className={`text-xl font-semibold sm:text-2xl ${tone === "ok" ? "text-success" : tone === "bad" ? "text-danger" : ""}`}>{title}</h1>
          {children}
          <div className="mt-6"><Link href="/dogrula" className="link text-sm">Başka bir belgeyi doğrula</Link></div>
        </CardBody>
      </Card>
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).trim().toUpperCase();
  try {
    await rateLimit(`verify:${await clientIp()}`, 60, 3600);
  } catch {
    return <Shell tone="warn" icon={<ShieldAlert className="h-8 w-8" />} title="Çok fazla deneme"><p className="mt-2 text-sm text-muted">Doğrulama sınırına ulaştınız. Lütfen bir süre sonra tekrar deneyin.</p></Shell>;
  }
  const cert = /^[A-Z0-9-]{6,40}$/.test(code)
    ? await db.certificate.findUnique({ where: { code }, select: { type: true, title: true, issuedAt: true, revokedAt: true, user: { select: { name: true } }, event: { select: { name: true, year: true } } } })
    : null;
  if (!cert) {
    return <Shell tone="warn" icon={<SearchX className="h-8 w-8" />} title="Belge bulunamadı"><p className="mt-2 text-sm text-muted">Bu koda ait bir belge kaydı yok. Kodu kontrol edip tekrar deneyin.</p></Shell>;
  }
  if (cert.revokedAt) {
    return (
      <Shell tone="bad" icon={<XCircle className="h-8 w-8" />} title="GEÇERSİZ — iptal edildi">
        <p className="mt-2 text-sm text-muted">Bu belge {fmtDate(cert.revokedAt)} tarihinde iptal edilmiştir.</p>
      </Shell>
    );
  }
  const rows: [string, string][] = [["Ad Soyad", cert.user.name], ["Belge türü", CERT_TYPE_LABEL[cert.type] ?? cert.type], ...(cert.type === "AWARD" ? [["Ödül", cert.title] as [string, string]] : []), ["Etkinlik", `${cert.event.name} (${cert.event.year})`], ["Düzenlenme tarihi", fmtDate(cert.issuedAt)]];
  return (
    <Shell tone="ok" icon={<CheckCircle2 className="h-8 w-8" />} title="Belge geçerli">
      <dl className="mt-5 divide-y divide-border rounded-xl border border-border text-left text-sm">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
      </dl>
    </Shell>
  );
}
