import { PiggyBank, TrendingUp, TrendingDown, Wallet, Download, Trash2, Plus, Pencil, ExternalLink } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtMoney, fmtDate, fmtDateTime, toLocalInput } from "@/lib/format";
import { Card, CardHeader, CardBody, PageHeader, Stat, Tabs, BarChart, Badge, EmptyState, TableWrap, Field, StatusBadge } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { budgetSummary, EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYOUT_CATEGORY } from "@/server/budget-core";
import { saveSponsor, deleteSponsor, saveBudgetItem, deleteBudgetItem, saveEquipment, deleteEquipment, saveMeal, deleteMeal, saveOrgTask, setOrgTaskStatus, deleteOrgTask } from "@/server/budget";

export const dynamic = "force-dynamic";
const TABS = [
  { key: "ozet", label: "Özet" }, { key: "sponsorlar", label: "Sponsorlar" }, { key: "gelir-gider", label: "Gelir / Gider" },
  { key: "envanter", label: "Envanter" }, { key: "ikram", label: "İkram planı" }, { key: "gorevler", label: "Görevler" },
];
const TASK_LABEL: Record<string, string> = { TODO: "Yapılacak", DOING: "Sürüyor", DONE: "Tamamlandı" };
const kurusToTl = (k: number) => (k / 100).toFixed(2).replace(".", ",");
const todayInput = () => new Date().toISOString().slice(0, 10);

function Del({ action, eventId, id, confirm }: { action: Parameters<typeof ActionButton>[0]["action"]; eventId: string; id: string; confirm: string }) {
  return <ActionButton action={action} fields={{ eventId, id }} className="btn-ghost btn-sm text-danger" confirm={confirm}><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>;
}

