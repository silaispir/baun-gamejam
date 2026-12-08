import Link from "next/link";
import { Award, Download, ShieldCheck } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { CERT_TYPE_LABEL } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { Card, CardBody, PageHeader, Badge, EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";

type C = { id: string; code: string; type: string; title: string; issuedAt: Date; revokedAt: Date | null };
function CertList({ items, eventLabel }: { items: (C & { event?: { name: string; year: number } })[]; eventLabel?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((c) => (
        <Card key={c.id} className={c.revokedAt ? "opacity-80" : ""}>
          <CardBody className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{CERT_TYPE_LABEL[c.type] ?? c.type}</div>
                {(c.type === "AWARD" || eventLabel) && <div className="text-sm text-muted">{c.type === "AWARD" ? c.title : ""}{eventLabel && c.event ? `${c.type === "AWARD" ? " • " : ""}${c.event.name} (${c.event.year})` : ""}</div>}
              </div>
              {c.revokedAt ? <Badge tone="red">İptal edildi</Badge> : <Badge tone="green">Geçerli</Badge>}
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div><dt className="text-muted">Düzenlenme</dt><dd className="font-medium">{fmtDate(c.issuedAt)}</dd></div>
              <div><dt className="text-muted">Belge kodu</dt><dd className="font-mono font-medium">{c.code}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2">
              {!c.revokedAt && <a href={`/api/certificates/${c.code}/pdf`} target="_blank" rel="noopener" className="btn-primary btn-sm"><Download className="h-3.5 w-3.5" /> PDF indir</a>}
              <Link href={`/dogrula/${c.code}`} target="_blank" className="btn-secondary btn-sm"><ShieldCheck className="h-3.5 w-3.5" /> Doğrulama</Link>
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"]);
  const [mine, past] = await Promise.all([
    db.certificate.findMany({ where: { userId: ctx.user.id, eventId }, orderBy: { issuedAt: "desc" } }),
    db.certificate.findMany({ where: { userId: ctx.user.id, eventId: { not: eventId } }, orderBy: { issuedAt: "desc" }, include: { event: { select: { name: true, year: true } } } }),
  ]);
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Game Jam" title="Belgelerim" description="Katılım, teşekkür ve ödül belgelerinizi indirin; belge kodu ile herkes doğrulayabilir." />
      <section>
        <h2 className="mb-3 text-lg font-semibold">{ctx.event.name}</h2>
        {mine.length === 0 ? <EmptyState title="Bu etkinlik için belgeniz yok" description="Belgeler etkinlik tamamlandığında organizatörler tarafından tanımlanır." icon={<Award className="h-5 w-5" />} /> : <CertList items={mine} />}
      </section>
      {past.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Geçmiş etkinliklerdeki belgelerim</h2>
          <CertList items={past} eventLabel />
        </section>
      )}
    </div>
  );
}
