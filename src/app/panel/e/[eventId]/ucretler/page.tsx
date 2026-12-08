import Link from "next/link";
import { Banknote, Clock, Download, Pencil, Plus, RefreshCw, Trash2, Wallet, CheckCheck, TrendingUp } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { BarChart, Card, CardBody, CardHeader, EmptyState, PageHeader, Stat, StatusBadge, TableWrap, Tabs, Field } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { fmtDate, fmtDateTime, fmtMinutes, fmtMoney } from "@/lib/format";
import { PAYOUT_STATUS_LABEL, ROLE_LABEL } from "@/lib/constants";
import { saveRateCard, deleteRateCard, approvePayout, approveAllPending, markPaid, correctPayout, recalcPending } from "@/server/payouts";

export const metadata = { title: "Eğitmen ücretleri" };

type Staff = { id: string; name: string; role: string };
type Sess = { id: string; title: string };
type Card_ = { id: string; role: string; userId: string | null; sessionId: string | null; hourlyRate: number };

const tl = (kurus: number) => (kurus / 100).toFixed(2).replace(".", ",");

function RateForm({ eventId, staff, sessions, card }: { eventId: string; staff: Staff[]; sessions: Sess[]; card?: Card_ }) {
  return (
    <ActionForm action={saveRateCard} resetOnSuccess={!card} className="space-y-3">
      <input type="hidden" name="eventId" value={eventId} />
      {card && <input type="hidden" name="id" value={card.id} />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Rol" required><select name="role" required defaultValue={card?.role ?? "INSTRUCTOR"} className="input"><option value="INSTRUCTOR">Eğitmen</option><option value="ASSISTANT">Yardımcı eğitmen</option></select></Field>
        <Field label="Kişi" hint="Boş = rol varsayılanı"><select name="userId" defaultValue={card?.userId ?? ""} className="input"><option value="">— Rol varsayılanı —</option>{staff.map((p) => <option key={p.id + p.role} value={p.id}>{p.name} ({ROLE_LABEL[p.role]})</option>)}</select></Field>
        <Field label="Oturum" hint="Yalnızca kişi seçiliyse"><select name="sessionId" defaultValue={card?.sessionId ?? ""} className="input"><option value="">— Tüm oturumlar —</option>{sessions.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></Field>
        <Field label="Saatlik ücret (TL)" required><input name="hourlyTl" required inputMode="decimal" defaultValue={card ? tl(card.hourlyRate) : ""} className="input" placeholder="250,00" /></Field>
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

  return (
    <>
      <PageHeader eyebrow="Yönetim" title="Eğitmen ücretleri" description="Saatlik tarifeleri tanımlayın, gerçekleşen süreye göre oluşan hakedişleri onaylayın, ödeyin ve raporlayın."
        actions={<a href={`/api/events/${eventId}/payouts/export`} className="btn-secondary"><Download className="h-4 w-4" /> CSV dışa aktar</a>} />
      <Tabs active={tab} items={[{ key: "tarifeler", label: "Tarifeler", href: `${base}?tab=tarifeler` }, { key: "hakedisler", label: "Hakedişler", href: `${base}?tab=hakedisler` }, { key: "rapor", label: "Rapor", href: `${base}?tab=rapor` }]} />

      {tab === "tarifeler" && (
        <div className="space-y-6">
          <Card>
            <CardHeader icon={<Plus className="h-5 w-5" />} title="Yeni tarife" description="Öncelik: oturum + kişi > kişi > rol varsayılanı. Eğitmen ve yardımcı eğitmen tarifeleri bağımsızdır. Tarife değişince onaylı hakedişler korunur." />
            <CardBody><RateForm eventId={eventId} staff={staff} sessions={sessions} /></CardBody>
          </Card>
          <Card>
            <CardHeader icon={<Banknote className="h-5 w-5" />} title="Tanımlı tarifeler" action={
              <ActionButton action={recalcPending} fields={{ eventId }} confirm="Bekleyen (onaylanmamış) hakedişler güncel tarifelerle yeniden hesaplanacak. Onaylı/ödenmiş hakedişlere dokunulmaz. Devam?"><RefreshCw className="h-3.5 w-3.5" /> Bekleyenleri yeniden hesapla</ActionButton>} />
            {cards.length === 0 ? <CardBody><EmptyState icon={<Wallet className="h-5 w-5" />} title="Henüz tarife yok" description="Önce her rol için bir varsayılan saatlik ücret tanımlayın." /></CardBody> : (
              <ul className="divide-y divide-border">
                {cards.map((c) => (
                  <li key={c.id}>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <div>
                        <div className="font-medium">{ROLE_LABEL[c.role]} · {c.userId ? nameOf(c.userId) : "Varsayılan"}{c.sessionId && <span className="text-muted"> · {sessOf(c.sessionId)}</span>}</div>
                        <div className="text-xs text-muted">{c.sessionId ? "Oturum + kişi (en yüksek öncelik)" : c.userId ? "Kişiye özel" : "Rol varsayılanı"}</div>
                      </div>
                      <div className="flex items-center gap-3"><span className="font-display text-lg font-bold tabular-nums">{fmtMoney(c.hourlyRate)}<span className="text-xs font-normal text-muted"> /saat</span></span>
                        <ActionButton action={deleteRateCard} fields={{ eventId, id: c.id }} className="btn-ghost btn-sm text-danger" confirm="Tarife silinsin mi? Mevcut hakedişler değişmez."><Trash2 className="h-4 w-4" /></ActionButton>
                      </div>
                    </div>
                    <details className="border-t border-border/60 bg-surface-2/30"><summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-2 text-sm text-brand"><Pencil className="h-3.5 w-3.5" /> Düzenle</summary><div className="p-5"><RateForm eventId={eventId} staff={staff} sessions={sessions} card={c} /></div></details>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "hakedisler" && (
        <div className="space-y-6">
          {unapproved.length > 0 && (
            <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm">
              <strong className="text-warning">{unapproved.length} oturumun gerçekleşen süresi onaylanmadı:</strong>{" "}
              {unapproved.map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/panel/e/${eventId}/egitimler/${s.id}`} className="link">{s.title}</Link></span>)}
            </div>
          )}
          <Card>
            <CardHeader icon={<Wallet className="h-5 w-5" />} title="Hakedişler" description="Bekliyor → Onaylandı → Ödendi. Onaylı hakedişler yalnızca gerekçeli düzeltme ile değişir; ödenmiş olanlar değişmez."
              action={<ActionButton action={approveAllPending} fields={{ eventId }} confirm="Bekleyen TÜM hakedişler onaylanacak. Devam edilsin mi?"><CheckCheck className="h-3.5 w-3.5" /> Bekleyenlerin tümünü onayla</ActionButton>} />
            {payouts.length === 0 ? <CardBody><EmptyState title="Henüz hakediş yok" description="Oturum ayrıntısında gerçekleşen süreyi onayladığınızda hakedişler oluşur." /></CardBody> : (
              <TableWrap><table className="table">
                <thead><tr><th>Kişi</th><th>Oturum</th><th>Süre</th><th>Tarife</th><th>Tutar</th><th>Durum</th><th>İşlemler</th></tr></thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.id} className="align-top">
                      <td className="font-medium">{p.user.name}<div className="text-xs font-normal text-muted">{ROLE_LABEL[p.role]}</div></td>
                      <td><Link href={`/panel/e/${eventId}/egitimler/${p.session.id}`} className="link">{p.session.title}</Link><div className="text-xs text-muted">{fmtDate(p.session.startsAt)}</div></td>
                      <td className="whitespace-nowrap tabular-nums">{fmtMinutes(p.minutes)}</td>
                      <td className="whitespace-nowrap tabular-nums">{fmtMoney(p.hourlyRate)}/sa</td>
                      <td className="whitespace-nowrap font-semibold tabular-nums">{fmtMoney(p.amount)}{p.hourlyRate === 0 && <div className="text-xs font-normal text-danger">Tarife yok</div>}</td>
                      <td><StatusBadge status={p.status} labels={PAYOUT_STATUS_LABEL} />{p.paidAt && <div className="mt-1 text-xs text-muted">{fmtDate(p.paidAt)}{p.paymentNote && ` · ${p.paymentNote}`}</div>}</td>
                      <td className="min-w-[220px] space-y-2">
                        {p.status === "PENDING" && <ActionButton action={approvePayout} fields={{ eventId, payoutId: p.id }} className="btn-primary btn-sm" confirm={`${p.user.name} için ${fmtMoney(p.amount)} hakediş onaylansın mı?`}>Onayla</ActionButton>}
                        {p.status === "APPROVED" && (
                          <>
                            <details><summary className="btn-secondary btn-sm cursor-pointer list-none">Ödendi işaretle</summary>
                              <ActionForm action={markPaid} className="mt-2 space-y-2 rounded-xl border border-border p-3" confirm={`${fmtMoney(p.amount)} ödeme yapıldı olarak işaretlenecek ve artık değiştirilemeyecek. Onaylıyor musunuz?`}>
                                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="payoutId" value={p.id} />
                                <Field label="Ödeme tarihi" required><input name="paidAt" type="date" required className="input" max={new Date().toISOString().slice(0, 10)} /></Field>
                                <Field label="Açıklama" required><input name="paymentNote" required minLength={3} maxLength={300} className="input" placeholder="Örn. IBAN havale, dekont no" /></Field>
                                <SubmitButton className="btn-primary btn-sm" pendingText="Kaydediliyor…">Ödendi olarak kaydet</SubmitButton>
                              </ActionForm></details>
                            <details><summary className="btn-ghost btn-sm cursor-pointer list-none text-warning">Düzeltme yap</summary>
                              <ActionForm action={correctPayout} className="mt-2 space-y-2 rounded-xl border border-border p-3" confirm="Onaylı hakediş düzeltilecek; eski ve yeni değer denetim kaydına yazılır, kişi bilgilendirilir. Devam?">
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
                        {p.status === "PAID" && <span className="text-xs text-muted">Kilitli</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></TableWrap>
            )}
          </Card>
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
        return (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Toplam eğitim maliyeti" value={fmtMoney(totalCost)} icon={<TrendingUp className="h-4 w-4" />} />
              <Stat label="Ödenen" value={fmtMoney(sum("PAID"))} tone="success" icon={<Wallet className="h-4 w-4" />} />
              <Stat label="Onaylı, ödenmemiş" value={fmtMoney(sum("APPROVED"))} tone="accent" icon={<Banknote className="h-4 w-4" />} />
              <Stat label="Onay bekleyen" value={fmtMoney(sum("PENDING"))} tone="danger" icon={<Clock className="h-4 w-4" />} />
            </div>
            <Card>
              <CardHeader title="Planlanan ve gerçekleşen süre" description={`Planlanan toplam ${fmtMinutes(planned)} · onaylanan gerçekleşen ${fmtMinutes(actual)} (onaylı oturumların planı ${fmtMinutes(plannedOfDone)})`} />
              {sessions.length === 0 ? <CardBody><EmptyState title="Oturum yok" /></CardBody> : (
                <TableWrap><table className="table"><thead><tr><th>Oturum</th><th>Planlanan</th><th>Gerçekleşen</th><th>Fark</th><th>Maliyet</th></tr></thead><tbody>
                  {sessions.map((s) => {
                    const diff = s.actualMinutes == null ? null : s.actualMinutes - s.plannedMinutes;
                    const cost = payouts.filter((p) => p.session.id === s.id).reduce((a, p) => a + p.amount, 0);
                    return <tr key={s.id}><td><Link className="link" href={`/panel/e/${eventId}/egitimler/${s.id}`}>{s.title}</Link><div className="text-xs text-muted">{fmtDateTime(s.startsAt)}</div></td><td className="tabular-nums">{fmtMinutes(s.plannedMinutes)}</td><td className="tabular-nums">{s.actualMinutes == null ? <span className="text-muted">Onaysız</span> : fmtMinutes(s.actualMinutes)}</td><td className={`tabular-nums ${diff && diff > 0 ? "text-danger" : diff && diff < 0 ? "text-success" : ""}`}>{diff == null ? "—" : `${diff > 0 ? "+" : ""}${diff} dk`}</td><td className="tabular-nums">{fmtMoney(cost)}</td></tr>;
                  })}
                </tbody></table></TableWrap>
              )}
            </Card>
            <Card>
              <CardHeader title="Kişi bazında toplam süre ve hakediş" />
              {list.length === 0 ? <CardBody><EmptyState title="Henüz hakediş yok" /></CardBody> : (
                <>
                  <CardBody><BarChart data={list.map((r) => ({ label: r.name, value: r.total }))} format={fmtMoney} /></CardBody>
                  <TableWrap><table className="table"><thead><tr><th>Kişi</th><th>Toplam süre</th><th>Toplam</th><th>Bekleyen</th><th>Onaylı</th><th>Ödenen</th></tr></thead><tbody>
                    {list.map((r) => <tr key={r.name}><td className="font-medium">{r.name}</td><td className="tabular-nums">{fmtMinutes(r.minutes)}</td><td className="font-semibold tabular-nums">{fmtMoney(r.total)}</td><td className="tabular-nums">{fmtMoney(r.pending)}</td><td className="tabular-nums">{fmtMoney(r.approved)}</td><td className="tabular-nums">{fmtMoney(r.paid)}</td></tr>)}
                  </tbody></table></TableWrap>
                </>
              )}
            </Card>
          </div>
        );
      })()}
    </>
  );
}
