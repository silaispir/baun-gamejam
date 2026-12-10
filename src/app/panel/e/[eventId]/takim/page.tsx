import { Users, Github, KanbanSquare, ScrollText, LifeBuoy, Palette, Sparkles, Plus, Trash2, MapPin } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { activeTeamOf } from "@/lib/authz";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { CATEGORY_LABEL } from "@/lib/constants";
import { PageHeader, Card, CardHeader, CardBody, Field, EmptyState, Badge, StatusBadge, Avatar } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton, FileInput, Countdown } from "@/components/ui/client";
import { Swatch } from "@/components/teams/Swatch";
import { getJamTheme } from "@/server/jam";
import { creativeFieldsOf } from "@/server/teams";
import { updateTeamProfile, uploadTeamLogo, setMemberTask, createTeamTask, updateTeamTask, deleteTeamTask, createDevlog, deleteDevlog } from "@/server/team-work";
import { createTicket } from "@/server/support";

const TASK_COLS = [{ key: "TODO", label: "Yapılacak" }, { key: "DOING", label: "Yapılıyor" }, { key: "DONE", label: "Tamamlandı" }] as const;
const TASK_LABEL: Record<string, string> = { TODO: "Yapılacak", DOING: "Yapılıyor", DONE: "Tamamlandı" };
const TICKET_LABEL: Record<string, string> = { OPEN: "Açık", IN_PROGRESS: "İşlemde", RESOLVED: "Çözüldü" };

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["PARTICIPANT"]);
  const team = await activeTeamOf(ctx.user.id, eventId);
  if (!team) {
    return (
      <>
        <PageHeader eyebrow="Game Jam" title="Takımım" />
        <EmptyState icon={<Users className="h-5 w-5" />} title="Henüz bir takıma yerleştirilmediniz" description="Takımlar organizatörler tarafından oluşturulduğunda burada takım çalışma alanınız açılacak ve bildirim alacaksınız." />
      </>
    );
  }
  const [members, tasks, devlogs, tickets] = await Promise.all([
    db.teamMember.findMany({ where: { teamId: team.id, leftAt: null }, include: { user: { select: { id: true, name: true, avatarUrl: true } } }, orderBy: { joinedAt: "asc" } }),
    db.teamTask.findMany({ where: { teamId: team.id }, orderBy: { createdAt: "asc" } }),
    db.devlog.findMany({ where: { teamId: team.id }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.supportTicket.findMany({ where: { teamId: team.id, eventId }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const nameOf = new Map(members.map((m) => [m.userId, m.user.name]));
  const authorNames = new Map((await db.user.findMany({ where: { id: { in: [...new Set(devlogs.map((d) => d.authorId))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

  // Yaratıcı girdiler: yalnızca bu takımın aktif üyelerine ait
  const { fields } = creativeFieldsOf(ctx.event.creativeConfig);
  const inputs = await db.creativeInput.findMany({ where: { eventId, userId: { in: members.map((m) => m.userId) } }, orderBy: [{ kind: "asc" }, { index: "asc" }] });
  const theme = getJamTheme(ctx.event, ctx.user);

  return (
    <>
      <PageHeader eyebrow="Game Jam" title={<span className="flex items-center gap-3">{team.logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={team.logoUrl} alt="" className="h-10 w-10 rounded-xl object-cover" />}{team.name}</span>}
        description={<>{team.profile ?? "Takım profili henüz yazılmadı."}{team.workspace && <span className="mt-2 flex items-center gap-1.5 text-sm font-medium text-fg"><MapPin className="h-4 w-4 text-brand" aria-hidden /> Çalışma alanı: {team.workspace}</span>}</>}
        actions={team.repoUrl ? <a className="btn-secondary btn-sm" href={team.repoUrl} target="_blank" rel="noopener noreferrer"><Github className="h-3.5 w-3.5" /> Repo</a> : undefined} />

      <div className="space-y-6">
        <Card>
          <CardHeader icon={<Sparkles className="h-4 w-4" />} title="Game Jam teması" />
          <CardBody>
            {theme.revealed ? (
              theme.theme ? <p className="font-display text-2xl font-semibold">{theme.theme}</p> : <p className="text-sm text-muted">Tema henüz girilmedi.</p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted">Tema açıklanma zamanı: {fmtDateTime(theme.revealAt)}</p>
                <div className="inline-block rounded-xl bg-gray-900 p-3 text-white"><Countdown to={theme.revealAt.toISOString()} label="Temanın açıklanmasına" /></div>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Takım bilgileri" />
            <CardBody className="space-y-5">
              <ActionForm action={updateTeamProfile} className="space-y-3">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
                <Field label="Takım adı" htmlFor="name" required><input id="name" name="name" required minLength={2} maxLength={40} defaultValue={team.name} className="input" /></Field>
                <Field label="Takım profili" htmlFor="profile" hint="En fazla 1000 karakter."><textarea id="profile" name="profile" rows={3} maxLength={1000} defaultValue={team.profile ?? ""} className="input" /></Field>
                <Field label="GitHub repo adresi" htmlFor="repoUrl" hint="https://github.com/kullanici/depo"><input id="repoUrl" name="repoUrl" type="url" maxLength={200} defaultValue={team.repoUrl ?? ""} className="input" placeholder="https://github.com/…" /></Field>
                <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
              </ActionForm>
              <ActionForm action={uploadTeamLogo} className="space-y-2 border-t border-border pt-4">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
                <Field label="Takım logosu" htmlFor="logo" hint="PNG, JPG veya WebP · en fazla 5 MB"><FileInput id="logo" name="logo" accept="image/png,image/jpeg,image/webp" maxMb={5} required /></Field>
                <SubmitButton className="btn-secondary" pendingText="Yükleniyor…">Logoyu yükle</SubmitButton>
              </ActionForm>
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon={<Users className="h-4 w-4" />} title="Üyeler ve görevleri" description={`${members.length} aktif üye`} />
            <CardBody className="space-y-4">
              {members.map((m) => (
                <div key={m.id} className="space-y-2 border-b border-border pb-4 last:border-0 last:pb-0">
                  <div className="flex items-center gap-3"><Avatar name={m.user.name} src={m.user.avatarUrl} size={32} /><span className="font-medium">{m.user.name}</span><Badge tone={m.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[m.role]}</Badge></div>
                  <ActionForm action={setMemberTask} className="flex gap-2" showSuccess={false}>
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} /><input type="hidden" name="memberId" value={m.id} />
                    <input name="task" maxLength={80} defaultValue={m.task ?? ""} className="input" placeholder="Görev / sorumluluk (ör. oyun mekaniği)" aria-label={`${m.user.name} görevi`} />
                    <SubmitButton className="btn-secondary btn-sm">Kaydet</SubmitButton>
                  </ActionForm>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>

        <Card>
          <CardHeader icon={<Palette className="h-4 w-4" />} title="Takımın yaratıcı girdileri" description="Yalnızca bu takımın üyelerinin girdileri gösterilir." />
          <CardBody>
            {inputs.length === 0 ? <p className="text-sm text-muted">Takım üyeleri henüz yaratıcı girdi eklemedi.</p> : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {members.map((m) => {
                  const mine = inputs.filter((i) => i.userId === m.userId);
                  if (!mine.length) return null;
                  return (
                    <div key={m.id} className="space-y-2 rounded-xl border border-border bg-surface-2/40 p-3">
                      <p className="text-sm font-semibold">{m.user.name}</p>
                      {fields.map((f) => {
                        const items = mine.filter((i) => i.kind === f.kind);
                        if (!items.length) return null;
                        return (
                          <div key={f.kind}>
                            <p className="text-xs text-muted">{f.label}</p>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {items.map((i) => f.kind === "COLOR" ? <Swatch key={i.id} value={i.value} /> : <span key={i.id} className="rounded-lg bg-surface px-2 py-1 text-sm">{i.value}</span>)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<KanbanSquare className="h-4 w-4" />} title="Görev panosu" description={`${tasks.filter((t) => t.status === "DONE").length} / ${tasks.length} görev tamamlandı`} />
          <CardBody className="space-y-5">
            <ActionForm action={createTeamTask} resetOnSuccess className="grid gap-2 sm:grid-cols-[1fr_200px_auto]" showSuccess={false}>
              <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
              <input name="title" required minLength={2} maxLength={120} className="input" placeholder="Yeni görev…" aria-label="Görev başlığı" />
              <select name="assigneeId" className="input" aria-label="Atanan" defaultValue=""><option value="">Atanmamış</option>{members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</select>
              <SubmitButton className="btn-primary"><Plus className="h-4 w-4" /> Ekle</SubmitButton>
            </ActionForm>
            {tasks.length === 0 ? <p className="text-sm text-muted">Henüz görev yok.</p> : (
              <div className="grid gap-4 md:grid-cols-3">
                {TASK_COLS.map((col) => (
                  <div key={col.key} className="rounded-xl bg-surface-2/50 p-3">
                    <div className="mb-3 flex items-center justify-between text-sm font-semibold">{col.label}<Badge>{tasks.filter((t) => t.status === col.key).length}</Badge></div>
                    <div className="space-y-2">
                      {tasks.filter((t) => t.status === col.key).map((t) => (
                        <div key={t.id} className="space-y-2 rounded-lg border border-border bg-surface p-2.5 text-sm">
                          <p className="font-medium">{t.title}</p>
                          <p className="text-xs text-muted">{t.assigneeId ? nameOf.get(t.assigneeId) ?? "Ayrılmış üye" : "Atanmamış"}</p>
                          <ActionForm action={updateTeamTask} className="flex flex-wrap gap-1.5" showSuccess={false}>
                            <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} /><input type="hidden" name="taskId" value={t.id} />
                            <select name="status" defaultValue={t.status} className="input !w-auto !py-1 text-xs" aria-label="Durum">{TASK_COLS.map((c) => <option key={c.key} value={c.key}>{TASK_LABEL[c.key]}</option>)}</select>
                            <select name="assigneeId" defaultValue={t.assigneeId && nameOf.has(t.assigneeId) ? t.assigneeId : ""} className="input !w-auto !py-1 text-xs" aria-label="Atanan"><option value="">Atanmamış</option>{members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</select>
                            <SubmitButton className="btn-secondary btn-sm">Güncelle</SubmitButton>
                          </ActionForm>
                          <ActionButton action={deleteTeamTask} fields={{ eventId, teamId: team.id, taskId: t.id }} className="btn-ghost btn-sm text-danger" confirm="Görev silinsin mi?"><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<ScrollText className="h-4 w-4" />} title="Devlog" description="Geliştirme sürecini kaydedin; organizatörler son güncellemeyi izler." />
          <CardBody className="space-y-5">
            <ActionForm action={createDevlog} resetOnSuccess className="space-y-3">
              <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
              <Field label="Başlık" htmlFor="dl-title" required><input id="dl-title" name="title" required minLength={3} maxLength={120} className="input" /></Field>
              <Field label="Metin" htmlFor="dl-body" required><textarea id="dl-body" name="body" rows={4} required minLength={10} maxLength={5000} className="input" /></Field>
              <SubmitButton pendingText="Yayınlanıyor…">Yayınla</SubmitButton>
            </ActionForm>
            {devlogs.length === 0 ? <p className="text-sm text-muted">Henüz devlog yazısı yok.</p> : (
              <ol className="space-y-4 border-l-2 border-border pl-4">
                {devlogs.map((d) => (
                  <li key={d.id} className="relative">
                    <span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" aria-hidden />
                    <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">{d.title}</h4><span className="text-xs text-muted">{authorNames.get(d.authorId) ?? "—"} · {fmtDateTime(d.createdAt)}</span></div>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{d.body}</p>
                    {d.authorId === ctx.user.id && <div className="mt-1"><ActionButton action={deleteDevlog} fields={{ eventId, teamId: team.id, devlogId: d.id }} className="btn-ghost btn-sm text-danger" confirm="Devlog yazısı silinsin mi?">Sil</ActionButton></div>}
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<LifeBuoy className="h-4 w-4" />} title="Destek talepleri" description="Teknik veya organizasyonel sorunlar için organizatör ve eğitmenlere ulaşın." />
          <CardBody className="space-y-5">
            <ActionForm action={createTicket} resetOnSuccess className="space-y-3">
              <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
              <Field label="Başlık" htmlFor="tk-title" required><input id="tk-title" name="title" required minLength={5} maxLength={120} className="input" /></Field>
              <Field label="Açıklama" htmlFor="tk-body" required><textarea id="tk-body" name="body" rows={3} required minLength={10} maxLength={2000} className="input" /></Field>
              <SubmitButton pendingText="Gönderiliyor…">Talep oluştur</SubmitButton>
            </ActionForm>
            {tickets.length === 0 ? <p className="text-sm text-muted">Takımınızın destek talebi yok.</p> : (
              <ul className="space-y-3">
                {tickets.map((t) => (
                  <li key={t.id} className="rounded-xl border border-border p-3">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{t.title}</span><StatusBadge status={t.status} labels={TICKET_LABEL} /><span className="ml-auto text-xs text-muted">{fmtDateTime(t.createdAt)}</span></div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{t.body}</p>
                    {t.response && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-brand/5 p-2.5 text-sm"><span className="font-semibold">Yanıt: </span>{t.response}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