type SponsorRow = { id: string; name: string; url: string | null; category: string; cashAmount: number; inKind: string | null; logoUrl: string | null };
function SponsorForm({ eventId, s }: { eventId: string; s?: SponsorRow }) {
  const p = s ? s.id : "new";
  return (
    <ActionForm action={saveSponsor} resetOnSuccess={!s} className="space-y-4">
      <input type="hidden" name="eventId" value={eventId} />{s && <input type="hidden" name="id" value={s.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Sponsor adı" htmlFor={`sn-${p}`} required><input id={`sn-${p}`} name="name" className="input" defaultValue={s?.name} required minLength={2} maxLength={100} /></Field>
        <Field label="Kategori" htmlFor={`sc-${p}`}><input id={`sc-${p}`} name="category" className="input" defaultValue={s?.category ?? "Destekçi"} list="sponsor-cats" maxLength={40} /></Field>
        <Field label="Web sitesi" htmlFor={`su-${p}`}><input id={`su-${p}`} name="url" type="url" className="input" defaultValue={s?.url ?? ""} placeholder="https://" /></Field>
        <Field label="Nakdi destek (TL)" htmlFor={`sm-${p}`}><input id={`sm-${p}`} name="cash" inputMode="decimal" className="input" defaultValue={s ? kurusToTl(s.cashAmount) : "0"} /></Field>
        <Field label="Ayni destek" htmlFor={`sk-${p}`} className="sm:col-span-2"><input id={`sk-${p}`} name="inKind" className="input" defaultValue={s?.inKind ?? ""} maxLength={400} placeholder="Örn. 10 adet monitör" /></Field>
        <Field label="Logo (PNG/JPG/WEBP, ≤5 MB)" htmlFor={`sl-${p}`}><input id={`sl-${p}`} type="file" name="logo" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand" /></Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="asIncome" className="h-4 w-4" /> Nakdi desteği gelir olarak kaydet</label>
      </div>
      <SubmitButton pendingText="Kaydediliyor…">{s ? "Güncelle" : <><Plus className="h-4 w-4" /> Sponsor ekle</>}</SubmitButton>
    </ActionForm>
  );
}

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { eventId } = await params;
  const { tab: t } = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const tab = TABS.some((x) => x.key === t) ? t! : "ozet";
  const base = `/panel/e/${eventId}/butce`;

  return (
    <div>
      <PageHeader eyebrow="Kapanış" title="Bütçe ve kaynak" description="Sponsorlar, gelir-gider, envanter, ikram ve organizatör görevleri."
        actions={<a href={`/api/events/${eventId}/budget/export`} className="btn-secondary btn-sm"><Download className="h-4 w-4" /> Maliyet raporu (CSV)</a>} />
      <Tabs active={tab} items={TABS.map((x) => ({ key: x.key, label: x.label, href: `${base}?tab=${x.key}` }))} />
      {tab === "ozet" && <Summary eventId={eventId} />}
      {tab === "sponsorlar" && <Sponsors eventId={eventId} />}
      {tab === "gelir-gider" && <Items eventId={eventId} />}
      {tab === "envanter" && <Inventory eventId={eventId} />}
      {tab === "ikram" && <Meals eventId={eventId} />}
      {tab === "gorevler" && <Tasks eventId={eventId} />}
      {ctx.event.status === "ARCHIVED" && <p className="mt-4 text-sm text-muted">Arşivlenmiş etkinlikte değişiklik yapılamaz.</p>}
    </div>
  );
}

async function Summary({ eventId }: { eventId: string }) {
  const s = await budgetSummary(eventId);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Toplam gelir" value={fmtMoney(s.income)} icon={<TrendingUp className="h-4 w-4" />} tone="success" />
        <Stat label="Toplam gider" value={fmtMoney(s.expense)} hint={`Eğitmen ücretleri dahil: ${fmtMoney(s.payoutTotal)}`} icon={<TrendingDown className="h-4 w-4" />} tone="danger" />
        <Stat label="Bakiye" value={<span className={s.balance < 0 ? "text-danger" : "text-success"}>{fmtMoney(s.balance)}</span>} icon={<Wallet className="h-4 w-4" />} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Gider kategorileri" icon={<PiggyBank className="h-4 w-4" />} />
          <CardBody>{s.expenseByCategory.length ? <BarChart data={s.expenseByCategory} format={fmtMoney} /> : <EmptyState title="Gider kaydı yok" />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Eğitmen ücretleri (otomatik)" description="Hakediş kayıtlarından hesaplanır; ayrıca girmeniz gerekmez." />
          <CardBody className="space-y-2 text-sm">
            {(["PENDING", "APPROVED", "PAID"] as const).map((k) => (
              <div key={k} className="flex justify-between"><span className="text-muted">{{ PENDING: "Ödeme bekleyen", APPROVED: "Onaylanan", PAID: "Ödenen" }[k]}</span><span className="font-medium tabular-nums">{fmtMoney(s.payoutBy[k] ?? 0)}</span></div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold"><span>Toplam</span><span className="tabular-nums">{fmtMoney(s.payoutTotal)}</span></div>
            <div className="flex justify-between pt-2 text-xs text-muted"><span>Planlanan ikram maliyeti (bilgi, bakiyeye eklenmez)</span><span className="tabular-nums">{fmtMoney(s.plannedMeals)}</span></div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

async function Sponsors({ eventId }: { eventId: string }) {
  const sponsors = await db.sponsor.findMany({ where: { eventId }, orderBy: [{ category: "asc" }, { name: "asc" }] });
  return (
    <div className="space-y-6">
      <datalist id="sponsor-cats">{["Ana", "Altın", "Gümüş", "Bronz", "Destekçi"].map((c) => <option key={c} value={c} />)}</datalist>
      <Card><CardHeader title="Yeni sponsor" /><CardBody><SponsorForm eventId={eventId} /></CardBody></Card>
      {sponsors.length === 0 ? <EmptyState title="Henüz sponsor yok" description="Sponsor ekleyerek nakdi ve ayni destekleri takip edin." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {sponsors.map((s) => (
            <Card key={s.id}>
              <CardBody className="space-y-3">
                <div className="flex items-start gap-3">
                  {s.logoUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={s.logoUrl} alt="" loading="lazy" decoding="async" className="h-14 w-14 rounded-xl border border-border bg-white object-contain p-1" /> : <div className="grid h-14 w-14 place-items-center rounded-xl bg-surface-2 text-xs text-muted">Logo yok</div>}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{s.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5"><Badge tone="brand">{s.category}</Badge>{s.cashAmount > 0 && <Badge tone="green">{fmtMoney(s.cashAmount)}</Badge>}</div>
                    {s.inKind && <p className="mt-1 text-sm text-muted">Ayni: {s.inKind}</p>}
                    {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="link mt-1 inline-flex items-center gap-1 text-xs">{s.url.replace(/^https?:\/\//, "").slice(0, 40)} <ExternalLink className="h-3 w-3" /></a>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <details className="w-full"><summary className="btn-secondary btn-sm inline-flex cursor-pointer list-none"><Pencil className="h-3.5 w-3.5" /> Düzenle</summary><div className="mt-3 rounded-xl border border-border p-3"><SponsorForm eventId={eventId} s={s} /></div></details>
                  <Del action={deleteSponsor} eventId={eventId} id={s.id} confirm={`"${s.name}" silinsin mi? Bağlı gelir kayıtları korunur.`} />
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

async function Items({ eventId }: { eventId: string }) {
  const s = await budgetSummary(eventId);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Yeni gelir / gider" />
        <CardBody>
          <datalist id="cat-list">{[...new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])].map((c) => <option key={c} value={c} />)}</datalist>
          <ActionForm action={saveBudgetItem} resetOnSuccess className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Tür" htmlFor="bi-t"><select id="bi-t" name="type" className="input" defaultValue="EXPENSE"><option value="EXPENSE">Gider</option><option value="INCOME">Gelir</option></select></Field>
            <Field label="Kategori" htmlFor="bi-c" required><input id="bi-c" name="category" list="cat-list" className="input" required maxLength={60} /></Field>
            <Field label="Tutar (TL)" htmlFor="bi-a" required><input id="bi-a" name="amount" inputMode="decimal" className="input" required placeholder="1250,50" /></Field>
            <Field label="Tarih" htmlFor="bi-d"><input id="bi-d" name="date" type="date" className="input" defaultValue={todayInput()} /></Field>
            <Field label="Açıklama" htmlFor="bi-x" required className="lg:col-span-2"><input id="bi-x" name="description" className="input" required maxLength={200} /></Field>
            <div className="sm:col-span-2 lg:col-span-6"><SubmitButton pendingText="Ekleniyor…"><Plus className="h-4 w-4" /> Ekle</SubmitButton></div>
          </ActionForm>
        </CardBody>
      </Card>
      {s.items.length === 0 && s.payoutTotal === 0 ? <EmptyState title="Kayıt yok" description="Gelir ve giderlerinizi ekleyin." /> : (
        <Card>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Tarih</th><th>Tür</th><th>Kategori</th><th>Açıklama</th><th className="text-right">Tutar</th><th /></tr></thead>
              <tbody>
                {s.payoutTotal > 0 && (
                  <tr className="bg-brand/5"><td>—</td><td><Badge tone="red">Gider</Badge></td><td>{PAYOUT_CATEGORY}</td><td className="text-muted">Hakedişlerden otomatik hesaplanır</td><td className="text-right tabular-nums">{fmtMoney(s.payoutTotal)}</td><td /></tr>
                )}
                {s.items.map((i) => (
                  <tr key={i.id}>
                    <td className="whitespace-nowrap">{fmtDate(i.date)}</td>
                    <td><Badge tone={i.type === "INCOME" ? "green" : "red"}>{i.type === "INCOME" ? "Gelir" : "Gider"}</Badge></td>
                    <td>{i.category}</td><td className="text-muted">{i.description}</td>
                    <td className="text-right tabular-nums">{fmtMoney(i.amount)}</td>
                    <td className="text-right"><Del action={deleteBudgetItem} eventId={eventId} id={i.id} confirm="Kayıt silinsin mi?" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      )}
    </div>
  );
}

async function Inventory({ eventId }: { eventId: string }) {
  const [items, teams] = await Promise.all([
    db.equipment.findMany({ where: { eventId }, orderBy: { name: "asc" }, include: { team: { select: { name: true } } } }),
    db.team.findMany({ where: { eventId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const form = (e?: (typeof items)[number]) => {
    const p = e?.id ?? "new";
    return (
      <ActionForm action={saveEquipment} resetOnSuccess={!e} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <input type="hidden" name="eventId" value={eventId} />{e && <input type="hidden" name="id" value={e.id} />}
        <Field label="Ekipman" htmlFor={`eq-n-${p}`} required><input id={`eq-n-${p}`} name="name" className="input" defaultValue={e?.name} required maxLength={100} /></Field>
        <Field label="Seri no" htmlFor={`eq-s-${p}`}><input id={`eq-s-${p}`} name="serialNo" className="input" defaultValue={e?.serialNo ?? ""} maxLength={60} /></Field>
        <Field label="Konum" htmlFor={`eq-l-${p}`}><input id={`eq-l-${p}`} name="location" className="input" defaultValue={e?.location ?? ""} maxLength={100} /></Field>
        <Field label="Tahsis edilen takım" htmlFor={`eq-t-${p}`}>
          <select id={`eq-t-${p}`} name="teamId" className="input" defaultValue={e?.teamId ?? ""}><option value="">Tahsis yok</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </Field>
        <Field label="Not" htmlFor={`eq-o-${p}`} className="sm:col-span-2 lg:col-span-3"><input id={`eq-o-${p}`} name="notes" className="input" defaultValue={e?.notes ?? ""} maxLength={300} /></Field>
        <div className="self-end"><SubmitButton>{e ? "Güncelle" : <><Plus className="h-4 w-4" /> Ekle</>}</SubmitButton></div>
      </ActionForm>
    );
  };
  return (
    <div className="space-y-6">
      <Card><CardHeader title="Yeni ekipman" /><CardBody>{form()}</CardBody></Card>
      {items.length === 0 ? <EmptyState title="Envanter boş" description="Ekipmanları ekleyip takımlara tahsis edin." /> : (
        <Card>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Ekipman</th><th>Seri no</th><th>Konum</th><th>Takım</th><th /></tr></thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.id}>
                    <td className="font-medium">{e.name}{e.notes && <div className="text-xs font-normal text-muted">{e.notes}</div>}</td>
                    <td className="font-mono text-xs">{e.serialNo ?? "—"}</td><td>{e.location ?? "—"}</td>
                    <td>{e.team ? <Badge tone="orange">{e.team.name}</Badge> : <span className="text-muted">—</span>}</td>
                    <td className="text-right">
                      <div className="flex flex-wrap items-start justify-end gap-2">
                        <details className="text-left"><summary className="btn-secondary btn-sm cursor-pointer list-none"><Pencil className="h-3.5 w-3.5" /> Düzenle</summary><div className="absolute right-4 z-10 mt-1 w-[min(92vw,720px)] rounded-xl border border-border bg-surface p-4 shadow-pop">{form(e)}</div></details>
                        <Del action={deleteEquipment} eventId={eventId} id={e.id} confirm="Ekipman silinsin mi?" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      )}
    </div>
  );
}

async function Meals({ eventId }: { eventId: string }) {
  const meals = await db.mealPlan.findMany({ where: { eventId }, orderBy: { date: "asc" } });
  const total = meals.reduce((s, m) => s + m.cost, 0);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Yeni ikram kaydı" description="Planlanan ikram maliyetleri bilgi amaçlıdır; gerçekleşen harcamayı Gelir / Gider sekmesine ekleyin." />
        <CardBody>
          <ActionForm action={saveMeal} resetOnSuccess className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Tarih" htmlFor="ml-d" required><input id="ml-d" name="date" type="date" className="input" required defaultValue={todayInput()} /></Field>
            <Field label="Öğün" htmlFor="ml-m" required><input id="ml-m" name="meal" className="input" required list="meals" maxLength={60} /><datalist id="meals">{["Kahvaltı", "Öğle yemeği", "Akşam yemeği", "Çay / kahve molası", "Atıştırmalık"].map((m) => <option key={m} value={m} />)}</datalist></Field>
            <Field label="Kişi sayısı" htmlFor="ml-h" required><input id="ml-h" name="headcount" type="number" min={1} max={10000} className="input" required /></Field>
            <Field label="Maliyet (TL)" htmlFor="ml-c"><input id="ml-c" name="cost" inputMode="decimal" className="input" defaultValue="0" /></Field>
            <Field label="Not" htmlFor="ml-n"><input id="ml-n" name="notes" className="input" maxLength={200} /></Field>
            <div className="sm:col-span-2 lg:col-span-5"><SubmitButton><Plus className="h-4 w-4" /> Ekle</SubmitButton></div>
          </ActionForm>
        </CardBody>
      </Card>
      {meals.length === 0 ? <EmptyState title="İkram planı boş" /> : (
        <Card>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Tarih</th><th>Öğün</th><th className="text-right">Kişi</th><th className="text-right">Maliyet</th><th>Not</th><th /></tr></thead>
              <tbody>
                {meals.map((m) => (
                  <tr key={m.id}><td>{fmtDate(m.date)}</td><td className="font-medium">{m.meal}</td><td className="text-right tabular-nums">{m.headcount}</td><td className="text-right tabular-nums">{fmtMoney(m.cost)}</td><td className="text-muted">{m.notes}</td><td className="text-right"><Del action={deleteMeal} eventId={eventId} id={m.id} confirm="Kayıt silinsin mi?" /></td></tr>
                ))}
                <tr className="font-semibold"><td colSpan={3}>Toplam</td><td className="text-right tabular-nums">{fmtMoney(total)}</td><td colSpan={2} /></tr>
              </tbody>
            </table>
          </TableWrap>
        </Card>
      )}
    </div>
  );
}

async function Tasks({ eventId }: { eventId: string }) {
  const [tasks, orgs] = await Promise.all([
    db.orgTask.findMany({ where: { eventId }, orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }] }),
    db.eventRole.findMany({ where: { eventId, role: "ORGANIZER", active: true }, select: { user: { select: { id: true, name: true } } } }),
  ]);
  const name = new Map(orgs.map((o) => [o.user.id, o.user.name]));
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Yeni görev" description="Organizatörler arası görev dağılımı." />
        <CardBody>
          <ActionForm action={saveOrgTask} resetOnSuccess className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Görev" htmlFor="ot-t" required className="lg:col-span-2"><input id="ot-t" name="title" className="input" required minLength={3} maxLength={160} /></Field>
            <Field label="Atanan" htmlFor="ot-a"><select id="ot-a" name="assigneeId" className="input" defaultValue=""><option value="">Atanmadı</option>{orgs.map((o) => <option key={o.user.id} value={o.user.id}>{o.user.name}</option>)}</select></Field>
            <Field label="Son tarih" htmlFor="ot-d"><input id="ot-d" name="dueAt" type="date" className="input" /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton><Plus className="h-4 w-4" /> Görev ekle</SubmitButton></div>
          </ActionForm>
        </CardBody>
      </Card>
      {tasks.length === 0 ? <EmptyState title="Görev yok" description="Organizatörlere görev atayarak iş bölümünü takip edin." /> : (
        <Card>
          <ul className="divide-y divide-border">
            {tasks.map((t) => {
              const overdue = t.dueAt && t.status !== "DONE" && t.dueAt < new Date();
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className={t.status === "DONE" ? "text-muted line-through" : "font-medium"}>{t.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <StatusBadge status={t.status} labels={TASK_LABEL} />
                      <span>{t.assigneeId ? name.get(t.assigneeId) ?? "Eski organizatör" : "Atanmadı"}</span>
                      {t.dueAt && <span className={overdue ? "font-semibold text-danger" : ""}>Son tarih: {fmtDate(t.dueAt)}{overdue ? " (gecikti)" : ""}</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["TODO", "DOING", "DONE"] as const).filter((s) => s !== t.status).map((s) => (
                      <ActionButton key={s} action={setOrgTaskStatus} fields={{ eventId, id: t.id, status: s }}>{TASK_LABEL[s]}</ActionButton>
                    ))}
                    <Del action={deleteOrgTask} eventId={eventId} id={t.id} confirm="Görev silinsin mi?" />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
