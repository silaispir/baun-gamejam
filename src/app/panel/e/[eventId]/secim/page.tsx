import { Fragment } from "react";
import Link from "next/link";
import { Github, ListChecks, Mail, RefreshCw, Trash2, UserPlus, Wand2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { APP_STATUS_LABEL, CATEGORY_LABEL, INVITE_STATUS_LABEL } from "@/lib/constants";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, PageHeader, Stat, StatusBadge, TableWrap, Tabs } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { ManualDecisionForm } from "@/components/applications/ManualDecisionForm";
import { applyRecommendation, createCriterion, deleteCriterion, inviteNextWaitlist, manualDecision, processExpiredInvitations, recomputeScores, refreshAllGithub, updateCriterion } from "@/server/selection";
import { SOURCE_LABEL, CRITERION_CATEGORY_LABEL } from "@/server/auto-score";
import { computeRanking, expireInvitations } from "@/server/invitations";

export const metadata = { title: "Seçim ve kabul" };
export const dynamic = "force-dynamic";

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
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {(["PROGRAMMER", "DESIGNER"] as const).map((c) => (
          <Stat key={c} label={`${CATEGORY_LABEL[c]} kontenjanı`} value={`${r.quotas[c]!.occupied} / ${r.quotas[c]!.quota}`} hint={`${r.quotas[c]!.free} boş kontenjan`} icon={<ListChecks className="h-4 w-4" />} />
        ))}
      </div>

      <Card>
        <CardBody className="flex flex-wrap items-center gap-3">
          <div className="min-w-[240px] flex-1 text-sm text-muted">
            Puan = kriter ağırlıklı ortalaması (0-100) + öncelik bonusu ({cfg.priorityYears.join(", ")}. sınıf: +{cfg.priorityBonus}) + önceki ret bonusu (+{cfg.rejectedBonus}).
            Kontenjan kadar aday <strong>Asil</strong>, kalanlar <strong>Yedek</strong> önerilir.
          </div>
          {!archived && (
            <>
              <ActionForm action={refreshAllGithub}><input type="hidden" name="eventId" value={eventId} /><SubmitButton className="btn-secondary btn-sm" pendingText="GitHub taranıyor…"><Github className="h-3.5 w-3.5" /> GitHub verilerini çek</SubmitButton></ActionForm>
              <ActionForm action={recomputeScores}><input type="hidden" name="eventId" value={eventId} /><SubmitButton className="btn-secondary btn-sm"><RefreshCw className="h-3.5 w-3.5" /> Puanları yeniden hesapla</SubmitButton></ActionForm>
              <ActionForm action={applyRecommendation} confirm="Değerlendirmedeki tüm başvurulara öneri uygulanacak: Asil adaylar KABUL edilip davet e-postası, diğerleri YEDEK olarak bilgilendirme e-postası alacak. Onaylıyor musunuz?">
                <input type="hidden" name="eventId" value={eventId} /><SubmitButton className="btn-primary btn-sm" pendingText="Uygulanıyor…"><Wand2 className="h-3.5 w-3.5" /> Öneriyi uygula</SubmitButton>
              </ActionForm>
            </>
          )}
        </CardBody>
      </Card>

      {r.criteria.length === 0 && <p className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">Henüz değerlendirme kriteri tanımlanmamış; puanlar yalnızca bonuslardan oluşur. <Link className="link" href={`/panel/e/${eventId}/secim?tab=kriterler`}>Kriter ekleyin</Link>.</p>}

      {(["PROGRAMMER", "DESIGNER"] as const).map((cat) => {
        const list = r.rows.filter((x) => x.category === cat);
        return (
          <Card key={cat}>
            <CardHeader title={`${CATEGORY_LABEL[cat]} adayları`} description={`${list.length} başvuru · kontenjan ${r.quotas[cat]!.quota}`} />
            {list.length === 0 ? <div className="p-5"><EmptyState title="Bu kategoride aday yok" /></div> : (
              <TableWrap>
                <table className="table">
                  <thead><tr><th>#</th><th>Aday</th><th>Sınıf / GNO</th><th>Puan</th><th>Durum</th><th>Öneri</th><th>Gerekçeli karar</th></tr></thead>
                  <tbody>
                    {list.map((x, i) => (
                      <Fragment key={x.id}>
                      {x.suggestion === "YEDEK" && list[i - 1]?.suggestion === "ASIL" && (
                        <tr aria-label="Kontenjan sınırı"><td colSpan={7} className="!border-b-0 !p-0">
                          <div className="flex items-center gap-3 bg-accent/[0.06] px-4 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-accent">
                            <span className="h-px flex-1 bg-accent/40" />Kontenjan sınırı · üstü asil, altı yedek önerisi<span className="h-px flex-1 bg-accent/40" />
                          </div>
                        </td></tr>
                      )}
                      <tr>
                        <td className="font-mono text-xs tabular-nums text-muted">{String(x.rank).padStart(2, "0")}</td>
                        <td>
                          <Link href={`/panel/e/${eventId}/basvurular/${x.id}`} className="font-medium hover:text-brand">{x.fullName}</Link>
                          <div className="flex flex-wrap gap-1 pt-0.5">{x.studentVerified && <Badge tone="green">Doğrulandı</Badge>}{x.previouslyRejected && <Badge tone="orange">Önceki ret</Badge>}{x.hasGithub && <Badge tone="gray">GitHub</Badge>}</div>
                        </td>
                        <td className="whitespace-nowrap">{x.classYear}. sınıf · {x.gpa.toFixed(2)}</td>
                        <td className="whitespace-nowrap tabular-nums"><div className="flex items-center gap-2"><strong className="w-10 font-mono text-[15px]">{x.total.toFixed(1)}</strong><span className="h-1.5 w-16 overflow-hidden rounded-sm bg-surface-2"><span className="block h-full bg-fg" style={{ width: `${Math.min(100, x.total)}%` }} /></span></div><div className="text-xs text-muted">{x.base.toFixed(1)} + {x.bonus} bonus{x.manualCount ? ` · ${x.scoredCount}/${x.manualCount} puanlandı` : ""}</div>
                          <details className="mt-1 text-xs"><summary className="cursor-pointer text-brand">Döküm</summary>
                            <ul className="mt-1 space-y-0.5 text-muted">{x.parts.map((p) => <li key={p.name} className="flex justify-between gap-3"><span>{p.name}{p.auto && " ⚙"} ×{p.weight}</span><span className="tabular-nums">{p.value === null ? "—" : p.value.toFixed(0)}</span></li>)}</ul>
                          </details></td>
                        <td><StatusBadge status={x.status} labels={APP_STATUS_LABEL} />{x.invitationStatus && <div className="mt-1 text-xs text-muted">{INVITE_STATUS_LABEL[x.invitationStatus]}</div>}</td>
                        <td>{x.suggestion ? <Badge tone={x.suggestion === "ASIL" ? "green" : "orange"}>{x.suggestion === "ASIL" ? "Asil" : "Yedek"}</Badge> : <span className="text-muted">—</span>}</td>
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
            )}
          </Card>
        );
      })}

      <Card>
        <CardHeader title="Davetleri yönet" description="Kabul edilen adaylar süre içinde katılımı onaylamalıdır. Onaylamayanların hakkı sona erer." icon={<Mail className="h-4 w-4" />}
          action={!archived && <ActionForm action={processExpiredInvitations}><input type="hidden" name="eventId" value={eventId} /><SubmitButton className="btn-secondary btn-sm">Süresi dolanları işle</SubmitButton></ActionForm>} />
        <CardBody className="space-y-5">
          {!archived && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(["PROGRAMMER", "DESIGNER"] as const).map((c) => {
                const q = r.quotas[c]!;
                const waiting = r.rows.filter((x) => x.category === c && x.status === "WAITLIST").length;
                return (
                  <div key={c} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
                    <div><div className="font-medium">{CATEGORY_LABEL[c]}</div><div className="text-xs text-muted">{q.free} boş kontenjan · {waiting} yedek</div></div>
                    {q.free > 0 && waiting > 0
                      ? <ActionButton action={inviteNextWaitlist} fields={{ eventId, category: c }} className="btn-primary btn-sm" confirm="Yedek listesindeki en yüksek puanlı aday davet edilecek. Onaylıyor musunuz?"><UserPlus className="h-3.5 w-3.5" /> Sıradaki yedeği davet et</ActionButton>
                      : <span className="text-xs text-muted">{q.free === 0 ? "Kontenjan dolu" : "Yedek yok"}</span>}
                  </div>
                );
              })}
            </div>
          )}
          {invitations.length === 0 ? <EmptyState title="Henüz davet yok" description="Kabul edilen adaylar burada listelenir." /> : (
            <TableWrap>
              <table className="table">
                <thead><tr><th>Aday</th><th>Kategori</th><th>Davet durumu</th><th>Son tarih</th><th>Yanıt</th></tr></thead>
                <tbody>
                  {invitations.map((i) => (
                    <tr key={i.id}>
                      <td><Link href={`/panel/e/${eventId}/basvurular/${i.application.id}`} className="font-medium hover:text-brand">{i.application.fullName}</Link></td>
                      <td>{CATEGORY_LABEL[i.application.category]}</td>
                      <td><StatusBadge status={i.status} labels={INVITE_STATUS_LABEL} />{i.status === "PENDING" && i.deadline < now && <span className="ml-1 text-xs text-danger">süresi geçti</span>}</td>
                      <td className="whitespace-nowrap text-xs">{fmtDateTime(i.deadline)}</td>
                      <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(i.respondedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

async function CriteriaTab({ eventId, archived }: { eventId: string; archived: boolean }) {
  const criteria = await db.criterion.findMany({ where: { eventId, scope: "SELECTION" }, orderBy: [{ order: "asc" }, { name: "asc" }], include: { _count: { select: { appScores: true } } } });
  const total = criteria.reduce((s, c) => s + c.weight, 0);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader title="Seçim kriterleri" description={`Toplam ağırlık: ${total}. Manuel kriterde organizatörlerin bağımsız puan ortalaması (ort−min)/(max−min)×100'e çevrilir; otomatik kriterler (⚙) sistemce 0-100 hesaplanır. Sonuç ağırlıklı ortalamadır.`} />
        <CardBody className="space-y-4">
          {criteria.length === 0 ? <EmptyState title="Kriter tanımlı değil" description="Sağdaki formdan ilk kriteri ekleyin." /> : criteria.map((c) => (
            <div key={c.id} className="rounded-xl border border-border p-4">
              <ActionForm action={updateCriterion} className="grid gap-3 sm:grid-cols-[1fr_170px_150px_75px_65px_65px_auto] sm:items-end">
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="criterionId" value={c.id} />
                <Field label="Ad" htmlFor={`n${c.id}`}><input id={`n${c.id}`} name="name" defaultValue={c.name} required minLength={2} maxLength={80} className="input" disabled={archived} /></Field>
                <Field label="Kaynak" htmlFor={`s${c.id}`}><SourceSelect id={`s${c.id}`} value={c.source} disabled={archived} /></Field>
                <Field label="Uygulanan" htmlFor={`c${c.id}`}><CategorySelect id={`c${c.id}`} value={c.category} disabled={archived} /></Field>
                <Field label="Ağırlık" htmlFor={`w${c.id}`}><input id={`w${c.id}`} name="weight" type="number" step="0.1" min="0.1" defaultValue={c.weight} required className="input" disabled={archived} /></Field>
                <Field label="Min" htmlFor={`a${c.id}`}><input id={`a${c.id}`} name="minScore" type="number" defaultValue={c.minScore} required className="input" disabled={archived} /></Field>
                <Field label="Maks" htmlFor={`b${c.id}`}><input id={`b${c.id}`} name="maxScore" type="number" defaultValue={c.maxScore} required className="input" disabled={archived} /></Field>
                {!archived && <SubmitButton className="btn-secondary btn-sm">Kaydet</SubmitButton>}
              </ActionForm>
              {!archived && (
                <div className="mt-2 flex items-center justify-between text-xs text-muted">
                  <span>{c.source === "MANUAL" ? `${c._count.appScores} puan girilmiş` : `${SOURCE_LABEL[c.source]} — organizatör puanı gerekmez`}</span>
                  <ActionButton action={deleteCriterion} fields={{ eventId, criterionId: c.id }} className="btn-danger btn-sm" confirm={`"${c.name}" kriteri ve ona verilen ${c._count.appScores} puan kalıcı olarak silinecek. Emin misiniz?`}><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                </div>
              )}
            </div>
          ))}
        </CardBody>
      </Card>
      {!archived && (
        <Card className="h-fit">
          <CardHeader title="Yeni kriter" />
          <CardBody>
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
          </CardBody>
        </Card>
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
