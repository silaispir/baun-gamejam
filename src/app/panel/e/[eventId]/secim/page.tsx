import { Fragment } from "react";
import Link from "next/link";
import { Github, Mail, Plus, RefreshCw, Scale, Sparkles, Trash2, UserPlus, Wand2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL, CATEGORY_LABEL, INVITE_STATUS_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { Avatar, Badge, Card, EmptyState, Field, PageHeader, StatusBadge, TableWrap, Tabs } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { ManualDecisionForm } from "@/components/applications/ManualDecisionForm";
import { applyRecommendation, createCriterion, deleteCriterion, inviteNextWaitlist, manualDecision, processExpiredInvitations, recomputeScores, refreshAllGithub, updateCriterion } from "@/server/selection";
import { SOURCE_LABEL, CRITERION_CATEGORY_LABEL } from "@/server/auto-score";
import { computeRanking, expireInvitations } from "@/server/invitations";

export const metadata = { title: "Seçim ve kabul" };
export const dynamic = "force-dynamic";

const INK_BTN = "btn btn-sm border border-white/20 bg-white/10 text-white hover:bg-white/20";
const CATS = ["PROGRAMMER", "DESIGNER"] as const;

export default async function SelectionPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const tab = sp.tab === "kriterler" ? "kriterler" : "siralama";
  await expireInvitations(eventId).catch(() => 0);
  const base = `/panel/e/${eventId}/secim`;
  const archived = ctx.event.status === "ARCHIVED";
  return (
    <div>
      <PageHeader title="Seçim ve kabul" description="Kriterlere göre sıralama, kontenjan önerisi, gerekçeli kararlar ve katılım davetleri." />
      <Tabs active={tab} items={[{ key: "siralama", label: "Sıralama ve kabul", href: `${base}?tab=siralama` }, { key: "kriterler", label: "Değerlendirme kriterleri", href: `${base}?tab=kriterler` }]} />
      {tab === "siralama" ? <RankingTab eventId={eventId} archived={archived} /> : <CriteriaTab eventId={eventId} archived={archived} />}
    </div>
  );
}

