import { Building2, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { createDepartmentAction, createFacultyAction, deleteDepartmentAction, deleteFacultyAction, renameDepartmentAction, renameFacultyAction } from "@/server/admin";

export default async function FacultiesPage() {
  await requireAdmin();
  const faculties = await db.faculty.findMany({
    orderBy: { name: "asc" },
    include: { departments: { orderBy: { name: "asc" }, include: { _count: { select: { applications: true } } } }, _count: { select: { applications: true } } },
  });
  const deptCount = faculties.reduce((s, f) => s + f.departments.length, 0);
  const appCount = faculties.reduce((s, f) => s + f._count.applications, 0);
  const maxApps = Math.max(1, ...faculties.flatMap((f) => f.departments.map((d) => d._count.applications)));
  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Fakülte ve bölümler" description="Başvuru formundaki fakülte/bölüm seçenekleri buradan yönetilir. Başvurusu olan kayıtlar silinemez." />

      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Özet ve yeni fakülte">
        <div className="grid items-end gap-8 lg:grid-cols-[auto_1fr]">
          <dl className="stagger flex flex-wrap gap-x-6 gap-y-4">
            {[{ l: "Fakülte", v: faculties.length }, { l: "Bölüm", v: deptCount }, { l: "Başvuru", v: appCount }].map((x, i) => (
              <div key={x.l} className={i === 0 ? "" : "ink-stat"} style={{ ["--i" as string]: i }}>
                <dd className={`big-num text-[44px] sm:text-[56px] ${i === 0 ? "text-[rgb(var(--coral))]" : ""}`}><CountUp value={x.v} duration={1000} /></dd>
                <dt className="ink-muted mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em]">{x.l}</dt>
              </div>
            ))}
          </dl>
          <ActionForm action={createFacultyAction} resetOnSuccess className="flex flex-wrap items-end gap-3 [&_.alert]:!bg-surface">
            <div className="min-w-[220px] flex-1"><label htmlFor="fname" className="label !text-white/85">Yeni fakülte</label><input id="fname" name="name" required minLength={2} maxLength={120} className="input" placeholder="Örn. Mühendislik Fakültesi" /></div>
            <SubmitButton className="btn rounded-full bg-[rgb(var(--coral))] px-5 text-[rgb(var(--mark-ink))] hover:brightness-105" pendingText="Ekleniyor…"><Plus className="h-4 w-4" aria-hidden /> Fakülte ekle</SubmitButton>
          </ActionForm>
        </div>
      </section>

      {faculties.length === 0 ? <EmptyState icon={<Building2 className="h-5 w-5" />} title="Fakülte tanımlı değil" description="Başvuru formunun çalışması için en az bir fakülte ve bölüm ekleyin." /> : (
        <div className="grid items-start gap-x-8 gap-y-10 xl:grid-cols-2">
          {faculties.map((f, fi) => (
            <section key={f.id} aria-labelledby={`fak-${f.id}`} className="min-w-0">
              <div className="sec-head"><span className="sec-no">{String(fi + 1).padStart(2, "0")}</span><h2 id={`fak-${f.id}`} className="min-w-0 break-words">{f.name}</h2></div>
              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="kit-ico h-9 w-9"><Building2 className="h-4 w-4" aria-hidden /></span>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted">{`${f.departments.length} bölüm · ${f._count.applications} başvuru`}</p>
                  </div>
                  <ActionButton action={deleteFacultyAction} fields={{ id: f.id }} className="btn-danger btn-sm" confirm={`"${f.name}" ve tüm bölümleri silinecek. Bu işlem geri alınamaz. Emin misiniz?`}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Fakülteyi sil</ActionButton>
                </div>
                <div className="space-y-5 p-5">
                  <ActionForm action={renameFacultyAction} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={f.id} />
                    <div className="min-w-[200px] flex-1"><label htmlFor={`fr-${f.id}`} className="label">Fakülte adı</label><input id={`fr-${f.id}`} name="name" defaultValue={f.name} required minLength={2} maxLength={120} className="input" /></div>
                    <SubmitButton className="btn-secondary btn-sm">Yeniden adlandır</SubmitButton>
                  </ActionForm>
                  <ul className="stagger grid gap-2">
                    {f.departments.length === 0 && <li className="rounded-2xl border border-dashed border-fg/15 px-4 py-3 text-sm text-muted">Bu fakültede bölüm yok.</li>}
                    {f.departments.map((d, di) => (
                      <li key={d.id} className="relative flex flex-wrap items-center gap-2 overflow-hidden rounded-2xl border border-fg/10 bg-surface-2/30 px-3 py-2.5 transition-colors hover:border-[rgb(var(--coral)/0.5)]" style={{ ["--i" as string]: Math.min(di, 10) }}>
                        <ActionForm action={renameDepartmentAction} className="flex min-w-[200px] flex-1 items-center gap-2" showSuccess={false}>
                          <input type="hidden" name="id" value={d.id} />
                          <input name="name" defaultValue={d.name} required minLength={2} maxLength={120} aria-label={`${d.name} bölüm adı`} className="input !py-1.5" />
                          <SubmitButton className="btn-ghost btn-sm">Kaydet</SubmitButton>
                        </ActionForm>
                        <Badge>{d._count.applications} başvuru</Badge>
                        <ActionButton action={deleteDepartmentAction} fields={{ id: d.id }} className="btn-danger btn-sm" confirm={`"${d.name}" bölümü silinsin mi?`}><Trash2 className="h-3.5 w-3.5" aria-label="Bölümü sil" /></ActionButton>
                        <span className="bar-fill absolute inset-x-0 bottom-0 h-0.5 bg-[rgb(var(--coral))]" style={{ width: `${(d._count.applications / maxApps) * 100}%` }} aria-hidden />
                      </li>
                    ))}
                  </ul>
                  <ActionForm action={createDepartmentAction} resetOnSuccess className="flex flex-wrap items-end gap-2 border-t border-border/70 pt-4">
                    <input type="hidden" name="facultyId" value={f.id} />
                    <div className="min-w-[200px] flex-1"><label htmlFor={`dn-${f.id}`} className="label">Yeni bölüm</label><input id={`dn-${f.id}`} name="name" required minLength={2} maxLength={120} className="input" placeholder="Örn. Bilgisayar Mühendisliği" /></div>
                    <SubmitButton className="btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" aria-hidden /> Bölüm ekle</SubmitButton>
                  </ActionForm>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
