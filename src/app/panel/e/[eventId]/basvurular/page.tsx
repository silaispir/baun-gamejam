import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, Download, Inbox, ListPlus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { APP_STATUS, APP_STATUS_LABEL, CATEGORY_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, Field, PageHeader, Pagination, StatusBadge, TableWrap, Tabs } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { expireInvitations } from "@/server/invitations";
import { createFormField, deleteFormField, moveFormField, setFixedFieldRequired, setFormFieldFlag } from "@/server/applications";
import { FIELD_TYPE_LABEL, FIXED_KEYS, FIXED_OPTIONAL_FIELDS } from "@/components/applications/shared";
import { ci } from "@/lib/db-search";

export const metadata = { title: "Başvurular" };
export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;

type SP = { tab?: string; status?: string; category?: string; faculty?: string; classYear?: string; prev?: string; verified?: string; q?: string; sort?: string; page?: string };

export default async function ApplicationsPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<SP> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const tab = sp.tab === "form" ? "form" : "liste";
  await expireInvitations(eventId).catch(() => 0);
  const base = `/panel/e/${eventId}/basvurular`;

  return (
    <div>
      <PageHeader title="Başvurular" description="Gelen başvuruları incele, filtrele ve başvuru formunu yapılandır."
        actions={<a className="btn-secondary btn-sm" href={`/api/events/${eventId}/applications/export`}><Download className="h-4 w-4" /> CSV dışa aktar</a>} />
      <Tabs active={tab} items={[{ key: "liste", label: "Başvuru listesi", href: `${base}?tab=liste` }, { key: "form", label: "Form alanları", href: `${base}?tab=form` }]} />
      {tab === "liste" ? <ListTab eventId={eventId} sp={sp} /> : <FormTab eventId={eventId} archived={ctx.event.status === "ARCHIVED"} />}
    </div>
  );
}

