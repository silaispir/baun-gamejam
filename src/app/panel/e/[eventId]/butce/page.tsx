import { PiggyBank, TrendingUp, TrendingDown, Wallet, Download, Trash2, Plus, Pencil, ExternalLink, GraduationCap, Handshake, Package, UtensilsCrossed, ListTodo } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtMoney, fmtDate, fmtDateTime, toLocalInput } from "@/lib/format";
import { Card, PageHeader, Tabs, BarChart, Badge, EmptyState, TableWrap, Field, StatusBadge, Avatar } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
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

const INK_LABEL = "ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]";

/** Bölüm: numaralı başlık + simgeli açıklama + içerik. */
function Sec({ no, title, description, icon, children }: { no: string; title: string; description?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="sec-head"><span className="sec-no">{no}</span><h2>{title}</h2></div>
      {description && <p className="-mt-1 mb-4 flex items-start gap-2.5 text-sm text-muted">{icon && <span className="mt-0.5 shrink-0 text-[rgb(var(--coral-text))] [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}{description}</p>}
      {children}
    </section>
  );
}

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
  const max = Math.max(1, s.income, s.expense);
  const PAYOUT = { PENDING: "Ödeme bekleyen", APPROVED: "Onaylanan", PAID: "Ödenen" } as const;
  return (
    <div className="space-y-10">
      {/* Bakiye */}
      <section className="ink-panel p-6 sm:p-8" aria-label="Bütçe özeti">
        <div className="grid gap-8 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-14">
          <div>
            <p className={`${INK_LABEL} flex items-center gap-2`}><Wallet className="h-3.5 w-3.5" aria-hidden />Bakiye</p>
            <p className={`big-num pop-in mt-3 break-words text-[44px] sm:text-[68px] ${s.balance < 0 ? "text-[rgb(var(--coral))]" : ""}`}>{fmtMoney(s.balance)}</p>
            <span className="ink-chip mt-4"><span className={`h-1.5 w-1.5 rounded-full ${s.balance < 0 ? "bg-[rgb(var(--coral))]" : "bg-[rgb(var(--success))]"}`} aria-hidden />{s.balance < 0 ? "Bütçe açığı" : "Bütçe dengede"}</span>
          </div>
          <dl className="stagger grid gap-6">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2"><dt className={`${INK_LABEL} flex items-center gap-2`}><TrendingUp className="h-3.5 w-3.5" aria-hidden />Toplam gelir</dt><dd className="big-num text-[26px]">{fmtMoney(s.income)}</dd></div>
              <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/15" aria-hidden><div className="bar-fill h-full rounded-full bg-white" style={{ width: `${(s.income / max) * 100}%`, animationDelay: "300ms" }} /></div>
            </div>
            <div style={{ ["--i" as string]: 1 }}>
              <div className="flex flex-wrap items-baseline justify-between gap-2"><dt className={`${INK_LABEL} flex items-center gap-2`}><TrendingDown className="h-3.5 w-3.5" aria-hidden />Toplam gider</dt><dd className="big-num text-[26px]">{fmtMoney(s.expense)}</dd></div>
              <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/15" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${(s.expense / max) * 100}%`, animationDelay: "450ms" }} /></div>
              <p className="ink-muted mt-2 text-xs">{`Eğitmen ücretleri dahil: ${fmtMoney(s.payoutTotal)}`}</p>
            </div>
          </dl>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Sec no="01" title="Gider kategorileri">
          {s.expenseByCategory.length ? (
            <div className="card p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-3"><span className="kit-ico h-9 w-9"><PiggyBank className="h-4 w-4" aria-hidden /></span><span className="eyebrow">{s.expenseByCategory.length} kategori</span></div>
              <BarChart data={s.expenseByCategory} format={fmtMoney} />
            </div>
          ) : <EmptyState title="Gider kaydı yok" icon={<PiggyBank className="h-5 w-5" />} />}
        </Sec>
        <Sec no="02" title="Eğitmen ücretleri (otomatik)" description="Hakediş kayıtlarından hesaplanır; ayrıca girmeniz gerekmez." icon={<GraduationCap />}>
          <div className="card p-5 text-sm sm:p-6">
            <ul className="space-y-4">
              {(["PENDING", "APPROVED", "PAID"] as const).map((k, i) => {
                const v = s.payoutBy[k] ?? 0;
                return (
                  <li key={k}>
                    <div className="flex justify-between gap-3"><span className="text-muted">{PAYOUT[k]}</span><span className="font-mono font-medium tabular-nums">{fmtMoney(v)}</span></div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className={`bar-fill h-full rounded-full ${k === "PAID" ? "bg-success" : k === "APPROVED" ? "bg-fg" : "bg-[rgb(var(--coral))]"}`} style={{ width: `${s.payoutTotal ? (v / s.payoutTotal) * 100 : 0}%`, animationDelay: `${200 + i * 100}ms` }} /></div>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 flex items-baseline justify-between gap-3 border-t border-border pt-4 font-semibold"><span>Toplam</span><span className="big-num text-[24px]">{fmtMoney(s.payoutTotal)}</span></div>
            <div className="mt-3 flex justify-between gap-3 rounded-2xl border border-dashed border-fg/15 p-3 text-xs text-muted"><span>Planlanan ikram maliyeti (bilgi, bakiyeye eklenmez)</span><span className="whitespace-nowrap tabular-nums">{fmtMoney(s.plannedMeals)}</span></div>
          </div>
        </Sec>
      </div>
    </div>
  );
}

async function Sponsors({ eventId }: { eventId: string }) {
  const sponsors = await db.sponsor.findMany({ where: { eventId }, orderBy: [{ category: "asc" }, { name: "asc" }] });
  const cash = sponsors.reduce((a, x) => a + x.cashAmount, 0);
  return (
    <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
      <datalist id="sponsor-cats">{["Ana", "Altın", "Gümüş", "Bronz", "Destekçi"].map((c) => <option key={c} value={c} />)}</datalist>
      <div className="min-w-0 space-y-6">
        <section className="ink-panel p-6 sm:p-7" aria-label="Sponsor özeti">
          <dl className="flex flex-wrap items-end gap-x-10 gap-y-5">
            <div><dd className="big-num text-[60px]"><CountUp value={sponsors.length} duration={1100} /></dd><dt className={`${INK_LABEL} mt-2 flex items-center gap-2`}><Handshake className="h-3.5 w-3.5" aria-hidden />Sponsor</dt></div>
            <div className="ink-stat"><dd className="big-num text-[30px]">{fmtMoney(cash)}</dd><dt className={`${INK_LABEL} mt-2`}>Nakdi destek</dt></div>
            <div className="ink-stat"><dd className="big-num text-[30px]"><CountUp value={sponsors.filter((x) => x.inKind).length} duration={1000} /></dd><dt className={`${INK_LABEL} mt-2`}>Ayni destek</dt></div>
          </dl>
        </section>
        {sponsors.length === 0 ? <EmptyState title="Henüz sponsor yok" description="Sponsor ekleyerek nakdi ve ayni destekleri takip edin." icon={<Handshake className="h-5 w-5" />} /> : (
          <div className="grid gap-4 md:grid-cols-2">
            {sponsors.map((s) => (
              <Card key={s.id} className="lift space-y-4 p-5">
                <div className="flex items-start gap-4">
                  {s.logoUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={s.logoUrl} alt="" loading="lazy" decoding="async" className="h-16 w-16 shrink-0 rounded-2xl border border-border bg-white object-contain p-1.5" /> : <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-dashed border-fg/20 bg-surface-2 text-center text-[11px] leading-tight text-muted">Logo yok</div>}
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-[18px] font-semibold tracking-tight">{s.name}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge tone="brand">{s.category}</Badge>{s.cashAmount > 0 && <Badge tone="green">{fmtMoney(s.cashAmount)}</Badge>}</div>
                    {s.inKind && <p className="mt-1.5 text-sm text-muted">Ayni: {s.inKind}</p>}
                    {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="link mt-1.5 inline-flex items-center gap-1 text-xs">{s.url.replace(/^https?:\/\//, "").slice(0, 40)} <ExternalLink className="h-3 w-3" /></a>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-fg/15 pt-3">
                  <details className="w-full"><summary className="btn-secondary btn-sm inline-flex cursor-pointer list-none"><Pencil className="h-3.5 w-3.5" /> Düzenle</summary><div className="mt-3 rounded-2xl border border-border p-3"><SponsorForm eventId={eventId} s={s} /></div></details>
                  <Del action={deleteSponsor} eventId={eventId} id={s.id} confirm={`"${s.name}" silinsin mi? Bağlı gelir kayıtları korunur.`} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
      <aside className="card p-5 sm:p-6 xl:sticky xl:top-24" aria-labelledby="yeni-sponsor-baslik">
        <div className="mb-5 flex items-center gap-3"><span className="kit-ico h-10 w-10"><Plus className="h-4 w-4" aria-hidden /></span><h2 id="yeni-sponsor-baslik" className="font-display text-[19px] font-semibold tracking-tight">Yeni sponsor</h2></div>
        <SponsorForm eventId={eventId} />
      </aside>
    </div>
  );
}

async function Items({ eventId }: { eventId: string }) {
  const s = await budgetSummary(eventId);
  return (
    <div className="space-y-10">
      <Sec no="01" title="Yeni gelir / gider">
        <div className="card p-5 sm:p-6">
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
        </div>
      </Sec>
      <Sec no="02" title="Kayıtlar">
        {s.items.length === 0 && s.payoutTotal === 0 ? <EmptyState title="Kayıt yok" description="Gelir ve giderlerinizi ekleyin." /> : (
          <Card>
            <div className="flex flex-wrap gap-x-8 gap-y-2 border-b border-border px-5 py-4 text-sm">
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-success" aria-hidden /><span className="text-muted">Gelir</span><strong className="font-mono tabular-nums">{fmtMoney(s.income)}</strong></span>
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-danger" aria-hidden /><span className="text-muted">Gider</span><strong className="font-mono tabular-nums">{fmtMoney(s.expense)}</strong></span>
              <span className="flex items-center gap-2 sm:ml-auto"><span className="text-muted">Bakiye</span><strong className={`font-mono tabular-nums ${s.balance < 0 ? "text-danger" : "text-success"}`}>{fmtMoney(s.balance)}</strong></span>
            </div>
            <TableWrap>
              <table className="table">
                <thead><tr><th>Tarih</th><th>Tür</th><th>Kategori</th><th>Açıklama</th><th className="text-right">Tutar</th><th /></tr></thead>
                <tbody>
                  {s.payoutTotal > 0 && (
                    <tr className="bg-[rgb(var(--coral)/0.06)]"><td>—</td><td><Badge dot tone="red">Gider</Badge></td><td>{PAYOUT_CATEGORY}</td><td className="text-muted">Hakedişlerden otomatik hesaplanır</td><td className="text-right font-mono tabular-nums">{fmtMoney(s.payoutTotal)}</td><td /></tr>
                  )}
                  {s.items.map((i) => (
                    <tr key={i.id}>
                      <td className="whitespace-nowrap font-mono text-xs">{fmtDate(i.date)}</td>
                      <td><Badge dot tone={i.type === "INCOME" ? "green" : "red"}>{i.type === "INCOME" ? "Gelir" : "Gider"}</Badge></td>
                      <td>{i.category}</td><td className="text-muted">{i.description}</td>
                      <td className={`text-right font-mono tabular-nums ${i.type === "INCOME" ? "text-success" : ""}`}>{fmtMoney(i.amount)}</td>
                      <td className="text-right"><Del action={deleteBudgetItem} eventId={eventId} id={i.id} confirm="Kayıt silinsin mi?" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </Card>
        )}
      </Sec>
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
  const assigned = items.filter((e) => e.team).length;
  return (
    <div className="space-y-10">
      <Sec no="01" title="Yeni ekipman"><div className="card p-5 sm:p-6">{form()}</div></Sec>
      <Sec no="02" title="Envanter">
        {items.length === 0 ? <EmptyState title="Envanter boş" description="Ekipmanları ekleyip takımlara tahsis edin." icon={<Package className="h-5 w-5" />} /> : (
          <Card>
            <div className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-4 text-sm">
              <span className="kit-ico h-9 w-9"><Package className="h-4 w-4" aria-hidden /></span>
              <span><strong className="font-mono tabular-nums">{items.length}</strong> <span className="text-muted">ekipman</span></span>
              <span><strong className="font-mono tabular-nums">{assigned}</strong> <span className="text-muted">takıma tahsisli</span></span>
              <div className="h-1.5 min-w-[120px] flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${(assigned / items.length) * 100}%` }} /></div>
            </div>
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
                          <details className="text-left"><summary className="btn-secondary btn-sm cursor-pointer list-none"><Pencil className="h-3.5 w-3.5" /> Düzenle</summary><div className="pop-in absolute right-4 z-10 mt-1 w-[min(92vw,720px)] rounded-2xl border border-border bg-surface p-4 shadow-pop">{form(e)}</div></details>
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
      </Sec>
    </div>
  );
}

async function Meals({ eventId }: { eventId: string }) {
  const meals = await db.mealPlan.findMany({ where: { eventId }, orderBy: { date: "asc" } });
  const total = meals.reduce((s, m) => s + m.cost, 0);
  return (
    <div className="space-y-10">
      <Sec no="01" title="Yeni ikram kaydı" description="Planlanan ikram maliyetleri bilgi amaçlıdır; gerçekleşen harcamayı Gelir / Gider sekmesine ekleyin." icon={<UtensilsCrossed />}>
        <div className="card p-5 sm:p-6">
          <ActionForm action={saveMeal} resetOnSuccess className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Tarih" htmlFor="ml-d" required><input id="ml-d" name="date" type="date" className="input" required defaultValue={todayInput()} /></Field>
            <Field label="Öğün" htmlFor="ml-m" required><input id="ml-m" name="meal" className="input" required list="meals" maxLength={60} /><datalist id="meals">{["Kahvaltı", "Öğle yemeği", "Akşam yemeği", "Çay / kahve molası", "Atıştırmalık"].map((m) => <option key={m} value={m} />)}</datalist></Field>
            <Field label="Kişi sayısı" htmlFor="ml-h" required><input id="ml-h" name="headcount" type="number" min={1} max={10000} className="input" required /></Field>
            <Field label="Maliyet (TL)" htmlFor="ml-c"><input id="ml-c" name="cost" inputMode="decimal" className="input" defaultValue="0" /></Field>
            <Field label="Not" htmlFor="ml-n"><input id="ml-n" name="notes" className="input" maxLength={200} /></Field>
            <div className="sm:col-span-2 lg:col-span-5"><SubmitButton><Plus className="h-4 w-4" /> Ekle</SubmitButton></div>
          </ActionForm>
        </div>
      </Sec>
      <Sec no="02" title="İkram planı">
        {meals.length === 0 ? <EmptyState title="İkram planı boş" icon={<UtensilsCrossed className="h-5 w-5" />} /> : (
          <Card>
            <TableWrap>
              <table className="table">
                <thead><tr><th>Tarih</th><th>Öğün</th><th className="text-right">Kişi</th><th className="text-right">Maliyet</th><th>Not</th><th /></tr></thead>
                <tbody>
                  {meals.map((m) => (
                    <tr key={m.id}><td className="whitespace-nowrap font-mono text-xs">{fmtDate(m.date)}</td><td className="font-medium">{m.meal}</td><td className="text-right font-mono tabular-nums">{m.headcount}</td><td className="text-right font-mono tabular-nums">{fmtMoney(m.cost)}</td><td className="text-muted">{m.notes}</td><td className="text-right"><Del action={deleteMeal} eventId={eventId} id={m.id} confirm="Kayıt silinsin mi?" /></td></tr>
                  ))}
                  <tr className="font-semibold"><td colSpan={3}>Toplam</td><td className="text-right"><span className="big-num text-[20px] text-[rgb(var(--coral-text))]">{fmtMoney(total)}</span></td><td colSpan={2} /></tr>
                </tbody>
              </table>
            </TableWrap>
          </Card>
        )}
      </Sec>
    </div>
  );
}

async function Tasks({ eventId }: { eventId: string }) {
  const [tasks, orgs] = await Promise.all([
    db.orgTask.findMany({ where: { eventId }, orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }] }),
    db.eventRole.findMany({ where: { eventId, role: "ORGANIZER", active: true }, select: { user: { select: { id: true, name: true } } } }),
  ]);
  const name = new Map(orgs.map((o) => [o.user.id, o.user.name]));
  const COLS = ["TODO", "DOING", "DONE"] as const;
  return (
    <div className="space-y-10">
      <Sec no="01" title="Yeni görev" description="Organizatörler arası görev dağılımı." icon={<ListTodo />}>
        <div className="card p-5 sm:p-6">
          <ActionForm action={saveOrgTask} resetOnSuccess className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Görev" htmlFor="ot-t" required className="lg:col-span-2"><input id="ot-t" name="title" className="input" required minLength={3} maxLength={160} /></Field>
            <Field label="Atanan" htmlFor="ot-a"><select id="ot-a" name="assigneeId" className="input" defaultValue=""><option value="">Atanmadı</option>{orgs.map((o) => <option key={o.user.id} value={o.user.id}>{o.user.name}</option>)}</select></Field>
            <Field label="Son tarih" htmlFor="ot-d"><input id="ot-d" name="dueAt" type="date" className="input" /></Field>
            <div className="sm:col-span-2 lg:col-span-4"><SubmitButton><Plus className="h-4 w-4" /> Görev ekle</SubmitButton></div>
          </ActionForm>
        </div>
      </Sec>
      <Sec no="02" title="Görev panosu">
        {tasks.length === 0 ? <EmptyState title="Görev yok" description="Organizatörlere görev atayarak iş bölümünü takip edin." icon={<ListTodo className="h-5 w-5" />} /> : (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {COLS.map((col) => {
              const list = tasks.filter((t) => t.status === col);
              return (
                <div key={col} className="kan-col">
                  <header><span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${col === "DONE" ? "bg-success" : col === "DOING" ? "bg-[rgb(var(--coral))]" : "bg-fg/30"}`} aria-hidden />{TASK_LABEL[col]}</span><span className="tabular-nums">{list.length}</span></header>
                  {list.length === 0 ? <p className="px-2 pb-3 pt-1 text-xs text-muted">Bu sütunda görev yok.</p> : (
                    <ul className="stagger grid gap-2.5">
                      {list.map((t, i) => {
                        const overdue = t.dueAt && t.status !== "DONE" && t.dueAt < new Date();
                        const who = t.assigneeId ? name.get(t.assigneeId) ?? "Eski organizatör" : "Atanmadı";
                        return (
                          <li key={t.id} className="tile !p-4" style={{ ["--i" as string]: Math.min(i, 8) }}>
                            <div className={t.status === "DONE" ? "text-muted line-through" : "font-medium"}>{t.title}</div>
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                              <StatusBadge status={t.status} labels={TASK_LABEL} />
                              <span className="flex items-center gap-1.5">{t.assigneeId && <Avatar name={who} size={18} />}{who}</span>
                              {t.dueAt && <span className={overdue ? "font-semibold text-danger" : ""}>Son tarih: {fmtDate(t.dueAt)}{overdue ? " (gecikti)" : ""}</span>}
                            </div>
                            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-dashed border-fg/15 pt-3">
                              {COLS.filter((s) => s !== t.status).map((s) => (
                                <ActionButton key={s} action={setOrgTaskStatus} fields={{ eventId, id: t.id, status: s }}>{TASK_LABEL[s]}</ActionButton>
                              ))}
                              <Del action={deleteOrgTask} eventId={eventId} id={t.id} confirm="Görev silinsin mi?" />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Sec>
    </div>
  );
}