async function RankingTab({ eventId, archived }: { eventId: string; archived: boolean }) {
  const r = await computeRanking(eventId);
  const invitations = await db.invitation.findMany({ where: { application: { eventId } }, orderBy: { createdAt: "desc" }, include: { application: { select: { id: true, fullName: true, category: true, status: true } } } });
  const cfg = r.cfg;
  const now = new Date();

  return (
    <div className="space-y-10">
      {/* Kontenjan doluluğu + sıradaki adım */}
      <div className={`grid items-stretch gap-5 ${archived ? "" : "lg:grid-cols-[1.7fr_1fr]"}`}>
        <section className="ink-panel p-6 sm:p-8" aria-label="Kontenjan doluluğu">
          <div className="grid gap-8 sm:grid-cols-2">
            {CATS.map((c, i) => {
              const q = r.quotas[c]!;
              const pct = q.quota ? Math.min(100, (q.occupied / q.quota) * 100) : 0;
              return (
                <div key={c} className={i ? "sm:border-l sm:border-white/15 sm:pl-8" : ""}>
                  <p className="ink-muted font-mono text-[11px] uppercase tracking-[0.16em]">{`${CATEGORY_LABEL[c]} kontenjanı`}</p>
                  <p className="big-num pop-in mt-3 text-[56px] sm:text-[64px]" style={{ animationDelay: `${i * 120}ms` }}>{q.occupied} <span className="ink-muted text-[28px]">/ {q.quota}</span></p>
                  <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label={`${CATEGORY_LABEL[c]} kontenjan doluluğu`} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${pct}%`, animationDelay: `${300 + i * 150}ms` }} />
                  </div>
                  <p className="ink-muted mt-2 text-xs">{`${q.free} boş kontenjan`}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
            <p className="ink-muted min-w-[240px] flex-1 text-[13px] leading-relaxed">
              Puan = kriter ağırlıklı ortalaması (0-100) + öncelik bonusu ({cfg.priorityYears.join(", ")}. sınıf: +{cfg.priorityBonus}) + önceki ret bonusu (+{cfg.rejectedBonus}).
              Kontenjan kadar aday <strong className="text-white">Asil</strong>, kalanlar <strong className="text-white">Yedek</strong> önerilir.
            </p>
            {!archived && (
              <div className="flex flex-wrap gap-2">
                <ActionForm action={refreshAllGithub}><input type="hidden" name="eventId" value={eventId} /><SubmitButton className={INK_BTN} pendingText="GitHub taranıyor…"><Github className="h-3.5 w-3.5" /> GitHub verilerini çek</SubmitButton></ActionForm>
                <ActionForm action={recomputeScores}><input type="hidden" name="eventId" value={eventId} /><SubmitButton className={INK_BTN}><RefreshCw className="h-3.5 w-3.5" /> Puanları yeniden hesapla</SubmitButton></ActionForm>
              </div>
            )}
          </div>
        </section>

        {!archived && (
          <section className="next-card flex flex-col p-6" aria-labelledby="oneri-baslik">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]"><Sparkles className="h-3.5 w-3.5" aria-hidden /> Sıradaki adım</p>
            <h2 id="oneri-baslik" className="mt-3 font-display text-[24px] font-semibold leading-[1.1] tracking-tight">Kontenjan önerisi hazır</h2>
            <p className="mt-2 flex-1 text-[14px] font-medium leading-relaxed opacity-80">Asil adaylar kabul edilip davet e-postası alır; diğerleri yedek olarak bilgilendirilir.</p>
            <ActionForm action={applyRecommendation} className="mt-5" confirm="Değerlendirmedeki tüm başvurulara öneri uygulanacak: Asil adaylar KABUL edilip davet e-postası, diğerleri YEDEK olarak bilgilendirme e-postası alacak. Onaylıyor musunuz?">
              <input type="hidden" name="eventId" value={eventId} /><SubmitButton className="btn rounded-full bg-[rgb(var(--mark-ink))] px-5 py-2.5 text-[#fffdf9] hover:bg-[rgb(var(--mark-ink)/0.88)]" pendingText="Uygulanıyor…"><Wand2 className="h-4 w-4" /> Öneriyi uygula</SubmitButton>
            </ActionForm>
          </section>
        )}
      </div>

      {r.criteria.length === 0 && <p className="alert alert-warning text-sm text-warning">Henüz değerlendirme kriteri tanımlanmamış; puanlar yalnızca bonuslardan oluşur. <Link className="link" href={`/panel/e/${eventId}/secim?tab=kriterler`}>Kriter ekleyin</Link>.</p>}

      {CATS.map((cat, ci) => {
        const list = r.rows.filter((x) => x.category === cat);
        return (
          <section key={cat} aria-labelledby={`aday-${cat}`}>
            <div className="sec-head"><span className="sec-no">{String(ci + 1).padStart(2, "0")}</span><h2 id={`aday-${cat}`}>{`${CATEGORY_LABEL[cat]} adayları`}</h2></div>
            <p className="-mt-1 mb-4 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">{`${list.length} başvuru · kontenjan ${r.quotas[cat]!.quota}`}</p>
            {list.length === 0 ? <EmptyState title="Bu kategoride aday yok" /> : (
              <Card>
                <TableWrap>
                  <table className="table">
                    <thead><tr><th>#</th><th>Aday</th><th>Sınıf / GNO</th><th>Puan</th><th>Durum</th><th>Öneri</th><th>Gerekçeli karar</th></tr></thead>
                    <tbody>
                      {list.map((x, i) => (
                        <Fragment key={x.id}>
                        {x.suggestion === "YEDEK" && list[i - 1]?.suggestion === "ASIL" && (
                          <tr aria-label="Kontenjan sınırı"><td colSpan={7} className="!border-b-0 !p-0">
                            <div className="flex items-center gap-3 bg-[rgb(var(--coral)/0.08)] px-4 py-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[rgb(var(--coral-text))]">
                              <span className="bar-fill h-px flex-1 bg-[rgb(var(--coral)/0.5)]" />Kontenjan sınırı · üstü asil, altı yedek önerisi<span className="h-px flex-1 bg-[rgb(var(--coral)/0.5)]" />
                            </div>
                          </td></tr>
                        )}
                        <tr>
                          <td className={`font-mono text-[22px] font-semibold leading-none tabular-nums tracking-tight ${x.suggestion === "ASIL" ? "text-[rgb(var(--coral-text))]" : "text-fg/30"}`}>{String(x.rank).padStart(2, "0")}</td>
                          <td>
                            <div className="flex items-start gap-3">
                              <Avatar name={x.fullName} size={32} />
                              <div className="min-w-0">
                                <Link href={`/panel/e/${eventId}/basvurular/${x.id}`} className="whitespace-nowrap font-medium underline-offset-4 hover:underline hover:decoration-[rgb(var(--coral))]">{x.fullName}</Link>
                                <div className="flex flex-wrap gap-1 pt-0.5">{x.studentVerified && <Badge tone="green">Doğrulandı</Badge>}{x.previouslyRejected && <Badge tone="orange">Önceki ret</Badge>}{x.hasGithub && <Badge tone="gray">GitHub</Badge>}</div>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap">{x.classYear}. sınıf · {x.gpa.toFixed(2)}</td>
                          <td className="whitespace-nowrap tabular-nums"><div className="flex items-center gap-2"><strong className="w-10 font-mono text-[15px]">{x.total.toFixed(1)}</strong><span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2"><span className="bar-fill block h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${Math.max(0, Math.min(100, x.total))}%` }} /></span></div><div className="text-xs text-muted">{x.base.toFixed(1)} + {x.bonus} bonus{x.manualCount ? ` · ${x.scoredCount}/${x.manualCount} puanlandı` : ""}</div>
                            <details className="mt-1 text-xs"><summary className="cursor-pointer text-[rgb(var(--coral-text))]">Döküm</summary>
                              <ul className="mt-1 space-y-0.5 text-muted">{x.parts.map((p) => <li key={p.name} className="flex justify-between gap-3"><span>{p.name}{p.auto && " ⚙"} ×{p.weight}</span><span className="tabular-nums">{p.value === null ? "—" : p.value.toFixed(0)}</span></li>)}</ul>
                            </details></td>
                          <td><StatusBadge status={x.status} labels={APP_STATUS_LABEL} />{x.invitationStatus && <div className="mt-1 text-xs text-muted">{INVITE_STATUS_LABEL[x.invitationStatus]}</div>}</td>
                          <td>{x.suggestion ? <Badge dot tone={x.suggestion === "ASIL" ? "green" : "orange"}>{x.suggestion === "ASIL" ? "Asil" : "Yedek"}</Badge> : <span className="text-muted">—</span>}</td>
                          <td>
                            {!archived && (x.status === "SUBMITTED" || x.status === "WAITLIST")
                              ? <ManualDecisionForm action={manualDecision} eventId={eventId} appId={x.id} statuses={{ accept: true, waitlist: x.status === "SUBMITTED", reject: true }} />
                              : x.manualReason ? <span className="text-xs text-muted" title={x.manualReason}>Gerekçe: {x.manualReason.slice(0, 60)}</span> : <span className="text-muted">—</span>}
                          </td>
                        </tr>
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </Card>
            )}
          </section>
        );
      })}

      <section aria-labelledby="davet-baslik">
        <div className="sec-head"><span className="sec-no">03</span><h2 id="davet-baslik">Davetleri yönet</h2></div>
        <div className="-mt-1 mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="flex max-w-2xl items-start gap-2.5 text-sm text-muted"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--coral-text))]" aria-hidden />Kabul edilen adaylar süre içinde katılımı onaylamalıdır. Onaylamayanların hakkı sona erer.</p>
          {!archived && <ActionForm action={processExpiredInvitations}><input type="hidden" name="eventId" value={eventId} /><SubmitButton className="btn-secondary btn-sm">Süresi dolanları işle</SubmitButton></ActionForm>}
        </div>
        <div className="space-y-5">
          {!archived && (
            <div className="grid gap-3 sm:grid-cols-2">
              {CATS.map((c) => {
                const q = r.quotas[c]!;
                const waiting = r.rows.filter((x) => x.category === c && x.status === "WAITLIST").length;
                return (
                  <div key={c} className="tile flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div><div className="font-display text-[17px] font-semibold tracking-tight">{CATEGORY_LABEL[c]}</div><div className="mt-0.5 text-xs text-muted">{q.free} boş kontenjan · {waiting} yedek</div></div>
                    {q.free > 0 && waiting > 0
                      ? <ActionButton action={inviteNextWaitlist} fields={{ eventId, category: c }} className="btn-primary btn-sm" confirm="Yedek listesindeki en yüksek puanlı aday davet edilecek. Onaylıyor musunuz?"><UserPlus className="h-3.5 w-3.5" /> Sıradaki yedeği davet et</ActionButton>
                      : <span className="rounded-full bg-surface-2 px-3 py-1 text-xs text-muted">{q.free === 0 ? "Kontenjan dolu" : "Yedek yok"}</span>}
                  </div>
                );
              })}
            </div>
          )}
          {invitations.length === 0 ? <EmptyState title="Henüz davet yok" description="Kabul edilen adaylar burada listelenir." /> : (
            <Card>
              <TableWrap>
                <table className="table">
                  <thead><tr><th>Aday</th><th>Kategori</th><th>Davet durumu</th><th>Son tarih</th><th>Yanıt</th></tr></thead>
                  <tbody>
                    {invitations.map((i) => (
                      <tr key={i.id}>
                        <td><div className="flex items-center gap-3"><Avatar name={i.application.fullName} size={28} /><Link href={`/panel/e/${eventId}/basvurular/${i.application.id}`} className="whitespace-nowrap font-medium underline-offset-4 hover:underline hover:decoration-[rgb(var(--coral))]">{i.application.fullName}</Link></div></td>
                        <td>{CATEGORY_LABEL[i.application.category]}</td>
                        <td><StatusBadge status={i.status} labels={INVITE_STATUS_LABEL} />{i.status === "PENDING" && i.deadline < now && <span className="ml-1 text-xs text-danger">süresi geçti</span>}</td>
                        <td className="whitespace-nowrap text-xs">{fmtDateTime(i.deadline)}</td>
                        <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(i.respondedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Card>
          )}
        </div>
      </section>
    </div>
  );
}

async function CriteriaTab({ eventId, archived }: { eventId: string; archived: boolean }) {
  const criteria = await db.criterion.findMany({ where: { eventId, scope: "SELECTION" }, orderBy: [{ order: "asc" }, { name: "asc" }], include: { _count: { select: { appScores: true } } } });
  const total = criteria.reduce((s, c) => s + c.weight, 0);
  const share = (w: number) => (total > 0 ? (w / total) * 100 : 0);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-8">
        {/* Ağırlık dağılımı */}
        <section className="ink-panel p-6 sm:p-8" aria-label="Ağırlık dağılımı">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="ink-muted flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em]"><Scale className="h-3.5 w-3.5" aria-hidden /> Ağırlık dağılımı</p>
              <p className="big-num mt-3 text-[52px]">{criteria.length} <span className="ink-muted text-[22px]">kriter</span></p>
            </div>
            <span className="ink-chip">Toplam ağırlık: {total}</span>
          </div>
          {criteria.length > 0 && (
            <>
              <div className="mt-6 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                {criteria.map((c, i) => <span key={c.id} className="bar-fill h-full bg-[rgb(var(--coral))]" style={{ width: `${share(c.weight)}%`, opacity: 1 - (i % 4) * 0.2, animationDelay: `${200 + i * 90}ms` }} />)}
              </div>
              <ul className="stagger mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {criteria.map((c, i) => (
                  <li key={c.id} className="flex items-baseline justify-between gap-3 text-sm" style={{ ["--i" as string]: Math.min(i, 8) }}>
                    <span className="flex min-w-0 items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full bg-[rgb(var(--coral))]" style={{ opacity: 1 - (i % 4) * 0.2 }} aria-hidden /><span className="truncate">{c.name}{c.source !== "MANUAL" && " ⚙"}</span></span>
                    <span className="ink-muted whitespace-nowrap font-mono text-xs tabular-nums">×{c.weight} · %{Math.round(share(c.weight))}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="kriter-baslik">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="kriter-baslik">Seçim kriterleri</h2></div>
          <p className="-mt-1 mb-5 max-w-3xl text-sm leading-relaxed text-muted">{`Toplam ağırlık: ${total}. Manuel kriterde organizatörlerin bağımsız puan ortalaması (ort−min)/(max−min)×100'e çevrilir; otomatik kriterler (⚙) sistemce 0-100 hesaplanır. Sonuç ağırlıklı ortalamadır.`}</p>
          {criteria.length === 0 ? <EmptyState title="Kriter tanımlı değil" description="Sağdaki formdan ilk kriteri ekleyin." /> : (
            <div className="stagger grid gap-4">
              {criteria.map((c, i) => (
                <div key={c.id} className="card overflow-hidden" style={{ ["--i" as string]: Math.min(i, 8) }}>
                  <div className="h-1 bg-surface-2" aria-hidden><div className="bar-fill h-full bg-[rgb(var(--coral))]" style={{ width: `${share(c.weight)}%` }} /></div>
                  <div className="grid gap-4 p-4 sm:grid-cols-[auto_1fr] sm:p-5">
                    <div className="flex items-baseline gap-2 sm:block sm:w-16">
                      <div className="big-num text-[30px] text-[rgb(var(--coral-text))]">%{Math.round(share(c.weight))}</div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted sm:mt-1">pay</div>
                    </div>
                    <div className="min-w-0">
                      <ActionForm action={updateCriterion} className="space-y-3">
                        <input type="hidden" name="eventId" value={eventId} />
                        <input type="hidden" name="criterionId" value={c.id} />
                        <div className="grid gap-3 sm:grid-cols-[1fr_170px_150px]">
                          <Field label="Ad" htmlFor={`n${c.id}`}><input id={`n${c.id}`} name="name" defaultValue={c.name} required minLength={2} maxLength={80} className="input" disabled={archived} /></Field>
                          <Field label="Kaynak" htmlFor={`s${c.id}`}><SourceSelect id={`s${c.id}`} value={c.source} disabled={archived} /></Field>
                          <Field label="Uygulanan" htmlFor={`c${c.id}`}><CategorySelect id={`c${c.id}`} value={c.category} disabled={archived} /></Field>
                        </div>
                        <div className="grid grid-cols-3 gap-3 sm:grid-cols-[90px_80px_80px_1fr] sm:items-end">
                          <Field label="Ağırlık" htmlFor={`w${c.id}`}><input id={`w${c.id}`} name="weight" type="number" step="0.1" min="0.1" defaultValue={c.weight} required className="input" disabled={archived} /></Field>
                          <Field label="Min" htmlFor={`a${c.id}`}><input id={`a${c.id}`} name="minScore" type="number" defaultValue={c.minScore} required className="input" disabled={archived} /></Field>
                          <Field label="Maks" htmlFor={`b${c.id}`}><input id={`b${c.id}`} name="maxScore" type="number" defaultValue={c.maxScore} required className="input" disabled={archived} /></Field>
                          {!archived && <div className="col-span-3 sm:col-span-1 sm:justify-self-end"><SubmitButton className="btn-secondary btn-sm">Kaydet</SubmitButton></div>}
                        </div>
                      </ActionForm>
                      {!archived && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-fg/15 pt-3 text-xs text-muted">
                          <span>{c.source === "MANUAL" ? `${c._count.appScores} puan girilmiş` : `${SOURCE_LABEL[c.source]} — organizatör puanı gerekmez`}</span>
                          <ActionButton action={deleteCriterion} fields={{ eventId, criterionId: c.id }} className="btn-danger btn-sm" confirm={`"${c.name}" kriteri ve ona verilen ${c._count.appScores} puan kalıcı olarak silinecek. Emin misiniz?`}><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {!archived && (
        <aside className="card p-5 sm:p-6 lg:sticky lg:top-24" aria-labelledby="yeni-kriter-baslik">
          <div className="mb-5 flex items-center gap-3">
            <span className="kit-ico h-10 w-10"><Plus className="h-4 w-4" aria-hidden /></span>
            <h2 id="yeni-kriter-baslik" className="font-display text-[19px] font-semibold tracking-tight">Yeni kriter</h2>
          </div>
          <ActionForm action={createCriterion} resetOnSuccess className="space-y-4">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Kriter adı" htmlFor="name" required><input id="name" name="name" required minLength={2} maxLength={80} className="input" placeholder="Örn. Portfolyo kalitesi" /></Field>
            <Field label="Kaynak" htmlFor="source" hint="GitHub: depo sayısı, son aktivite, dil çeşitliliği, takipçi (GitHub API). GNO: transkriptteki not ortalaması/4. Programlama dersleri: transkriptteki programlama/algoritma/veritabanı vb. derslerin AKTS ağırlıklı ortalaması/4."><SourceSelect id="source" value="MANUAL" /></Field>
            <Field label="Uygulanan adaylar" htmlFor="category" hint="Kategoriye özel kriter yalnızca o kategorideki adayların puanına girer."><CategorySelect id="category" value="ALL" /></Field>
            <Field label="Ağırlık" htmlFor="weight" required hint="0'dan büyük olmalı."><input id="weight" name="weight" type="number" step="0.1" min="0.1" defaultValue={1} required className="input" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Min puan" htmlFor="minScore"><input id="minScore" name="minScore" type="number" defaultValue={0} required className="input" /></Field>
              <Field label="Maks puan" htmlFor="maxScore"><input id="maxScore" name="maxScore" type="number" defaultValue={10} required className="input" /></Field>
            </div>
            <SubmitButton>Kriter ekle</SubmitButton>
          </ActionForm>
        </aside>
      )}
    </div>
  );
}

function CategorySelect({ id, value, disabled }: { id: string; value: string; disabled?: boolean }) {
  return (
    <select id={id} name="category" defaultValue={value} disabled={disabled} className="input">
      {Object.entries(CRITERION_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}

function SourceSelect({ id, value, disabled }: { id: string; value: string; disabled?: boolean }) {
  return (
    <select id={id} name="source" defaultValue={value} disabled={disabled} className="input">
      {Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}
