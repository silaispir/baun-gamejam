import Link from "next/link";
import { Banknote, Clock, Download, Pencil, Plus, RefreshCw, Trash2, Wallet, CheckCheck, TrendingUp } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Avatar, Card, CardBody, EmptyState, PageHeader, StatusBadge, TableWrap, Tabs, Field } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { fmtDate, fmtDateTime, fmtMinutes, fmtMoney } from "@/lib/format";
import { PAYOUT_STATUS_LABEL, ROLE_LABEL } from "@/lib/constants";
import { saveRateCard, deleteRateCard, approvePayout, approveAllPending, markPaid, correctPayout, recalcPending } from "@/server/payouts";

export const metadata = { title: "Eğitmen ücretleri" };

type Staff = { id: string; name: string; role: string };
type Sess = { id: string; title: string };
type Card_ = { id: string; role: string; userId: string | null; sessionId: string | null; hourlyRate: number };

const tl = (kurus: number) => (kurus / 100).toFixed(2).replace(".", ",");
const pctOf = (n: number, total: number) => (total > 0 ? (n / total) * 100 : 0);

function RateForm({ eventId, staff, sessions, card }: { eventId: string; staff: Staff[]; sessions: Sess[]; card?: Card_ }) {
  return (
    <ActionForm action={saveRateCard} resetOnSuccess={!card} className="space-y-4">
      <input type="hidden" name="eventId" value={eventId} />
      {card && <input type="hidden" name="id" value={card.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Rol" required><select name="role" required defaultValue={card?.role ?? "INSTRUCTOR"} className="input"><option value="INSTRUCTOR">Eğitmen</option><option value="ASSISTANT">Yardımcı eğitmen</option></select></Field>
        <Field label="Saatlik ücret (TL)" required><input name="hourlyTl" required inputMode="decimal" defaultValue={card ? tl(card.hourlyRate) : ""} className="input" placeholder="250,00" /></Field>
        <Field label="Kişi" hint="Boş = rol varsayılanı"><select name="userId" defaultValue={card?.userId ?? ""} className="input"><option value="">— Rol varsayılanı —</option>{staff.map((p) => <option key={p.id + p.role} value={p.id}>{p.name} ({ROLE_LABEL[p.role]})</option>)}</select></Field>
        <Field label="Oturum" hint="Yalnızca kişi seçiliyse"><select name="sessionId" defaultValue={card?.sessionId ?? ""} className="input"><option value="">— Tüm oturumlar —</option>{sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></Field>
      </div>
      <SubmitButton pendingText="Kaydediliyor…">{card ? "Tarifeyi güncelle" : "Tarife ekle"}</SubmitButton>
    </ActionForm>
  );
}

export default async function PayoutsPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const tab = ["tarifeler", "hakedisler", "rapor"].includes(sp.tab ?? "") ? sp.tab! : "tarifeler";
  const base = `/panel/e/${eventId}/ucretler`;

  const [cards, payouts, sessions, roles] = await Promise.all([
    db.rateCard.findMany({ where: { eventId }, orderBy: [{ role: "asc" }, { createdAt: "asc" }] }),
    db.payout.findMany({ where: { session: { eventId } }, include: { user: { select: { id: true, name: true } }, session: { select: { id: true, title: true, startsAt: true, plannedMinutes: true } } }, orderBy: [{ createdAt: "desc" }] }),
    db.trainingSession.findMany({ where: { eventId }, orderBy: { startsAt: "asc" }, select: { id: true, title: true, startsAt: true, plannedMinutes: true, actualMinutes: true, actualApprovedAt: true } }),
    db.eventRole.findMany({ where: { eventId, active: true, role: { in: ["INSTRUCTOR", "ASSISTANT"] } }, include: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } }),
  ]);
  const staff: Staff[] = roles.map((r) => ({ id: r.user.id, name: r.user.name, role: r.role }));
  const nameOf = (id: string | null) => staff.find((s) => s.id === id)?.name ?? "—";
  const sessOf = (id: string | null) => sessions.find((s) => s.id === id)?.title ?? "—";
  const totalCost = payouts.reduce((a, p) => a + p.amount, 0);
  const sum = (st: string) => payouts.filter((p) => p.status === st).reduce((a, p) => a + p.amount, 0);
  const unapproved = sessions.filter((s) => s.startsAt.getTime() <= Date.now() && !s.actualApprovedAt);

  // Özet: tüm sekmelerde görünen mürekkep panel
  const parts = [
    { key: "PAID", label: "Ödenen", value: sum("PAID"), bar: "bg-[rgb(var(--coral))]", icon: <Wallet className="h-3.5 w-3.5" aria-hidden /> },
    { key: "APPROVED", label: "Onaylı, ödenmemiş", value: sum("APPROVED"), bar: "bg-white/70", icon: <Banknote className="h-3.5 w-3.5" aria-hidden /> },
    { key: "PENDING", label: "Onay bekleyen", value: sum("PENDING"), bar: "bg-white/25", icon: <Clock className="h-3.5 w-3.5" aria-hidden /> },
  ];

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Eğitmen ücretleri" description="Saatlik tarifeleri tanımlayın, gerçekleşen süreye göre oluşan hakedişleri onaylayın, ödeyin ve raporlayın."
        actions={<a href={`/api/events/${eventId}/payouts/export`} className="btn-secondary"><Download className="h-4 w-4" /> CSV dışa aktar</a>} />
      <Tabs active={tab} items={[{ key: "tarifeler", label: "Tarifeler", href: `${base}?tab=tarifeler` }, { key: "hakedisler", label: "Hakedişler", href: `${base}?tab=hakedisler` }, { key: "rapor", label: "Rapor", href: `${base}?tab=rapor` }]} />

      <section className="ink-panel mb-8 p-6 sm:p-8" aria-label="Maliyet özeti">
        <div className="grid items-end gap-8 lg:grid-cols-[auto_1fr]">
          <div>
            <p className="ink-chip"><TrendingUp className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Toplam eğitim maliyeti</p>
            <p className="big-num mt-4 break-words text-[44px] sm:text-[64px]">{fmtMoney(totalCost)}</p>
            <p className="ink-muted mt-2 font-mono text-[11px] uppercase tracking-[0.12em]">{payouts.length} hakediş · {cards.length} tarife · {staff.length} eğitmen</p>
          </div>
          <div className="min-w-0">
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
              {parts.map((p, i) => p.value > 0 && <div key={p.key} className={`bar-fill h-full ${p.bar}`} style={{ width: `${pctOf(p.value, totalCost)}%`, animationDelay: `${200 + i * 120}ms` }} />)}
            </div>
            <dl className="stagger mt-5 grid gap-x-4 gap-y-4 sm:grid-cols-3">
              {parts.map((p, i) => (
                <div key={p.key} className="ink-stat" style={{ ["--i" as string]: i }}>
                  <dt className="ink-muted flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]"><span className={`h-2 w-2 rounded-full ${p.bar}`} aria-hidden />{p.label}</dt>
                  <dd className="mt-1.5 font-display text-[22px] font-semibold tabular-nums tracking-tight">{fmtMoney(p.value)}</dd>
                  <dd className="ink-muted text-xs tabular-nums">%{Math.round(pctOf(p.value, totalCost))}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {tab === "tarifeler" && (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-labelledby="tarife-liste" className="min-w-0">
            <div className="sec-head"><span className="sec-no">01</span><h2 id="tarife-liste">Tanımlı tarifeler</h2></div>
            <div className="mb-4 flex justify-end">
              <ActionButton action={recalcPending} fields={{ eventId }} confirm="Bekleyen (onaylanmamış) hakedişler güncel tarifelerle yeniden hesaplanacak. Onaylı/ödenmiş hakedişlere dokunulmaz. Devam?"><RefreshCw className="h-3.5 w-3.5" /> Bekleyenleri yeniden hesapla</ActionButton>
            </div>
            {cards.length === 0 ? <EmptyState icon={<Wallet className="h-5 w-5" />} title="Henüz tarife yok" description="Önce her rol için bir varsayılan saatlik ücret tanımlayın." /> : (
              <ul className="stagger grid gap-3">
                {cards.map((c, i) => (
                  <li key={c.id} className="tile tile-hover !p-0" style={{ ["--i" as string]: Math.min(i, 10) }}>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="kit-ico h-10 w-10"><Banknote className="h-4 w-4" aria-hidden /></span>
                        <div className="min-w-0">
                          <div className="font-medium">{ROLE_LABEL[c.role]} · {c.userId ? nameOf(c.userId) : "Varsayılan"}{c.sessionId && <span className="text-muted"> · {sessOf(c.sessionId)}</span>}</div>
                          <div className="mt-0.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">{c.sessionId ? "Oturum + kişi (en yüksek öncelik)" : c.userId ? "Kişiye özel" : "Rol varsayılanı"}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3"><span className="big-num text-[26px]">{fmtMoney(c.hourlyRate)}<span className="font-sans text-xs font-normal tracking-normal text-muted"> /saat</span></span>
                        <ActionButton action={deleteRateCard} fields={{ eventId, id: c.id }} className="btn-ghost btn-sm text-danger" confirm="Tarife silinsin mi? Mevcut hakedişler değişmez."><Trash2 className="h-4 w-4" /></ActionButton>
                      </div>
                    </div>
                    <details className="rounded-b-[18px] border-t border-border/60 bg-surface-2/30"><summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-2.5 text-sm font-medium text-[rgb(var(--coral-text))] [&::-webkit-details-marker]:hidden"><Pencil className="h-3.5 w-3.5" /> Düzenle</summary><div className="p-5 pt-2"><RateForm eventId={eventId} staff={staff} sessions={sessions} card={c} /></div></details>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <aside className="lg:sticky lg:top-20" aria-labelledby="tarife-yeni">
            <div className="sec-head"><span className="sec-no">02</span><h2 id="tarife-yeni">Yeni tarife</h2></div>
            <Card>
              <CardBody>
                <div className="mb-5 flex items-start gap-3">
                  <span className="kit-ico h-9 w-9"><Plus className="h-4 w-4" aria-hidden /></span>
                  <p className="text-[13px] leading-relaxed text-muted">Öncelik: oturum + kişi &gt; kişi &gt; rol varsayılanı. Eğitmen ve yardımcı eğitmen tarifeleri bağımsızdır. Tarife değişince onaylı hakedişler korunur.</p>
                </div>
                <RateForm eventId={eventId} staff={staff} sessions={sessions} />
              </CardBody>
            </Card>
          </aside>
        </div>
      )}

      {tab === "hakedisler" && (
        <div className="space-y-6">
          {unapproved.length > 0 && (
            <div className="alert alert-warning text-sm">
              <strong className="text-warning">{unapproved.length} oturumun gerçekleşen süresi onaylanmadı:</strong>{" "}
              {unapproved.map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/panel/e/${eventId}/egitimler/${s.id}`} className="link">{s.title}</Link></span>)}
            </div>
          )}
          <section aria-labelledby="hakedis-baslik">
            <div className="sec-head"><span className="sec-no">01</span><h2 id="hakedis-baslik">Hakedişler</h2></div>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <p className="max-w-2xl text-[13px] leading-relaxed text-muted">Bekliyor → Onaylandı → Ödendi. Onaylı hakedişler yalnızca gerekçeli düzeltme ile değişir; ödenmiş olanlar değişmez.</p>
              <ActionButton action={approveAllPending} fields={{ eventId }} confirm="Bekleyen TÜM hakedişler onaylanacak. Devam edilsin mi?"><CheckCheck className="h-3.5 w-3.5" /> Bekleyenlerin tümünü onayla</ActionButton>
            </div>
            {payouts.length === 0 ? <EmptyState title="Henüz hakediş yok" description="Oturum ayrıntısında gerçekleşen süreyi onayladığınızda hakedişler oluşur." /> : (
              <div className="grid items-start gap-4 lg:grid-cols-3">
                {(["PENDING", "APPROVED", "PAID"] as const).map((st) => {
                  const col = payouts.filter((p) => p.status === st);
                  return (
                    <div key={st} className="kan-col min-w-0">
                      <header><span>{PAYOUT_STATUS_LABEL[st] ?? st} · {col.length}</span><span className="tabular-nums">{fmtMoney(sum(st))}</span></header>
                      {col.length === 0 ? <p className="px-2 pb-3 pt-1 text-xs text-muted">Bu aşamada hakediş yok.</p> : (
                        <ul className="stagger grid gap-2.5">
                          {col.map((p, i) => (
                            <li key={p.id} className="tile tile-hover !p-4" style={{ ["--i" as string]: Math.min(i, 8) }}>
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <Avatar name={p.user.name} size={32} />
                                  <div className="min-w-0"><div className="truncate font-medium">{p.user.name}</div><div className="text-xs font-normal text-muted">{ROLE_LABEL[p.role]}</div></div>
                                </div>
                                <StatusBadge status={p.status} labels={PAYOUT_STATUS_LABEL} />
                              </div>
                              <div className="mt-3 text-sm"><Link href={`/panel/e/${eventId}/egitimler/${p.session.id}`} className="link">{p.session.title}</Link><div className="text-xs text-muted">{fmtDate(p.session.startsAt)}</div></div>
                              <div className="mt-3 flex items-end justify-between gap-3 border-t border-border/70 pt-3">
                                <dl className="flex gap-4 text-xs">
                                  <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Süre</dt><dd className="whitespace-nowrap tabular-nums">{fmtMinutes(p.minutes)}</dd></div>
                                  <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Tarife</dt><dd className="whitespace-nowrap tabular-nums">{fmtMoney(p.hourlyRate)}/sa</dd></div>
                                </dl>
                                <div className="text-right"><div className="big-num whitespace-nowrap text-[22px]">{fmtMoney(p.amount)}</div>{p.hourlyRate === 0 && <div className="text-xs font-normal text-danger">Tarife yok</div>}</div>
                              </div>
                              {p.paidAt && <div className="mt-2 text-xs text-muted">{fmtDate(p.paidAt)}{p.paymentNote && ` · ${p.paymentNote}`}</div>}
                              <div className="mt-3 space-y-2">
                                {p.status === "PENDING" && <ActionButton action={approvePayout} fields={{ eventId, payoutId: p.id }} className="btn-primary btn-sm" confirm={`${p.user.name} için ${fmtMoney(p.amount)} hakediş onaylansın mı?`}>Onayla</ActionButton>}
                                {p.status === "APPROVED" && (
                                  <>
                                    <details><summary className="btn-secondary btn-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden">Ödendi işaretle</summary>
                                      <ActionForm action={markPaid} className="mt-2 space-y-2 rounded-xl border border-border bg-surface-2/40 p-3" confirm={`${fmtMoney(p.amount)} ödeme yapıldı olarak işaretlenecek ve artık değiştirilemeyecek. Onaylıyor musunuz?`}>
                                        <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="payoutId" value={p.id} />
                                        <Field label="Ödeme tarihi" required><input name="paidAt" type="date" required className="input" max={new Date().toISOString().slice(0, 10)} /></Field>
                                        <Field label="Açıklama" required><input name="paymentNote" required minLength={3} maxLength={300} className="input" placeholder="Örn. IBAN havale, dekont no" /></Field>
                                        <SubmitButton className="btn-primary btn-sm" pendingText="Kaydediliyor…">Ödendi olarak kaydet</SubmitButton>
                                      </ActionForm></details>
                                    <details><summary className="btn-ghost btn-sm cursor-pointer list-none text-warning [&::-webkit-details-marker]:hidden">Düzeltme yap</summary>
                                      <ActionForm action={correctPayout} className="mt-2 space-y-2 rounded-xl border border-border bg-surface-2/40 p-3" confirm="Onaylı hakediş düzeltilecek; eski ve yeni değer denetim kaydına yazılır, kişi bilgilendirilir. Devam?">
                                        <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="payoutId" value={p.id} />
                                        <div className="grid grid-cols-2 gap-2">
                                          <Field label="Süre (dk)" required><input name="minutes" type="number" min={0} max={1440} required defaultValue={p.minutes} className="input" /></Field>
                                          <Field label="Saatlik (TL)" required><input name="hourlyTl" required inputMode="decimal" defaultValue={tl(p.hourlyRate)} className="input" /></Field>
                                        </div>
                                        <Field label="Gerekçe" required><textarea name="reason" required minLength={5} maxLength={500} rows={2} className="input" /></Field>
                                        <SubmitButton className="btn-secondary btn-sm" pendingText="Kaydediliyor…">Düzeltmeyi uygula</SubmitButton>
                                      </ActionForm></details>
                                  </>
                                )}
                                {p.status === "PAID" && <span className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Kilitli</span>}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "rapor" && (() => {
        const people = new Map<string, { name: string; minutes: number; total: number; pending: number; approved: number; paid: number }>();
        for (const p of payouts) {
          const r = people.get(p.userId) ?? { name: p.user.name, minutes: 0, total: 0, pending: 0, approved: 0, paid: 0 };
          r.minutes += p.minutes; r.total += p.amount;
          if (p.status === "PENDING") r.pending += p.amount; else if (p.status === "APPROVED") r.approved += p.amount; else r.paid += p.amount;
          people.set(p.userId, r);
        }
        const list = [...people.values()].sort((a, b) => b.total - a.total);
        const planned = sessions.reduce((a, s) => a + s.plannedMinutes, 0);
        const actual = sessions.reduce((a, s) => a + (s.actualMinutes ?? 0), 0);
        const plannedOfDone = sessions.filter((s) => s.actualMinutes != null).reduce((a, s) => a + s.plannedMinutes, 0);
        const maxTotal = Math.max(1, ...list.map((r) => r.total));
        const maxMin = Math.max(1, planned, actual);
        return (
          <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <section aria-labelledby="rapor-kisi" className="min-w-0">
              <div className="sec-head"><span className="sec-no">01</span><h2 id="rapor-kisi">Kişi bazında toplam süre ve hakediş</h2></div>
              {list.length === 0 ? <EmptyState title="Henüz hakediş yok" /> : (
                <ul className="stagger grid gap-3">
                  {list.map((r, i) => (
                    <li key={r.name} className="tile tile-hover" style={{ ["--i" as string]: Math.min(i, 10) }}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3"><Avatar name={r.name} size={36} /><div className="min-w-0"><div className="truncate font-medium">{r.name}</div><div className="text-xs text-muted">Toplam süre <span className="tabular-nums text-fg">{fmtMinutes(r.minutes)}</span></div></div></div>
                        <div className="text-right"><div className="big-num text-[24px]">{fmtMoney(r.total)}</div><div className="font-mono text-[10px] uppercase tracking-wider text-muted">Toplam</div></div>
                      </div>
                      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                        <div className="bar-fill flex h-full gap-px overflow-hidden rounded-full" style={{ width: `${(r.total / maxTotal) * 100}%`, animationDelay: `${150 + Math.min(i, 10) * 70}ms` }}>
                          <span className="h-full bg-[rgb(var(--coral))]" style={{ width: `${pctOf(r.paid, r.total)}%` }} />
                          <span className="h-full bg-fg/60" style={{ width: `${pctOf(r.approved, r.total)}%` }} />
                          <span className="h-full bg-fg/20" style={{ width: `${pctOf(r.pending, r.total)}%` }} />
                        </div>
                      </div>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                        <div><dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted"><span className="h-1.5 w-1.5 rounded-full bg-fg/20" aria-hidden />Bekleyen</dt><dd className="tabular-nums">{fmtMoney(r.pending)}</dd></div>
                        <div><dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted"><span className="h-1.5 w-1.5 rounded-full bg-fg/60" aria-hidden />Onaylı</dt><dd className="tabular-nums">{fmtMoney(r.approved)}</dd></div>
                        <div><dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted"><span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--coral))]" aria-hidden />Ödenen</dt><dd className="tabular-nums">{fmtMoney(r.paid)}</dd></div>
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="rapor-sure" className="min-w-0">
              <div className="sec-head"><span className="sec-no">02</span><h2 id="rapor-sure">Planlanan ve gerçekleşen süre</h2></div>
              <Card>
                <CardBody className="border-b border-border">
                  <ul className="space-y-3 text-sm">
                    {[{ l: "Planlanan", v: planned, c: "bg-fg/30" }, { l: "Gerçekleşen", v: actual, c: "bg-[rgb(var(--coral))]" }].map((b, i) => (
                      <li key={b.l} className="grid grid-cols-[96px_1fr_auto] items-center gap-3">
                        <span className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{b.l}</span>
                        <div className="h-2.5 overflow-hidden rounded-full bg-surface-2"><div className={`bar-fill h-full rounded-full ${b.c}`} style={{ width: `${(b.v / maxMin) * 100}%`, animationDelay: `${150 + i * 120}ms` }} /></div>
                        <span className="font-display font-semibold tabular-nums">{fmtMinutes(b.v)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-[13px] leading-relaxed text-muted">{`Planlanan toplam ${fmtMinutes(planned)} · onaylanan gerçekleşen ${fmtMinutes(actual)} (onaylı oturumların planı ${fmtMinutes(plannedOfDone)})`}</p>
                </CardBody>
                {sessions.length === 0 ? <CardBody><EmptyState title="Oturum yok" /></CardBody> : (
                  <TableWrap><table className="table"><thead><tr><th>Oturum</th><th>Planlanan</th><th>Gerçekleşen</th><th>Fark</th><th>Maliyet</th></tr></thead><tbody>
                    {sessions.map((s) => {
                      const diff = s.actualMinutes == null ? null : s.actualMinutes - s.plannedMinutes;
                      const cost = payouts.filter((p) => p.session.id === s.id).reduce((a, p) => a + p.amount, 0);
                      return <tr key={s.id}><td><Link className="link" href={`/panel/e/${eventId}/egitimler/${s.id}`}>{s.title}</Link><div className="text-xs text-muted">{fmtDateTime(s.startsAt)}</div></td><td className="whitespace-nowrap tabular-nums">{fmtMinutes(s.plannedMinutes)}</td><td className="whitespace-nowrap tabular-nums">{s.actualMinutes == null ? <span className="text-muted">Onaysız</span> : fmtMinutes(s.actualMinutes)}</td><td className={`whitespace-nowrap tabular-nums ${diff && diff > 0 ? "text-danger" : diff && diff < 0 ? "text-success" : ""}`}>{diff == null ? "—" : `${diff > 0 ? "+" : ""}${diff} dk`}</td><td className="whitespace-nowrap font-medium tabular-nums">{fmtMoney(cost)}</td></tr>;
                    })}
                  </tbody></table></TableWrap>
                )}
              </Card>
            </section>
          </div>
        );
      })()}
    </>
  );
}
