import Link from "next/link";
import { FileBadge, Sparkles, Download, Ban } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { CERT_TYPE_LABEL } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { Card, CardHeader, CardBody, PageHeader, Badge, EmptyState, TableWrap, Pagination, Stat, cn } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { generateCertificates, revokeCertificate, certificatePreview } from "@/server/certificates";

export const dynamic = "force-dynamic";
const PER = 25;

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tur?: string; sayfa?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const type = sp.tur && sp.tur in CERT_TYPE_LABEL ? sp.tur : undefined;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const where = { eventId, ...(type ? { type } : {}) };
  const [preview, total, certs, counts] = await Promise.all([
    certificatePreview(eventId),
    db.certificate.count({ where }),
    db.certificate.findMany({ where, orderBy: [{ issuedAt: "desc" }, { id: "asc" }], skip: (page - 1) * PER, take: PER, include: { user: { select: { name: true } } } }),
    db.certificate.groupBy({ by: ["type"], where: { eventId, revokedAt: null }, _count: { _all: true } }),
  ]);
  const cnt = new Map(counts.map((c) => [c.type, c._count._all]));
  const totalFresh = Object.values(preview).reduce((s, p) => s + p.fresh, 0);
  const href = (t: string | undefined, p = 1) => `/panel/e/${eventId}/sertifikalar?${t ? `tur=${t}&` : ""}sayfa=${p}`;
  const archived = ctx.event.status === "ARCHIVED";

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Yönetim" title="Belge yönetimi" description="Katılım, teşekkür ve ödül belgelerini etkinlik verilerine göre otomatik tanımlayın; gerekirse iptal edin." />

      <Card>
        <CardHeader icon={<Sparkles className="h-4 w-4" />} title="Otomatik belge tanımla" description="Kurallar Etkinlik ayarlarındaki devam eşiği ve teslim şartına göre uygulanır. Tekrar çalıştırmak mükerrer belge üretmez; iptal edilen belgeler yeniden açılmaz." />
        <CardBody className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Object.entries(CERT_TYPE_LABEL).map(([t, label]) => (
              <Stat key={t} label={label} value={preview[t]?.eligible ?? 0} hint={`${preview[t]?.fresh ?? 0} yeni • ${cnt.get(t) ?? 0} aktif belge`} />
            ))}
          </div>
          {archived ? <p className="text-sm text-muted">Arşivlenmiş etkinlikte belge tanımlanamaz.</p> : (
            <ActionForm action={generateCertificates} confirm={`${totalFresh} yeni belge tanımlanacak. Devam edilsin mi?`}>
              <input type="hidden" name="eventId" value={eventId} />
              <SubmitButton pendingText="Tanımlanıyor…" className="btn-primary"><Sparkles className="h-4 w-4" /> Otomatik belge tanımla ({totalFresh} yeni)</SubmitButton>
            </ActionForm>
          )}
        </CardBody>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link href={href(undefined)} className={cn("btn-sm", !type ? "btn-primary" : "btn-secondary")}>Tümü</Link>
        {Object.entries(CERT_TYPE_LABEL).map(([t, l]) => <Link key={t} href={href(t)} className={cn("btn-sm", type === t ? "btn-primary" : "btn-secondary")}>{l}</Link>)}
      </div>

      {certs.length === 0 ? (
        <EmptyState title="Belge yok" description="Yukarıdaki düğmeyle uygun kişiler için belge tanımlayabilirsiniz." icon={<FileBadge className="h-5 w-5" />} />
      ) : (
        <Card>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Ad Soyad</th><th>Tür</th><th>Başlık</th><th>Kod</th><th>Tarih</th><th>Durum</th><th className="text-right">İşlem</th></tr></thead>
              <tbody>
                {certs.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.user.name}</td>
                    <td>{CERT_TYPE_LABEL[c.type] ?? c.type}</td>
                    <td className="text-muted">{c.title}</td>
                    <td className="font-mono text-xs">{c.code}</td>
                    <td>{fmtDate(c.issuedAt)}</td>
                    <td>{c.revokedAt ? <Badge tone="red" className="whitespace-nowrap">İptal: {fmtDate(c.revokedAt)}</Badge> : <Badge tone="green">Geçerli</Badge>}</td>
                    <td className="text-right">
                      {c.revokedAt ? <span className="text-xs text-muted" title={c.revokeReason ?? ""}>{c.revokeReason}</span> : (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <a href={`/api/certificates/${c.code}/pdf`} target="_blank" rel="noopener" className="btn-secondary btn-sm"><Download className="h-3.5 w-3.5" /> PDF</a>
                          {!archived && (
                            <details className="relative">
                              <summary className="btn-ghost btn-sm cursor-pointer list-none text-danger"><Ban className="h-3.5 w-3.5" /> İptal</summary>
                              <div className="absolute right-0 z-10 mt-1 w-72 rounded-xl border border-border bg-surface p-3 text-left shadow-pop">
                                <ActionForm action={revokeCertificate} className="space-y-2" confirm="Belge iptal edilecek ve doğrulama sayfasında geçersiz görünecek. Emin misiniz?">
                                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={c.id} />
                                  <label className="label" htmlFor={`rv-${c.id}`}>İptal gerekçesi (zorunlu)</label>
                                  <textarea id={`rv-${c.id}`} name="reason" className="input min-h-[70px]" required minLength={5} maxLength={300} />
                                  <SubmitButton className="btn-danger btn-sm" pendingText="İptal ediliyor…">Belgeyi iptal et</SubmitButton>
                                </ActionForm>
                              </div>
                            </details>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={page} pageCount={Math.max(1, Math.ceil(total / PER))} makeHref={(p) => href(type, p)} />
        </Card>
      )}
    </div>
  );
}
