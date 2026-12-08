import Link from "next/link";
import { Eye, Play, RotateCw, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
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

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="E-posta kuyruğu" description="Gönderim kuyruğu, yeniden deneme ve e-posta şablonları."
        actions={<ActionButton action={processOutboxAction} className="btn-primary btn-sm"><Play className="h-3.5 w-3.5" aria-hidden /> Kuyruğu şimdi işle</ActionButton>} />

      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Durum filtresi">
        <Link href="/panel/admin/eposta" className={status ? "btn-secondary btn-sm" : "btn-primary btn-sm"}>Tümü</Link>
        {STATUSES.map((s) => <Link key={s} href={`/panel/admin/eposta?durum=${s}`} className={status === s ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{OUTBOX_STATUS_LABEL[s]} ({cnt(s)})</Link>)}
      </nav>

      {preview && (
        <Card className="mb-6">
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
                  <tr key={m.id}>
                    <td className="max-w-[260px]"><div className="truncate font-medium">{m.subject}</div><div className="truncate text-xs text-muted">{m.to}</div></td>
                    <td className="text-xs">{m.template ? keyLabel(m.template) : "—"}</td>
                    <td><StatusBadge status={m.status} labels={OUTBOX_STATUS_LABEL} /></td>
                    <td className="tabular-nums">{m.attempts}/5</td>
                    <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(m.createdAt)}</td>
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

      <h2 className="mb-1 mt-12 text-xl font-semibold">E-posta şablonları</h2>
      <p className="mb-4 max-w-3xl text-sm text-muted">
        Yer tutucular: <code className="rounded bg-surface-2 px-1">{"{{name}}"}</code> alıcı adı, <code className="rounded bg-surface-2 px-1">{"{{event}}"}</code> etkinlik adı, <code className="rounded bg-surface-2 px-1">{"{{link}}"}</code> işlem bağlantısı.
        Etkinliğe özel şablon varsa o, yoksa genel şablon, o da yoksa sistemin varsayılan metni kullanılır.
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Şablon ekle / güncelle" description="Aynı etkinlik+anahtar için kayıt varsa üzerine yazılır." />
          <CardBody>
            <TemplateForm events={events} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Kayıtlı şablonlar" description={`${templates.length} şablon`} />
          {templates.length === 0 ? <CardBody><EmptyState title="Özel şablon yok" description="Varsayılan metinler kullanılıyor." /></CardBody> : (
            <ul className="divide-y divide-border">
              {templates.map((t) => (
                <li key={t.id}>
                  <details className="group px-5 py-3">
                    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm [&::-webkit-details-marker]:hidden">
                      <span className="font-medium">{keyLabel(t.key)}</span>
                      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted">{t.event?.name ?? "Genel"}</span>
                      <span className="ml-auto text-xs text-brand group-open:hidden">Düzenle</span>
                    </summary>
                    <div className="mt-3 space-y-3">
                      <TemplateForm events={events} t={t} />
                      <ActionButton action={deleteTemplateAction} fields={{ id: t.id }} className="btn-danger btn-sm" confirm="Şablon silinecek; varsayılan metin kullanılacak. Emin misiniz?"><Trash2 className="h-3.5 w-3.5" aria-hidden /> Sil</ActionButton>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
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