async function ListTab({ eventId, sp }: { eventId: string; sp: SP }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ApplicationWhereInput = { eventId };
  if (sp.status && (APP_STATUS as readonly string[]).includes(sp.status)) where.status = sp.status;
  if (sp.category === "PROGRAMMER" || sp.category === "DESIGNER") where.category = sp.category;
  if (sp.faculty) where.facultyId = sp.faculty;
  if (sp.classYear && /^[1-6]$/.test(sp.classYear)) where.classYear = Number(sp.classYear);
  if (sp.prev === "1") where.previouslyRejected = true;
  if (sp.verified === "1") where.studentVerified = true;
  if (sp.verified === "0") where.studentVerified = false;
  const q = sp.q?.trim().slice(0, 80);
  if (q) where.OR = [{ fullName: ci(q) }, { studentNo: { contains: q } }];
  const orderBy: Prisma.ApplicationOrderByWithRelationInput[] =
    sp.sort === "gpa" ? [{ gpa: "desc" }, { createdAt: "asc" }] : sp.sort === "score" ? [{ computedScore: "desc" }, { createdAt: "asc" }] : sp.sort === "old" ? [{ createdAt: "asc" }] : [{ createdAt: "desc" }];

  const [total, rows, faculties, byStatus] = await Promise.all([
    db.application.count({ where }),
    db.application.findMany({ where, orderBy, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { faculty: { select: { name: true } }, department: { select: { name: true } } } }),
    db.faculty.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.application.groupBy({ by: ["status"], where: { eventId }, _count: true }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const base = `/panel/e/${eventId}/basvurular`;
  const makeHref = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, tab: "liste", page: String(p) })) if (v) u.set(k, v);
    return `${base}?${u.toString()}`;
  };
  // Huni: filtreden bağımsız, etkinliğin tüm başvuruları
  const statusN = new Map(byStatus.map((s) => [s.status, s._count]));
  const all = byStatus.reduce((s, x) => s + x._count, 0);
  const activeFilters = [sp.status, sp.category, sp.faculty, sp.classYear, sp.prev, sp.verified, q].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Huni */}
      <section className="ink-panel p-6 sm:p-8" aria-label="Başvuru hunisi">
        <div className="grid gap-8 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-12">
          <div>
            <p className="ink-muted font-mono text-[11px] uppercase tracking-[0.16em]">Toplam başvuru</p>
            <p className="big-num mt-3 text-[68px] sm:text-[88px]"><CountUp value={all} duration={1200} /></p>
            <Link href={`${base}?tab=liste`} className="ink-chip mt-4 transition-colors hover:bg-white/15">Tümünü göster <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
          </div>
          <ol className="stagger grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">
            {APP_STATUS.map((s, i) => {
              const n = statusN.get(s) ?? 0;
              const pct = all ? Math.round((n / all) * 100) : 0;
              const on = sp.status === s;
              return (
                <li key={s} className="ink-stat" style={{ ["--i" as string]: i }}>
                  <Link href={`${base}?tab=liste&status=${s}`} aria-current={on ? "true" : undefined} className="group block">
                    <span className={`big-num block text-[34px] transition-colors group-hover:text-[rgb(var(--coral))] ${on ? "text-[rgb(var(--coral))]" : ""}`}><CountUp value={n} duration={1100} /></span>
                    <span className="ink-muted mt-1.5 block font-mono text-[10.5px] uppercase tracking-[0.14em]">{APP_STATUS_LABEL[s]}</span>
                    <span className="mt-3 block h-1 overflow-hidden rounded-full bg-white/15" aria-hidden><span className="bar-fill block h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${pct}%`, animationDelay: `${300 + i * 90}ms` }} /></span>
                    <span className="ink-muted mt-1.5 block text-[11px] tabular-nums">%{pct}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Filtre çubuğu */}
      <form method="get" className="card p-4 sm:p-5" aria-label="Başvuru filtresi">
        <input type="hidden" name="tab" value="liste" />
        <div className="grid gap-3 lg:grid-cols-[1fr_220px_auto] lg:items-end">
          <Field label="Ara" htmlFor="q"><div className="relative"><Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted" /><input id="q" name="q" defaultValue={q} placeholder="Ad veya öğrenci no" className="input !rounded-full pl-10" /></div></Field>
          <Field label="Sıralama" htmlFor="sort"><select id="sort" name="sort" defaultValue={sp.sort ?? ""} className="input !rounded-full"><option value="">Yeni → eski</option><option value="old">Eski → yeni</option><option value="gpa">GNO (yüksek)</option><option value="score">Puan (yüksek)</option></select></Field>
          <div className="flex items-center gap-2">
            <SubmitButton className="btn-primary">Filtrele</SubmitButton>
            <Link href={`${base}?tab=liste`} className="btn-ghost">Temizle</Link>
          </div>
        </div>
        <div className="mt-4 border-t border-dashed border-fg/15 pt-4">
          <p className="eyebrow mb-3 flex items-center gap-2"><SlidersHorizontal className="h-3.5 w-3.5" aria-hidden /> Filtreler{activeFilters > 0 && <span className="pop-in rounded-full bg-[rgb(var(--coral))] px-1.5 py-px text-[10px] font-semibold tracking-normal text-[rgb(var(--mark-ink))]">{activeFilters}</span>}<span className="ml-auto normal-case tracking-normal">{total} başvuru</span></p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 [&_.input]:!rounded-full [&_.label]:text-xs [&_.label]:text-muted">
            <Field label="Durum" htmlFor="status"><select id="status" name="status" defaultValue={sp.status ?? ""} className="input"><option value="">Tümü</option>{APP_STATUS.map((s) => <option key={s} value={s}>{APP_STATUS_LABEL[s]}</option>)}</select></Field>
            <Field label="Kategori" htmlFor="category"><select id="category" name="category" defaultValue={sp.category ?? ""} className="input"><option value="">Tümü</option><option value="PROGRAMMER">Programcı</option><option value="DESIGNER">Tasarımcı</option></select></Field>
            <Field label="Fakülte" htmlFor="faculty"><select id="faculty" name="faculty" defaultValue={sp.faculty ?? ""} className="input"><option value="">Tümü</option>{faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
            <Field label="Sınıf" htmlFor="classYear"><select id="classYear" name="classYear" defaultValue={sp.classYear ?? ""} className="input"><option value="">Tümü</option>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}. sınıf</option>)}</select></Field>
            <Field label="Önceki ret" htmlFor="prev"><select id="prev" name="prev" defaultValue={sp.prev ?? ""} className="input"><option value="">Farketmez</option><option value="1">Daha önce reddedilmiş</option></select></Field>
            <Field label="Öğrenci doğrulama" htmlFor="verified"><select id="verified" name="verified" defaultValue={sp.verified ?? ""} className="input"><option value="">Farketmez</option><option value="1">Doğrulandı</option><option value="0">Doğrulanmadı</option></select></Field>
          </div>
        </div>
      </form>

      {rows.length === 0 ? (
        <EmptyState title="Başvuru bulunamadı" description="Filtreleri değiştirin veya başvuru dönemini bekleyin." icon={<Inbox className="h-5 w-5" />} />
      ) : (
        <Card>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Aday</th><th>Kategori</th><th>Bölüm</th><th>Sınıf</th><th>GNO</th><th>Puan</th><th>Durum</th><th>Tarih</th><th /></tr></thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={a.fullName} size={34} />
                        <div className="min-w-0"><div className="whitespace-nowrap font-medium">{a.fullName}</div><div className="font-mono text-[11px] text-muted">{a.studentNo}</div></div>
                      </div>
                    </td>
                    <td>{CATEGORY_LABEL[a.category]}</td>
                    <td className="max-w-[200px]"><div className="truncate" title={a.department.name}>{a.department.name}</div><div className="truncate text-xs text-muted" title={a.faculty.name}>{a.faculty.name}</div></td>
                    <td>{a.classYear}</td>
                    <td className="font-mono tabular-nums">{a.gpa.toFixed(2)}</td>
                    <td className="tabular-nums">
                      {a.computedScore == null ? "—" : (
                        <div className="flex items-center gap-2"><strong className="font-mono text-[14px]">{a.computedScore.toFixed(1)}</strong><span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-surface-2 sm:block" aria-hidden><span className="bar-fill block h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${Math.max(0, Math.min(100, a.computedScore))}%` }} /></span></div>
                      )}
                    </td>
                    <td><div className="flex flex-wrap gap-1"><StatusBadge status={a.status} labels={APP_STATUS_LABEL} />{a.studentVerified && <Badge tone="green">Doğrulandı</Badge>}{a.previouslyRejected && <Badge tone="orange">Önceki ret</Badge>}</div></td>
                    <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(a.createdAt)}</td>
                    <td><Link href={`${base}/${a.id}`} className="btn-secondary btn-sm group">İncele <ArrowRight className="nudge h-3.5 w-3.5" aria-hidden /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={page} pageCount={pageCount} makeHref={makeHref} />
        </Card>
      )}
    </div>
  );
}

async function FormTab({ eventId, archived }: { eventId: string; archived: boolean }) {
  const fields = await db.formField.findMany({ where: { eventId }, orderBy: [{ order: "asc" }, { label: "asc" }] });
  const fixedMap = new Map(fields.filter((f) => FIXED_KEYS.includes(f.key)).map((f) => [f.key, f]));
  const custom = fields.filter((f) => !FIXED_KEYS.includes(f.key));
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_380px]">
      <div className="min-w-0 space-y-10">
        <section aria-labelledby="sabit-baslik">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="sabit-baslik">Sabit alanlar</h2></div>
          <p className="mb-4 max-w-2xl text-sm leading-relaxed text-muted">Ad, öğrenci no, telefon, e-posta, fakülte, bölüm, sınıf, GNO, kategori ve transkript her zaman zorunludur. Aşağıdaki alanların zorunluluğunu ayarlayabilirsiniz.</p>
          <ul className="stagger grid gap-2.5">
            {FIXED_OPTIONAL_FIELDS.map((f, i) => {
              const req = fixedMap.get(f.key)?.required ?? false;
              return (
                <li key={f.key} className="tile flex flex-wrap items-center justify-between gap-3 !py-3 text-sm" style={{ ["--i" as string]: i }}>
                  <div className="min-w-0"><div className="font-medium">{f.label}</div><div className="text-xs text-muted">{f.hint}</div></div>
                  <div className="flex items-center gap-2">
                    <Badge dot tone={req ? "red" : "gray"}>{req ? "Zorunlu" : "İsteğe bağlı"}</Badge>
                    {!archived && <ActionButton action={setFixedFieldRequired} fields={{ eventId, key: f.key, value: req ? "0" : "1" }}>{req ? "İsteğe bağlı yap" : "Zorunlu yap"}</ActionButton>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="ozel-baslik">
          <div className="sec-head"><span className="sec-no">02</span><h2 id="ozel-baslik">Etkinliğe özel alanlar</h2></div>
          <p className="mb-4 text-sm text-muted">Başvuru formunun sonunda “Ek sorular” olarak görünür.</p>
          {custom.length === 0 ? (
            <EmptyState title="Özel alan yok" description="Aşağıdaki formla yeni bir alan ekleyin." />
          ) : (
            <ol className="stagger grid gap-2.5">
              {custom.map((f, i) => (
                <li key={f.id} className="tile grid gap-3 text-sm sm:grid-cols-[auto_1fr]" style={{ ["--i" as string]: i }}>
                  <span className="big-num text-[26px] text-fg/20" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><span className="font-medium">{f.label}</span> <span className="text-xs text-muted">· {FIELD_TYPE_LABEL[f.type] ?? f.type}</span></div>
                      <div className="flex gap-1.5"><Badge dot tone={f.enabled ? "green" : "gray"}>{f.enabled ? "Aktif" : "Pasif"}</Badge><Badge tone={f.required ? "red" : "gray"}>{f.required ? "Zorunlu" : "İsteğe bağlı"}</Badge></div>
                    </div>
                    {!archived && (
                      <div className="flex flex-wrap items-center gap-2">
                        <ActionButton action={setFormFieldFlag} fields={{ eventId, fieldId: f.id, flag: "enabled", value: f.enabled ? "0" : "1" }}>{f.enabled ? "Pasifleştir" : "Etkinleştir"}</ActionButton>
                        <ActionButton action={setFormFieldFlag} fields={{ eventId, fieldId: f.id, flag: "required", value: f.required ? "0" : "1" }}>{f.required ? "İsteğe bağlı yap" : "Zorunlu yap"}</ActionButton>
                        {i > 0 && <ActionButton action={moveFormField} fields={{ eventId, fieldId: f.id, dir: "up" }} className="btn-ghost btn-sm"><ArrowUp className="h-3.5 w-3.5" /></ActionButton>}
                        {i < custom.length - 1 && <ActionButton action={moveFormField} fields={{ eventId, fieldId: f.id, dir: "down" }} className="btn-ghost btn-sm"><ArrowDown className="h-3.5 w-3.5" /></ActionButton>}
                        <span className="ml-auto" />
                        <ActionButton action={deleteFormField} fields={{ eventId, fieldId: f.id }} className="btn-danger btn-sm" confirm={`"${f.label}" alanı silinecek. Mevcut başvurulardaki cevaplar saklanır ama formda görünmez. Emin misiniz?`}><Trash2 className="h-3.5 w-3.5" /></ActionButton>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {!archived && (
        <aside className="card p-5 sm:p-6 lg:sticky lg:top-24" aria-labelledby="yeni-alan-baslik">
          <div className="mb-5 flex items-center gap-3">
            <span className="kit-ico h-10 w-10"><ListPlus className="h-4 w-4" aria-hidden /></span>
            <h2 id="yeni-alan-baslik" className="font-display text-[19px] font-semibold tracking-tight">Yeni alan ekle</h2>
          </div>
          <ActionForm action={createFormField} resetOnSuccess className="space-y-4">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Soru / etiket" htmlFor="label" required><input id="label" name="label" required minLength={2} maxLength={80} className="input" placeholder="Örn. Daha önce game jam'e katıldın mı?" /></Field>
            <Field label="Alan türü" htmlFor="type"><select id="type" name="type" className="input" defaultValue="text">{Object.entries(FIELD_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Seçenekler" htmlFor="options" hint="Yalnızca “Seçim listesi” için: her satıra bir seçenek (en az 2)."><textarea id="options" name="options" rows={3} className="input" maxLength={2000} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="required" className="h-4 w-4 accent-[rgb(var(--brand))]" /> Zorunlu alan</label>
            <SubmitButton>Alan ekle</SubmitButton>
          </ActionForm>
        </aside>
      )}
    </div>
  );
}
