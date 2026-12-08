import { Building2, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { createDepartmentAction, createFacultyAction, deleteDepartmentAction, deleteFacultyAction, renameDepartmentAction, renameFacultyAction } from "@/server/admin";

export default async function FacultiesPage() {
  await requireAdmin();
  const faculties = await db.faculty.findMany({
    orderBy: { name: "asc" },
    include: { departments: { orderBy: { name: "asc" }, include: { _count: { select: { applications: true } } } }, _count: { select: { applications: true } } },
  });
  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Fakülte ve bölümler" description="Başvuru formundaki fakülte/bölüm seçenekleri buradan yönetilir. Başvurusu olan kayıtlar silinemez." />
      <Card className="mb-6">
        <CardBody>
          <ActionForm action={createFacultyAction} resetOnSuccess className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1"><label htmlFor="fname" className="label">Yeni fakülte</label><input id="fname" name="name" required minLength={2} maxLength={120} className="input" placeholder="Örn. Mühendislik Fakültesi" /></div>
            <SubmitButton pendingText="Ekleniyor…"><Plus className="h-4 w-4" aria-hidden /> Fakülte ekle</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
      {faculties.length === 0 ? <EmptyState icon={<Building2 className="h-5 w-5" />} title="Fakülte tanımlı değil" description="Başvuru formunun çalışması için en az bir fakülte ve bölüm ekleyin." /> : (
        <div className="space-y-6">
          {faculties.map((f) => (
            <Card key={f.id}>
              <CardHeader title={f.name} description={`${f.departments.length} bölüm · ${f._count.applications} başvuru`} icon={<Building2 className="h-4 w-4" />}
                action={<ActionButton action={deleteFacultyAction} fields={{ id: f.id }} className="btn-danger btn-sm" confirm={`"${f.name}" ve tüm bölümleri silinecek. Bu işlem geri alınamaz. Emin misiniz?`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Fakülteyi sil</ActionButton>} />
              <CardBody className="space-y-4">
                <ActionForm action={renameFacultyAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={f.id} />
                  <div className="min-w-[220px] flex-1"><label htmlFor={`fr-${f.id}`} className="label">Fakülte adı</label><input id={`fr-${f.id}`} name="name" defaultValue={f.name} required minLength={2} maxLength={120} className="input" /></div>
                  <SubmitButton className="btn-secondary btn-sm">Yeniden adlandır</SubmitButton>
                </ActionForm>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {f.departments.length === 0 && <li className="px-4 py-3 text-sm text-muted">Bu fakültede bölüm yok.</li>}
                  {f.departments.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                      <ActionForm action={renameDepartmentAction} className="flex min-w-[220px] flex-1 items-center gap-2" showSuccess={false}>
                        <input type="hidden" name="id" value={d.id} />
                        <input name="name" defaultValue={d.name} required minLength={2} maxLength={120} aria-label={`${d.name} bölüm adı`} className="input !py-1.5" />
                        <SubmitButton className="btn-ghost btn-sm">Kaydet</SubmitButton>
                      </ActionForm>
                      <Badge>{d._count.applications} başvuru</Badge>
                      <ActionButton action={deleteDepartmentAction} fields={{ id: d.id }} className="btn-danger btn-sm" confirm={`"${d.name}" bölümü silinsin mi?`}><Trash2 className="h-3.5 w-3.5" aria-label="Bölümü sil" /></ActionButton>
                    </li>
                  ))}
                </ul>
                <ActionForm action={createDepartmentAction} resetOnSuccess className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="facultyId" value={f.id} />
                  <div className="min-w-[220px] flex-1"><label htmlFor={`dn-${f.id}`} className="label">Yeni bölüm</label><input id={`dn-${f.id}`} name="name" required minLength={2} maxLength={120} className="input" placeholder="Örn. Bilgisayar Mühendisliği" /></div>
                  <SubmitButton className="btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" aria-hidden /> Bölüm ekle</SubmitButton>
                </ActionForm>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
