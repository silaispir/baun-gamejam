import { Users, Github, KanbanSquare, ScrollText, LifeBuoy, Palette, Sparkles, Plus, Trash2, MapPin } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { activeTeamOf } from "@/lib/authz";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { CATEGORY_LABEL } from "@/lib/constants";
import { PageHeader, Card, CardHeader, CardBody, Field, EmptyState, Badge, StatusBadge, Avatar } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton, FileInput, Countdown } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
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
  const doneCount = tasks.filter((t) => t.status === "DONE").length;
  const donePct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <>
      <PageHeader eyebrow="Game Jam" title={<span className="flex items-center gap-3">{team.logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={team.logoUrl} alt="" className="h-10 w-10 rounded-xl object-cover" />}{team.name}</span>}
        description={<>{team.profile ?? "Takım profili henüz yazılmadı."}{team.workspace && <span className="mt-2 flex items-center gap-1.5 text-sm font-medium text-fg"><MapPin className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden /> Çalışma alanı: {team.workspace}</span>}</>}
        actions={team.repoUrl ? <a className="btn-secondary btn-sm" href={team.repoUrl} target="_blank" rel="noopener noreferrer"><Github className="h-3.5 w-3.5" /> Repo</a> : undefined} />

      {/* Tema + takımın anlık durumu */}
      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Takım özeti">
        <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ink-muted"><Sparkles className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Game Jam teması</p>
            {theme.revealed ? (
              theme.theme
                ? <p className="pop-in mt-3 break-words font-display text-[34px] font-semibold leading-[1.02] tracking-[-0.035em] text-[rgb(var(--coral))] sm:text-[48px]">{theme.theme}</p>
                : <p className="mt-3 text-sm ink-muted">Tema henüz girilmedi.</p>
            ) : (
              <div className="mt-3 space-y-4">
                <p className="text-sm ink-muted">Tema açıklanma zamanı: {fmtDateTime(theme.revealAt)}</p>
                <Countdown to={theme.revealAt.toISOString()} label="Temanın açıklanmasına" />
              </div>
            )}
            <ul className="stagger mt-7 flex flex-wrap gap-2" aria-label="Takım üyeleri">
              {members.map((m, i) => (
                <li key={m.id} className="ink-chip !py-1 !pl-1" style={{ ["--i" as string]: i }}><Avatar name={m.user.name} src={m.user.avatarUrl} size={24} />{m.user.name}</li>
              ))}
            </ul>
          </div>
          <div>
            <dl className="stagger grid grid-cols-3 gap-4">
              {[{ l: "Üye", v: members.length }, { l: "Görev", v: tasks.length }, { l: "Devlog", v: devlogs.length }].map((s, i) => (
                <div key={s.l} className="ink-stat" style={{ ["--i" as string]: i }}>
                  <dd className="big-num text-[36px]"><CountUp value={s.v} duration={1000} /></dd>
                  <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">{s.l}</dt>
                </div>
              ))}
            </dl>
            <div className="mt-6">
              <div className="flex items-center justify-between gap-3 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted"><span>Görev ilerlemesi</span><span>%{donePct}</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Görev ilerlemesi" aria-valuenow={donePct} aria-valuemin={0} aria-valuemax={100}>
                <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${donePct}%` }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-12">
        {/* 01 Görev panosu */}
        <section aria-labelledby="sec-gorev">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="sec-gorev" className="inline-flex items-center gap-2"><KanbanSquare className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden />Görev panosu</h2></div>
          <p className="-mt-1 mb-4 text-[13px] text-muted">{`${doneCount} / ${tasks.length} görev tamamlandı`}</p>
          <ActionForm action={createTeamTask} resetOnSuccess className="card mb-5 grid gap-2 border-dashed p-3 sm:grid-cols-[1fr_200px_auto]" showSuccess={false}>
            <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
            <input name="title" required minLength={2} maxLength={120} className="input" placeholder="Yeni görev…" aria-label="Görev başlığı" />
            <select name="assigneeId" className="input" aria-label="Atanan" defaultValue=""><option value="">Atanmamış</option>{members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</select>
            <SubmitButton className="btn-primary"><Plus className="h-4 w-4" /> Ekle</SubmitButton>
          </ActionForm>
          {tasks.length === 0 ? <p className="text-sm text-muted">Henüz görev yok.</p> : (
            <div className="grid items-start gap-4 md:grid-cols-3">
              {TASK_COLS.map((col) => {
                const list = tasks.filter((t) => t.status === col.key);
                return (
                  <div key={col.key} className="kan-col">
                    <header><span className="inline-flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${col.key === "DONE" ? "bg-success" : col.key === "DOING" ? "bg-[rgb(var(--coral))]" : "bg-fg/30"}`} aria-hidden />{col.label}</span><Badge>{list.length}</Badge></header>
                    <div className="stagger space-y-2">
                      {list.map((t, i) => (
                        <div key={t.id} className="tile tile-hover !p-3 text-sm" style={{ ["--i" as string]: i }}>
                          <div className="space-y-2">
                            <p className={`font-medium ${t.status === "DONE" ? "text-muted line-through decoration-fg/30" : ""}`}>{t.title}</p>
                            <p className="font-mono text-[11px] text-muted">{t.assigneeId ? nameOf.get(t.assigneeId) ?? "Ayrılmış üye" : "Atanmamış"}</p>
                            <ActionForm action={updateTeamTask} className="flex flex-wrap gap-1.5" showSuccess={false}>
                              <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} /><input type="hidden" name="taskId" value={t.id} />
                              <select name="status" defaultValue={t.status} className="input !w-auto !py-1 text-xs" aria-label="Durum">{TASK_COLS.map((c) => <option key={c.key} value={c.key}>{TASK_LABEL[c.key]}</option>)}</select>
                              <select name="assigneeId" defaultValue={t.assigneeId && nameOf.has(t.assigneeId) ? t.assigneeId : ""} className="input !w-auto min-w-0 max-w-full !py-1 text-xs" aria-label="Atanan"><option value="">Atanmamış</option>{members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</select>
                              <SubmitButton className="btn-secondary btn-sm">Güncelle</SubmitButton>
                            </ActionForm>
                            <ActionButton action={deleteTeamTask} fields={{ eventId, teamId: team.id, taskId: t.id }} className="btn-ghost btn-sm text-danger" confirm="Görev silinsin mi?"><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 02 Üyeler + takım bilgileri */}
        <section aria-labelledby="sec-uye">
          <div className="sec-head"><span className="sec-no">02</span><h2 id="sec-uye" className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden />Üyeler ve görevleri</h2></div>
          <p className="-mt-1 mb-4 text-[13px] text-muted">{`${members.length} aktif üye`}</p>
          <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
            <div className="stagger grid gap-3">
              {members.map((m, i) => (
                <div key={m.id} className="tile" style={{ ["--i" as string]: i }}>
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3"><Avatar name={m.user.name} src={m.user.avatarUrl} size={36} /><span className="font-display text-[16px] font-semibold tracking-tight">{m.user.name}</span><Badge tone={m.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[m.role]}</Badge></div>
                    <ActionForm action={setMemberTask} className="flex gap-2" showSuccess={false}>
                      <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} /><input type="hidden" name="memberId" value={m.id} />
                      <input name="task" maxLength={80} defaultValue={m.task ?? ""} className="input min-w-0" placeholder="Görev / sorumluluk (ör. oyun mekaniği)" aria-label={`${m.user.name} görevi`} />
                      <SubmitButton className="btn-secondary btn-sm">Kaydet</SubmitButton>
                    </ActionForm>
                  </div>
                </div>
              ))}
            </div>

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
                <ActionForm action={uploadTeamLogo} className="space-y-2 rounded-[14px] border border-dashed border-fg/20 bg-surface-2/40 p-4">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
                  <Field label="Takım logosu" htmlFor="logo" hint="PNG, JPG veya WebP · en fazla 5 MB"><FileInput id="logo" name="logo" accept="image/png,image/jpeg,image/webp" maxMb={5} required /></Field>
                  <SubmitButton className="btn-secondary" pendingText="Yükleniyor…">Logoyu yükle</SubmitButton>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
        </section>

        {/* 03 Yaratıcı girdiler */}
        <section aria-labelledby="sec-girdi">
          <div className="sec-head"><span className="sec-no">03</span><h2 id="sec-girdi" className="inline-flex items-center gap-2"><Palette className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden />Takımın yaratıcı girdileri</h2></div>
          <p className="-mt-1 mb-4 text-[13px] text-muted">Yalnızca bu takımın üyelerinin girdileri gösterilir.</p>
          {inputs.length === 0 ? <p className="text-sm text-muted">Takım üyeleri henüz yaratıcı girdi eklemedi.</p> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {members.map((m) => {
                const mine = inputs.filter((i) => i.userId === m.userId);
                if (!mine.length) return null;
                return (
                  <div key={m.id} className="tile tile-hover">
                    <div className="space-y-3">
                      <p className="flex items-center gap-2 text-sm font-semibold"><Avatar name={m.user.name} src={m.user.avatarUrl} size={24} />{m.user.name}</p>
                      {fields.map((f) => {
                        const items = mine.filter((i) => i.kind === f.kind);
                        if (!items.length) return null;
                        return (
                          <div key={f.kind}>
                            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">{f.label}</p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {items.map((i) => f.kind === "COLOR" ? <Swatch key={i.id} value={i.value} /> : <span key={i.id} className="break-words rounded-lg bg-surface-2 px-2 py-1 text-sm">{i.value}</span>)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 04 Devlog */}
        <section aria-labelledby="sec-devlog">
          <div className="sec-head"><span className="sec-no">04</span><h2 id="sec-devlog" className="inline-flex items-center gap-2"><ScrollText className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden />Devlog</h2></div>
          <p className="-mt-1 mb-4 text-[13px] text-muted">Geliştirme sürecini kaydedin; organizatörler son güncellemeyi izler.</p>
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.4fr]">
            <Card className="lg:sticky lg:top-6">
              <CardBody>
                <ActionForm action={createDevlog} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
                  <Field label="Başlık" htmlFor="dl-title" required><input id="dl-title" name="title" required minLength={3} maxLength={120} className="input" /></Field>
                  <Field label="Metin" htmlFor="dl-body" required><textarea id="dl-body" name="body" rows={4} required minLength={10} maxLength={5000} className="input" /></Field>
                  <SubmitButton pendingText="Yayınlanıyor…">Yayınla</SubmitButton>
                </ActionForm>
              </CardBody>
            </Card>
            {devlogs.length === 0 ? <p className="text-sm text-muted">Henüz devlog yazısı yok.</p> : (
              <ol className="tl min-w-0">
                {devlogs.map((d, i) => (
                  <li key={d.id} data-on={i === 0 ? "" : undefined} className="min-w-0" style={{ ["--i" as string]: Math.min(i, 8) }}>
                    <div className="tile">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h3 className="font-display text-[16px] font-semibold tracking-tight">{d.title}</h3><span className="font-mono text-[11px] text-muted">{authorNames.get(d.authorId) ?? "—"} · {fmtDateTime(d.createdAt)}</span></div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{d.body}</p>
                      {d.authorId === ctx.user.id && <div className="mt-2"><ActionButton action={deleteDevlog} fields={{ eventId, teamId: team.id, devlogId: d.id }} className="btn-ghost btn-sm text-danger" confirm="Devlog yazısı silinsin mi?">Sil</ActionButton></div>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        {/* 05 Destek */}
        <section aria-labelledby="sec-destek">
          <div className="sec-head"><span className="sec-no">05</span><h2 id="sec-destek" className="inline-flex items-center gap-2"><LifeBuoy className="h-4 w-4 text-[rgb(var(--coral-text))]" aria-hidden />Destek talepleri</h2></div>
          <p className="-mt-1 mb-4 text-[13px] text-muted">Teknik veya organizasyonel sorunlar için organizatör ve eğitmenlere ulaşın.</p>
          <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Card className="lg:order-2">
              <CardBody>
                <ActionForm action={createTicket} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={team.id} />
                  <Field label="Başlık" htmlFor="tk-title" required><input id="tk-title" name="title" required minLength={5} maxLength={120} className="input" /></Field>
                  <Field label="Açıklama" htmlFor="tk-body" required><textarea id="tk-body" name="body" rows={3} required minLength={10} maxLength={2000} className="input" /></Field>
                  <SubmitButton pendingText="Gönderiliyor…">Talep oluştur</SubmitButton>
                </ActionForm>
              </CardBody>
            </Card>
            {tickets.length === 0 ? <p className="text-sm text-muted lg:order-1">Takımınızın destek talebi yok.</p> : (
              <ul className="stagger grid min-w-0 gap-3 lg:order-1">
                {tickets.map((t, i) => (
                  <li key={t.id} className="tile min-w-0" style={{ ["--i" as string]: Math.min(i, 8) }}>
                    <div className="flex flex-wrap items-center gap-2"><span className="font-display text-[16px] font-semibold tracking-tight">{t.title}</span><StatusBadge status={t.status} labels={TICKET_LABEL} /><span className="ml-auto font-mono text-[11px] text-muted">{fmtDateTime(t.createdAt)}</span></div>
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-muted">{t.body}</p>
                    {t.response && <p className="mt-3 whitespace-pre-wrap break-words rounded-[12px] border-l-[3px] border-[rgb(var(--coral))] bg-[rgb(var(--coral)/0.08)] p-3 text-sm"><span className="font-semibold">Yanıt: </span>{t.response}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
