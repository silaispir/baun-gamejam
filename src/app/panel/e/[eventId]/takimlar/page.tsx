import { Shuffle, Users, AlertTriangle, RefreshCw, Check, UserMinus, History, ClipboardList, MapPin } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { parseCfg, teamConfigSchema } from "@/lib/settings";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import { CATEGORY_LABEL } from "@/lib/constants";
import { PageHeader, Card, CardHeader, CardBody, Field, Stat, EmptyState, Badge, Tabs, TableWrap, ProgressBar } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { AppError } from "@/lib/errors";
import { generateTeams, suggestFill, creativeFieldsOf, type SnapshotTeam } from "@/server/teams";
import { loadPool, natural } from "@/server/team-data";
import { saveTeamConfig, saveCreativeConfig, createPreview, applyGeneration, placeMember, memberLeft, saveWorkspace } from "@/server/team-actions";

const TABS = ["olustur", "takimlar", "girdiler", "gecmis"] as const;
type Tab = (typeof TABS)[number];
const KIND_LABEL: Record<string, string> = { CONCEPT: "Kavram", COLOR: "Renk", SENTENCE: "Cümle" };

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "olustur";
  const cfg = parseCfg(teamConfigSchema, ctx.event.teamConfig);
  const tabs = [
    { key: "olustur", label: "Oluştur", href: `?tab=olustur` },
    { key: "takimlar", label: "Takımlar", href: `?tab=takimlar` },
    { key: "girdiler", label: "Yaratıcı girdiler", href: `?tab=girdiler` },
    { key: "gecmis", label: "Geçmiş", href: `?tab=gecmis` },
  ];
  return (
    <>
      <PageHeader eyebrow="Game Jam" title="Takım oluşturma" description="Katılımcı havuzundan dengeli takımlar oluşturun, önizleyin, gerekçeli olarak uygulayın ve gerektiğinde elle düzenleyin." />
      <Tabs items={tabs} active={tab} />
      {tab === "olustur" && <CreateTab eventId={eventId} event={ctx.event} cfg={cfg} />}
      {tab === "takimlar" && <TeamsTab eventId={eventId} cfg={cfg} />}
      {tab === "girdiler" && <InputsTab eventId={eventId} creativeConfig={ctx.event.creativeConfig} />}
      {tab === "gecmis" && <HistoryTab eventId={eventId} />}
    </>
  );
}

type EventLite = { creativeConfig: string; programmerQuota: number; designerQuota: number };
type Cfg = { teamCount: number; programmersPerTeam: number; designersPerTeam: number };

async function namesOf(ids: string[]) {
  const users = await db.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true } });
  return new Map(users.map((u) => [u.id, u.name]));
}

