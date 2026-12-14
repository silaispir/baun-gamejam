import Link from "next/link";
import { Eye, FileText, Mail, PencilLine, Play, RotateCw, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { CountUp } from "@/components/home/motion";
import { fmtDateTime } from "@/lib/format";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, EmptyState, Field, PageHeader, Pagination, StatusBadge, TableWrap } from "@/components/ui";
import { EMAIL_TEMPLATE_KEYS, OUTBOX_STATUS_LABEL } from "@/components/events/admin-constants";
import { deleteTemplateAction, processOutboxAction, retryEmailAction, saveTemplateAction } from "@/server/admin";

const PER = 20;
const STATUSES = ["PENDING", "SENT", "FAILED"];

export default async function AdminMailPage({ searchParams }: { searchParams: Promise<{ durum?: string; sayfa?: string; onizle?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = STATUSES.includes(sp.durum ?? "") ? sp.durum! : "";
  const where = status ? { status } : {};
  const [total, counts, events, templates] = await Promise.all([
    db.emailOutbox.count({ where }),
    db.emailOutbox.groupBy({ by: ["status"], _count: true }),
    db.event.findMany({ select: { id: true, name: true, year: true }, orderBy: [{ year: "desc" }, { name: "asc" }] }),
    db.emailTemplate.findMany({ orderBy: [{ eventId: "asc" }, { key: "asc" }], include: { event: { select: { name: true } } } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PER));
  const page = Math.min(pageCount, Math.max(1, Number(sp.sayfa) || 1));
  const [mails, preview] = await Promise.all([
    db.emailOutbox.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER, select: { id: true, to: true, subject: true, template: true, status: true, attempts: true, lastError: true, createdAt: true, sentAt: true } }),
    sp.onizle ? db.emailOutbox.findUnique({ where: { id: sp.onizle } }) : null,
  ]);
  const cnt = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const q = (extra: Record<string, string>) => `/panel/admin/eposta?${new URLSearchParams({ ...(status ? { durum: status } : {}), ...extra })}`;
  const keyLabel = (k: string) => EMAIL_TEMPLATE_KEYS.find((x) => x.key === k)?.label ?? k;

  const allCount = STATUSES.reduce((n, s) => n + cnt(s), 0);
  const DOT: Record<string, string> = { PENDING: "bg-white/40", SENT: "bg-[rgb(var(--coral))]", FAILED: "bg-danger" };

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="E-posta kuyruğu" description="Gönderim kuyruğu, yeniden deneme ve e-posta şablonları."
        actions={<ActionButton action={processOutboxAction} className="btn-primary btn-sm"><Play className="h-3.5 w-3.5" aria-hidden /> Kuyruğu şimdi işle</ActionButton>} />

      <section className="ink-panel mb-6 p-6 sm:p-8" aria-label="Kuyruk özeti">
        <div className="grid items-end gap-8 lg:grid-cols-[auto_1fr]">
          <div>
            <p className="ink-chip"><Mail className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Kuyruk</p>
            <p className="big-num mt-4 text-[56px] sm:text-[72px]"><CountUp value={allCount} duration={1000} /></p>
            <p className="ink-muted mt-1 font-mono text-[10.5px] uppercase tracking-[0.14em]">toplam e-posta</p>
          </div>
          <div className="min-w-0">
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
              {STATUSES.map((s, i) => cnt(s) > 0 && <div key={s} className={`bar-fill h-full ${DOT[s]}`} style={{ width: `${(cnt(s) / Math.max(1, allCount)) * 100}%`, animationDelay: `${200 + i * 120}ms` }} />)}
            </div>
            <dl className="stagger mt-5 grid grid-cols-3 gap-4">
              {STATUSES.map((s, i) => (
                <div key={s} className="ink-stat" style={{ ["--i" as string]: i }}>
                  <dd className="big-num text-[30px] sm:text-[38px]"><CountUp value={cnt(s)} duration={1000} /></dd>
                  <dt className="ink-muted mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]"><span className={`h-2 w-2 rounded-full ${DOT[s]}`} aria-hidden />{OUTBOX_STATUS_LABEL[s]}</dt>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <div className="sec-head"><span className="sec-no">01</span><h2>Gönderim kuyruğu</h2></div>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Durum filtresi">
        <Link href="/panel/admin/eposta" className={status ? "btn-secondary btn-sm" : "btn-primary btn-sm"}>Tümü</Link>
        {STATUSES.map((s) => <Link key={s} href={`/panel/admin/eposta?durum=${s}`} className={status === s ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{OUTBOX_STATUS_LABEL[s]} ({cnt(s)})</Link>)}
      </nav>

      {preview && (
        <Card className="pop-in mb-6 overflow-hidden !border-[rgb(var(--coral)/0.6)]">
          <CardHeader title={`Önizleme: ${preview.subject}`} description={`Alıcı: ${preview.to}`} action={<Link href={q({})} className="btn-ghost btn-sm">Kapat</Link>} />
          <CardBody>
            {/* sandbox="" : betik, form, üst pencereye erişim yok */}
            <iframe sandbox="" srcDoc={preview.html} title="E-posta içeriği önizlemesi" className="h-[420px] w-full rounded-xl border border-border bg-white" />
          </CardBody>
        </Card>
      )}

      <Card>
        {mails.length === 0 ? <div className="p-5"><EmptyState title="Kuyrukta e-posta yok" description={status ? "Bu durumda e-posta bulunmuyor." : "Gönderilen veya bekleyen e-posta bulunmuyor."} /></div> : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Alıcı / konu</th><th>Şablon</th><th>Durum</th><th>Deneme</th><th>Oluşturma</th><th>Son hata</th><th /></tr></thead>
              <tbody>
                {mails.map((m) => (
                  <tr key={m.id} className={sp.onizle === m.id ? "bg-[rgb(var(--coral)/0.08)]" : ""}>
                    <td className="max-w-[260px]"><div className="truncate font-medium">{m.subject}</div><div className="truncate text-xs text-muted">{m.to}</div></td>
                    <td className="text-xs">{m.template ? keyLabel(m.template) : "—"}</td>
                    <td><StatusBadge status={m.status} labels={OUTBOX_STATUS_LABEL} /></td>
                    <td><div className="flex items-center gap-2"><span className="tabular-nums">{m.attempts}/5</span><span className="flex gap-0.5" aria-hidden>{Array.from({ length: 5 }, (_, i) => <i key={i} className={`h-3 w-1 rounded-full ${i < m.attempts ? (m.status === "FAILED" ? "bg-danger" : "bg-[rgb(var(--coral))]") : "bg-surface-2"}`} />)}</span></div></td>
                    <td className="whitespace-nowrap font-mono text-[11px] text-muted">{fmtDateTime(m.createdAt)}</td>
                    <td className="max-w-[220px] break-words text-xs text-danger">{m.lastError ?? ""}</td>
                    <td><div className="flex justify-end gap-1.5">
                      <Link href={q({ onizle: m.id })} className="btn-ghost btn-sm" aria-label="İçeriği önizle"><Eye className="h-3.5 w-3.5" /></Link>
                      {m.status === "FAILED" && <ActionButton action={retryEmailAction} fields={{ id: m.id }} className="btn-secondary btn-sm"><RotateCw className="h-3.5 w-3.5" aria-hidden /> Yeniden dene</ActionButton>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        <Pagination page={page} pageCount={pageCount} makeHref={(p) => q({ sayfa: String(p) })} />
      </Card>

      <div className="sec-head mt-14"><span className="sec-no">02</span><h2>E-posta şablonları</h2></div>
      <p className="mb-6 max-w-3xl text-sm leading-relaxed text-muted">
        Yer tutucular: <code className="rounded-md bg-[rgb(var(--coral)/0.13)] px-1.5 py-0.5 font-mono text-[12px] text-[rgb(var(--coral-deep))]">{"{{name}}"}</code> alıcı adı, <code className="rounded-md bg-[rgb(var(--coral)/0.13)] px-1.5 py-0.5 font-mono text-[12px] text-[rgb(var(--coral-deep))]">{"{{event}}"}</code> etkinlik adı, <code className="rounded-md bg-[rgb(var(--coral)/0.13)] px-1.5 py-0.5 font-mono text-[12px] text-[rgb(var(--coral-deep))]">{"{{link}}"}</code> işlem bağlantısı.
        Etkinliğe özel şablon varsa o, yoksa genel şablon, o da yoksa sistemin varsayılan metni kullanılır.
      </p>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="sablon-liste" className="min-w-0">
          <div className="mb-3 flex items-baseline justify-between gap-3"><h3 id="sablon-liste" className="font-display text-[17px] font-semibold tracking-tight">Kayıtlı şablonlar</h3><span className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{`${templates.length} şablon`}</span></div>
          {templates.length === 0 ? <EmptyState title="Özel şablon yok" description="Varsayılan metinler kullanılıyor." /> : (
            <ul className="stagger grid gap-2.5">
              {templates.map((t, i) => (
                <li key={t.id} className="tile tile-hover !p-0" style={{ ["--i" as string]: Math.min(i, 10) }}>
                  <details className="group px-5 py-3.5">
                    <summary className="flex cursor-pointer list-none items-center gap-2.5 text-sm [&::-webkit-details-marker]:hidden">
                      <span className="kit-ico h-8 w-8"><FileText className="h-3.5 w-3.5" aria-hidden /></span>
                      <span className="min-w-0 truncate font-medium">{keyLabel(t.key)}</span>
                      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">{t.event?.name ?? "Genel"}</span>
                      <span className="ml-auto text-xs font-medium text-[rgb(var(--coral-text))] group-open:hidden">Düzenle</span>
                    </summary>
                    <div className="mt-4 space-y-3 border-t border-border/70 pt-4">
                      <TemplateForm events={events} t={t} />
                      <ActionButton action={deleteTemplateAction} fields={{ id: t.id }} className="btn-danger btn-sm" confirm="Şablon silinecek; varsayılan metin kullanılacak. Emin misiniz?"><Trash2 className="h-3.5 w-3.5" aria-hidden /> Sil</ActionButton>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
        <Card className="lg:sticky lg:top-20">
          <CardHeader icon={<PencilLine className="h-4 w-4" />} title="Şablon ekle / güncelle" description="Aynı etkinlik+anahtar için kayıt varsa üzerine yazılır." />
          <CardBody>
            <TemplateForm events={events} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}

function TemplateForm({ events, t }: { events: { id: string; name: string; year: number }[]; t?: { key: string; eventId: string | null; subject: string; body: string } }) {
  const id = t ? `${t.eventId ?? "g"}-${t.key}` : "new";
  return (
    <ActionForm action={saveTemplateAction} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Şablon" htmlFor={`k-${id}`}><select id={`k-${id}`} name="key" defaultValue={t?.key} className="input">{EMAIL_TEMPLATE_KEYS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select></Field>
        <Field label="Kapsam" htmlFor={`e-${id}`}><select id={`e-${id}`} name="eventId" defaultValue={t?.eventId ?? ""} className="input"><option value="">Genel (tüm etkinlikler)</option>{events.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.year})</option>)}</select></Field>
      </div>
      <Field label="Konu" htmlFor={`s-${id}`}><input id={`s-${id}`} name="subject" defaultValue={t?.subject} required minLength={3} maxLength={200} className="input" /></Field>
      <Field label="İçerik" htmlFor={`b-${id}`}><textarea id={`b-${id}`} name="body" rows={6} defaultValue={t?.body} required minLength={5} maxLength={5000} className="input font-mono text-xs" /></Field>
      <SubmitButton className="btn-primary btn-sm" pendingText="Kaydediliyor…">Şablonu kaydet</SubmitButton>
    </ActionForm>
  );
}
