import { ShieldCheck, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/authz";
import { fmtDate } from "@/lib/format";
import { Card, CardBody, CardHeader, EmptyState, Field, PageHeader, TableWrap } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { purgeTranscriptsAction } from "@/server/admin";
import { RETENTION_DEFAULT_DAYS, retentionCandidates } from "@/server/retention";

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(2)} MB`;

export default async function RetentionPage({ searchParams }: { searchParams: Promise<{ gun?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const days = Math.min(3650, Math.max(30, Number(sp.gun) || RETENTION_DEFAULT_DAYS));
  const { cutoff, rows, files } = await retentionCandidates(days);
  const total = files.reduce((s, f) => s + f.size, 0);
  const due = rows.filter((r) => r.files || r.parsed);

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Kişisel veri saklama"
        description="Arşivlenmiş etkinliklerde, sonuç tarihinden itibaren saklama süresi dolan transkript dosyaları silinir ve transkriptten ayrıştırılan veriler temizlenir. Başvuru kayıtları ve puanlar korunur." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="Süresi dolan transkriptler" description={`Sonuç tarihi ${fmtDate(cutoff)} öncesi olan arşivlenmiş etkinlikler`} icon={<ShieldCheck className="h-4 w-4" />} />
          {due.length === 0 ? (
            <CardBody><EmptyState title="Silinecek transkript yok" description="Saklama süresi dolan arşivlenmiş etkinlik bulunmuyor." /></CardBody>
          ) : (
            <TableWrap>
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border text-left text-xs text-muted"><th className="px-4 py-2.5 font-medium">Etkinlik</th><th className="px-4 py-2.5 font-medium">Sonuç tarihi</th><th className="px-4 py-2.5 text-right font-medium">Başvuru</th><th className="px-4 py-2.5 text-right font-medium">Dosya</th><th className="px-4 py-2.5 text-right font-medium">Boyut</th></tr></thead>
                <tbody>
                  {due.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-2.5 font-medium">{r.name}</td>
                      <td className="px-4 py-2.5 text-muted">{fmtDate(r.resultsAt)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.applications}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.files}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{mb(r.bytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Saklama süresi" />
            <CardBody>
              <form className="space-y-3">
                <Field label="Gün (sonuç tarihinden itibaren)" htmlFor="gun" hint="30 – 3650 gün; varsayılan 365">
                  <input id="gun" name="gun" type="number" min={30} max={3650} defaultValue={days} className="input" />
                </Field>
                <button className="btn-secondary w-full">Önizle</button>
              </form>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Temizlik" description={`${files.length} dosya · ${mb(total)}`} />
            <CardBody>
              {due.length === 0 ? (
                <button type="button" className="btn-secondary w-full" disabled><Trash2 className="h-4 w-4" /> Silinecek dosya yok</button>
              ) : (
                <ActionForm action={purgeTranscriptsAction} confirm={`${files.length} transkript dosyası kalıcı olarak silinecek ve ${due.length} etkinliğin ayrıştırılmış transkript verisi temizlenecek. Bu işlem geri alınamaz. Onaylıyor musunuz?`}>
                  <input type="hidden" name="days" value={days} />
                  <SubmitButton className="btn-danger w-full"><Trash2 className="h-4 w-4" /> Süresi dolanları sil</SubmitButton>
                </ActionForm>
              )}
              <p className="mt-3 text-xs leading-relaxed text-muted">İşlem denetim kayıtlarına yazılır. Süresi dolmamış başka bir başvuruda kullanılan dosyalar silinmez.</p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