async function CreateTab({ eventId, event, cfg }: { eventId: string; event: EventLite; cfg: Cfg }) {
  const [pool, gen, existing] = await Promise.all([
    loadPool(eventId),
    db.teamGeneration.findFirst({ where: { eventId, applied: false }, orderBy: { createdAt: "desc" } }),
    db.team.findMany({ where: { eventId }, include: { game: { select: { id: true } } } }),
  ]);
  const needP = cfg.teamCount * cfg.programmersPerTeam, needD = cfg.teamCount * cfg.designersPerTeam;
  let problem: string | null = null;
  try { generateTeams(pool.programmers.map((p) => p.id), pool.designers.map((p) => p.id), cfg, 1); } catch (e) { problem = e instanceof AppError ? e.message : "Doğrulama hatası."; }
  const snapshot: SnapshotTeam[] = gen ? JSON.parse(gen.snapshot) : [];
  const names = await namesOf(snapshot.flatMap((t) => t.members.map((m) => m.userId)));
  const hasGame = existing.some((t) => t.game);
  const cf = creativeFieldsOf(event.creativeConfig);
  const count = (k: string) => cf.fields.find((f) => f.kind === k);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Programcı havuzu" value={pool.programmers.length} hint={`Gerekli: ${needP}`} tone={pool.programmers.length < needP ? "danger" : "success"} icon={<Users className="h-4 w-4" />} />
        <Stat label="Tasarımcı havuzu" value={pool.designers.length} hint={`Gerekli: ${needD}`} tone={pool.designers.length < needD ? "danger" : "success"} icon={<Users className="h-4 w-4" />} />
        <Stat label="Kategorisiz katılımcı" value={pool.uncategorized.length} hint="Kabul edilmiş başvurusu olmayanlar havuza girmez" tone={pool.uncategorized.length ? "accent" : "brand"} icon={<AlertTriangle className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Takım yapılandırması" description="Takım sayısı ve takım başına rol kontenjanı." />
          <CardBody>
            <ActionForm action={saveTeamConfig} className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Takım sayısı" htmlFor="teamCount"><input id="teamCount" name="teamCount" type="number" min={1} max={200} required defaultValue={cfg.teamCount} className="input" /></Field>
                <Field label="Takım başı programcı" htmlFor="pp"><input id="pp" name="programmersPerTeam" type="number" min={0} max={20} required defaultValue={cfg.programmersPerTeam} className="input" /></Field>
                <Field label="Takım başı tasarımcı" htmlFor="dp"><input id="dp" name="designersPerTeam" type="number" min={0} max={20} required defaultValue={cfg.designersPerTeam} className="input" /></Field>
              </div>
              <SubmitButton className="btn-secondary" pendingText="Kaydediliyor…">Yapılandırmayı kaydet</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Yaratıcı girdi ayarları" description="Katılımcıların dolduracağı alan türleri, sayıları ve son tarih." />
          <CardBody>
            <ActionForm action={saveCreativeConfig} className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <div className="space-y-3">
                {(["CONCEPT", "COLOR", "SENTENCE"] as const).map((k) => (
                  <div key={k} className="grid grid-cols-2 gap-3">
                    <Field label={`${KIND_LABEL[k]} alanı sayısı`} htmlFor={`count_${k}`}><input id={`count_${k}`} name={`count_${k}`} type="number" min={0} max={10} defaultValue={count(k)?.count ?? 0} className="input" /></Field>
                    <Field label="Etiket" htmlFor={`label_${k}`}><input id={`label_${k}`} name={`label_${k}`} maxLength={40} defaultValue={count(k)?.label ?? KIND_LABEL[k]} className="input" /></Field>
                  </div>
                ))}
              </div>
              <Field label="Son düzenleme tarihi" htmlFor="deadline" hint="Boş bırakılırsa sınırsız."><input id="deadline" name="deadline" type="datetime-local" defaultValue={toLocalInput(cf.deadline)} className="input" /></Field>
              <SubmitButton className="btn-secondary" pendingText="Kaydediliyor…">Girdi ayarlarını kaydet</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader icon={<Shuffle className="h-4 w-4" />} title="Takım önizlemesi" description="Önizleme veritabanına takım yazmaz; yalnızca “Uygula” ile kalıcı olur."
          action={
            <ActionForm action={createPreview}>
              <input type="hidden" name="eventId" value={eventId} />
              <SubmitButton className="btn-primary btn-sm" pendingText="Oluşturuluyor…">{gen ? <><RefreshCw className="h-3.5 w-3.5" /> Yeniden oluştur</> : "Önizleme oluştur"}</SubmitButton>
            </ActionForm>
          } />
        <CardBody>
          {problem && <p role="alert" className="mb-4 flex items-start gap-2 alert alert-warning text-sm text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {problem} Eksik kişi tamamlanmadan takım oluşturulamaz.</p>}
          {!gen ? (
            <EmptyState title="Önizleme yok" description="“Önizleme oluştur” ile rastgele (tohumlu) dengeli bir dağıtım üretin." />
          ) : (
            <div className="space-y-5">
              <p className="text-xs text-muted">Tohum: <span className="font-mono">{gen.seed}</span> · {fmtDateTime(gen.createdAt)} · {snapshot.length} takım</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {snapshot.map((t) => (
                  <div key={t.name} className="rounded-xl border border-border bg-surface-2/40 p-3">
                    <div className="mb-2 flex items-center justify-between"><span className="font-semibold">{t.name}</span><Badge>{t.members.length} kişi</Badge></div>
                    <ul className="space-y-1 text-sm">
                      {t.members.map((m) => (
                        <li key={m.userId} className="flex items-center justify-between gap-2"><span className="truncate">{names.get(m.userId) ?? "—"}</span><Badge tone={m.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[m.role]}</Badge></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              {hasGame ? (
                <p role="alert" className="alert alert-danger text-sm text-danger">Oyun kaydı olan takımlar bulunduğundan takımlar yeniden uygulanamaz.</p>
              ) : (
                <ActionForm action={applyGeneration} className="space-y-3 border-t border-border pt-4"
                  confirm={existing.length ? `Mevcut ${existing.length} takım ve tüm çalışma verileri (görev, devlog, talep) SİLİNECEK. Devam edilsin mi?` : "Takımlar oluşturulacak ve tüm üyelere bildirim gönderilecek. Devam edilsin mi?"}>
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="generationId" value={gen.id} />
                  {existing.length > 0 && (
                    <Field label={`Gerekçe (mevcut ${existing.length} takım silinecek)`} htmlFor="reason" required hint="Denetim kaydına yazılır.">
                      <input id="reason" name="reason" required minLength={5} maxLength={300} className="input" placeholder="Örn. Yeni katılımcılar eklendi, takımlar yeniden dağıtılıyor" />
                    </Field>
                  )}
                  <SubmitButton pendingText="Uygulanıyor…"><Check className="h-4 w-4" /> Uygula ve bildirim gönder</SubmitButton>
                </ActionForm>
              )}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

async function TeamsTab({ eventId, cfg }: { eventId: string; cfg: Cfg }) {
  const [teams, pool] = await Promise.all([
    db.team.findMany({ where: { eventId }, orderBy: { createdAt: "asc" }, include: { members: { include: { user: { select: { id: true, name: true } } }, orderBy: { joinedAt: "asc" } } } }),
    loadPool(eventId),
  ]);
  teams.sort((a, b) => natural(a.name, b.name));
  if (!teams.length) return <EmptyState icon={<Users className="h-5 w-5" />} title="Henüz takım yok" description="“Oluştur” sekmesinden önizleme oluşturup uygulayın." />;
  const active = new Set(teams.flatMap((t) => t.members.filter((m) => !m.leftAt).map((m) => m.userId)));
  const reserve = [
    ...pool.programmers.filter((p) => !active.has(p.id)).map((p) => ({ userId: p.id, name: p.name, role: "PROGRAMMER" })),
    ...pool.designers.filter((p) => !active.has(p.id)).map((p) => ({ userId: p.id, name: p.name, role: "DESIGNER" })),
  ];
  const nameById = new Map(teams.flatMap((t) => t.members.map((m) => [m.userId, m.user.name] as const)));
  for (const r of reserve) nameById.set(r.userId, r.name);
  const suggestions = suggestFill(teams.map((t) => ({ id: t.id, name: t.name, members: t.members.filter((m) => !m.leftAt) })), reserve, cfg);

  const MoveForm = ({ userId, label, exclude }: { userId: string; label: string; exclude?: string }) => (
    <ActionForm action={placeMember} className="space-y-2" confirm="Üye seçilen takıma yerleştirilecek ve bildirim gönderilecek. Onaylıyor musunuz?">
      <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="userId" value={userId} />
      <div className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
        <select name="toTeamId" required className="input" aria-label="Hedef takım" defaultValue="">
          <option value="" disabled>Takım seçin</option>
          {teams.filter((t) => t.id !== exclude).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input name="reason" required minLength={5} maxLength={300} className="input" placeholder="Gerekçe (zorunlu)" aria-label="Gerekçe" />
        <SubmitButton className="btn-secondary btn-sm">{label}</SubmitButton>
      </div>
    </ActionForm>
  );

  return (
    <div className="space-y-6">
      {suggestions.length > 0 && (
        <Card>
          <CardHeader icon={<AlertTriangle className="h-4 w-4" />} title="Yeniden düzenleme önerileri" description="Eksik kalan roller için yedek havuz veya fazla üyesi olan takımlar." />
          <CardBody className="space-y-3">
            {suggestions.map((s) => (
              <div key={`${s.teamId}-${s.role}`} className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm">
                <p className="font-semibold">{s.teamName}: {s.missing} {CATEGORY_LABEL[s.role].toLowerCase()} eksik</p>
                <p className="mt-1 text-muted">
                  {s.fromReserve.length ? <>Takımsız yedek: {s.fromReserve.map((id) => nameById.get(id)).join(", ")}. </> : "Takımsız yedek yok. "}
                  {s.fromTeams.length ? <>Fazlası olan takımlar: {s.fromTeams.map((f) => `${nameById.get(f.userId)} (${f.teamName})`).join(", ")}.</> : null}
                </p>
              </div>
            ))}
          </CardBody>
        </Card>
      )}
      {reserve.length > 0 && (
        <Card>
          <CardHeader title="Takımsız katılımcılar" description="Aktif ve kategorisi belli, ancak takımı olmayanlar." />
          <CardBody className="space-y-4">
            {reserve.map((r) => (
              <div key={r.userId} className="space-y-2 border-b border-border pb-4 last:border-0 last:pb-0">
                <div className="flex items-center gap-2 text-sm font-medium">{r.name} <Badge tone={r.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[r.role]}</Badge></div>
                <MoveForm userId={r.userId} label="Yerleştir" />
              </div>
            ))}
          </CardBody>
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {teams.map((t) => {
          const act = t.members.filter((m) => !m.leftAt), left = t.members.filter((m) => m.leftAt);
          return (
            <Card key={t.id}>
              <CardHeader title={t.name} action={<Badge>{act.length} üye</Badge>} />
              <CardBody className="space-y-3">
                <ActionForm action={saveWorkspace} className="flex items-center gap-2">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={t.id} />
                  <MapPin className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <input name="workspace" maxLength={80} defaultValue={t.workspace ?? ""} className="input h-9 text-sm" placeholder="Çalışma alanı (ör. B Blok · Lab 3 · Masa 4)" aria-label={`${t.name} çalışma alanı`} />
                  <SubmitButton className="btn-secondary btn-sm shrink-0">Kaydet</SubmitButton>
                </ActionForm>
                {act.map((m) => (
                  <details key={m.id} className="group rounded-xl border border-border bg-surface-2/40 px-3 py-2">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium">{m.user.name}</span>
                      <Badge tone={m.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[m.role]}</Badge>
                      {m.task && <span className="text-xs text-muted">{m.task}</span>}
                      <span className="ml-auto text-xs text-brand group-open:hidden">Düzenle</span>
                    </summary>
                    <div className="mt-3 space-y-4 border-t border-border pt-3">
                      <div><p className="mb-1.5 text-xs font-semibold text-muted">Başka takıma taşı</p><MoveForm userId={m.userId} label="Taşı" exclude={t.id} /></div>
                      <ActionForm action={memberLeft} className="space-y-2" confirm={`${m.user.name} etkinlikten ayrıldı olarak işaretlenecek ve takım erişimi kapanacak. Onaylıyor musunuz?`}>
                        <p className="text-xs font-semibold text-muted">Katılımcı ayrıldı</p>
                        <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="memberId" value={m.id} />
                        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                          <input name="reason" required minLength={5} maxLength={300} className="input" placeholder="Gerekçe (zorunlu)" aria-label="Gerekçe" />
                          <SubmitButton className="btn-danger btn-sm"><UserMinus className="h-3.5 w-3.5" /> Ayrıldı</SubmitButton>
                        </div>
                      </ActionForm>
                    </div>
                  </details>
                ))}
                {act.length === 0 && <p className="text-sm text-muted">Aktif üye yok.</p>}
                {left.length > 0 && <p className="text-xs text-muted">Ayrılanlar: {left.map((m) => `${m.user.name} (${fmtDateTime(m.leftAt)})`).join(", ")}</p>}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

async function InputsTab({ eventId, creativeConfig }: { eventId: string; creativeConfig: string }) {
  const { fields } = creativeFieldsOf(creativeConfig);
  const total = fields.reduce((s, f) => s + f.count, 0);
  const [roles, inputs] = await Promise.all([
    db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, include: { user: { select: { id: true, name: true } } } }),
    // Değerler seçilmez: organizatör yalnızca doluluk takibi yapar.
    db.creativeInput.findMany({ where: { eventId }, select: { userId: true, kind: true, index: true } }),
  ]);
  if (!total) return <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="Girdi alanı tanımlı değil" description="“Oluştur” sekmesindeki yaratıcı girdi ayarlarından alan sayısı belirleyin." />;
  const limit = new Map(fields.map((f) => [f.kind, f.count]));
  const filled = new Map<string, number>();
  for (const i of inputs) if (i.index < (limit.get(i.kind as "CONCEPT") ?? 0)) filled.set(i.userId, (filled.get(i.userId) ?? 0) + 1);
  const rows = roles.map((r) => ({ id: r.user.id, name: r.user.name, filled: filled.get(r.user.id) ?? 0 })).sort((a, b) => a.filled - b.filled || natural(a.name, b.name));
  const complete = rows.filter((r) => r.filled >= total).length;
  if (!rows.length) return <EmptyState title="Katılımcı yok" />;
  return (
    <Card>
      <CardHeader title="Yaratıcı girdi takibi" description={`${complete} / ${rows.length} katılımcı tüm ${total} alanı doldurdu.`} />
      <TableWrap>
        <table className="table">
          <thead><tr><th>Katılımcı</th><th>Doldurulan</th><th>Eksik</th><th className="w-48">İlerleme</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.name}</td>
                <td>{r.filled} / {total}</td>
                <td>{r.filled >= total ? <Badge tone="green">Tamam</Badge> : <Badge tone={r.filled === 0 ? "red" : "yellow"}>{total - r.filled} alan eksik</Badge>}</td>
                <td><ProgressBar value={(r.filled / total) * 100} tone={r.filled >= total ? "success" : "brand"} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </Card>
  );
}

async function HistoryTab({ eventId }: { eventId: string }) {
  const gens = await db.teamGeneration.findMany({ where: { eventId }, orderBy: { createdAt: "desc" }, take: 100 });
  if (!gens.length) return <EmptyState icon={<History className="h-5 w-5" />} title="Geçmiş boş" description="Önizleme ve uygulama kayıtları burada listelenir." />;
  const names = await namesOf(gens.map((g) => g.createdById));
  return (
    <Card>
      <TableWrap>
        <table className="table">
          <thead><tr><th>Tarih</th><th>Oluşturan</th><th>Tür</th><th>Takım</th><th>Tohum</th><th>Durum</th><th>Gerekçe</th></tr></thead>
          <tbody>
            {gens.map((g) => {
              let n = 0; try { n = (JSON.parse(g.snapshot) as unknown[]).length; } catch { /* bozuk kayıt */ }
              const manual = g.reason?.startsWith("MANUAL");
              return (
                <tr key={g.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(g.createdAt)}</td>
                  <td>{names.get(g.createdById) ?? "—"}</td>
                  <td>{manual ? <Badge tone="orange">Elle değişiklik</Badge> : <Badge tone="brand">Otomatik</Badge>}</td>
                  <td>{n}</td>
                  <td className="font-mono text-xs">{manual ? "—" : g.seed}</td>
                  <td>{g.applied ? <Badge tone="green">Uygulandı</Badge> : <Badge>Önizleme</Badge>}</td>
                  <td className="max-w-xs truncate text-muted" title={g.reason ?? ""}>{g.reason ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableWrap>
    </Card>
  );
}
