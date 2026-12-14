import { Shuffle, Users, AlertTriangle, RefreshCw, Check, UserMinus, History, ClipboardList, MapPin, Settings2, Palette } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { parseCfg, teamConfigSchema } from "@/lib/settings";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import { CATEGORY_LABEL } from "@/lib/constants";
import { PageHeader, Card, Field, EmptyState, Badge, Tabs, TableWrap, ProgressBar, Avatar } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { AppError } from "@/lib/errors";
import { generateTeams, suggestFill, creativeFieldsOf, type SnapshotTeam } from "@/server/teams";
import { loadPool, natural } from "@/server/team-data";
import { saveTeamConfig, saveCreativeConfig, createPreview, applyGeneration, placeMember, memberLeft, saveWorkspace } from "@/server/team-actions";

const TABS = ["olustur", "takimlar", "girdiler", "gecmis"] as const;
type Tab = (typeof TABS)[number];
const KIND_LABEL: Record<string, string> = { CONCEPT: "Kavram", COLOR: "Renk", SENTENCE: "Cümle" };
const INK_LABEL = "ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]";

/** Rol dengesi: mürekkep = programcı, mercan = tasarımcı. */
function RoleBar({ p, d }: { p: number; d: number }) {
  const t = p + d;
  return (
    <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${p} programcı, ${d} tasarımcı`}>
      {t > 0 && <span className="bar-fill h-full rounded-full bg-fg" style={{ width: `${(p / t) * 100}%` }} />}
      {t > 0 && d > 0 && <span className="bar-fill h-full flex-1 rounded-full bg-[rgb(var(--coral))]" style={{ animationDelay: "320ms" }} />}
    </div>
  );
}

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
  const pools = [
    { label: "Programcı havuzu", have: pool.programmers.length, need: needP },
    { label: "Tasarımcı havuzu", have: pool.designers.length, need: needD },
  ];

  return (
    <div className="space-y-10">
      {/* Havuz ↔ ihtiyaç */}
      <section className="ink-panel p-6 sm:p-8" aria-label="Havuz özeti">
        <div className="grid gap-8 lg:grid-cols-[1fr_1fr_0.9fr]">
          {pools.map((p, i) => {
            const short = p.have < p.need;
            const pct = p.need ? Math.min(100, (p.have / p.need) * 100) : 100;
            return (
              <div key={p.label} className={i ? "lg:border-l lg:border-white/15 lg:pl-8" : ""}>
                <p className={`${INK_LABEL} flex items-center gap-2`}><Users className="h-3.5 w-3.5" aria-hidden />{p.label}</p>
                <p className={`big-num mt-3 text-[60px] ${short ? "text-[rgb(var(--coral))]" : ""}`}><CountUp value={p.have} duration={1100} /></p>
                <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/15" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${pct}%`, animationDelay: `${300 + i * 150}ms` }} /></div>
                <p className="ink-muted mt-2 flex flex-wrap items-center gap-2 text-xs">{`Gerekli: ${p.need}`}{short && <span className="ink-chip !py-0.5 text-[11px]"><AlertTriangle className="h-3 w-3 text-[rgb(var(--coral))]" aria-hidden />{p.need - p.have} eksik</span>}</p>
              </div>
            );
          })}
          <div className="lg:border-l lg:border-white/15 lg:pl-8">
            <p className={`${INK_LABEL} flex items-center gap-2`}><AlertTriangle className="h-3.5 w-3.5" aria-hidden />Kategorisiz katılımcı</p>
            <p className="big-num mt-3 text-[60px]"><CountUp value={pool.uncategorized.length} duration={1100} /></p>
            <p className="ink-muted mt-4 text-xs leading-relaxed">Kabul edilmiş başvurusu olmayanlar havuza girmez</p>
            <p className="ink-chip mt-4">{cfg.teamCount} takım × ({cfg.programmersPerTeam} programcı + {cfg.designersPerTeam} tasarımcı)</p>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <section aria-labelledby="yapi-baslik">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="yapi-baslik">Takım yapılandırması</h2></div>
          <div className="card p-5 sm:p-6">
            <p className="mb-5 flex items-start gap-3 text-sm text-muted"><span className="kit-ico h-9 w-9"><Settings2 className="h-4 w-4" aria-hidden /></span><span className="pt-2">Takım sayısı ve takım başına rol kontenjanı.</span></p>
            <ActionForm action={saveTeamConfig} className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Takım sayısı" htmlFor="teamCount"><input id="teamCount" name="teamCount" type="number" min={1} max={200} required defaultValue={cfg.teamCount} className="input" /></Field>
                <Field label="Takım başı programcı" htmlFor="pp"><input id="pp" name="programmersPerTeam" type="number" min={0} max={20} required defaultValue={cfg.programmersPerTeam} className="input" /></Field>
                <Field label="Takım başı tasarımcı" htmlFor="dp"><input id="dp" name="designersPerTeam" type="number" min={0} max={20} required defaultValue={cfg.designersPerTeam} className="input" /></Field>
              </div>
              <SubmitButton className="btn-secondary" pendingText="Kaydediliyor…">Yapılandırmayı kaydet</SubmitButton>
            </ActionForm>
          </div>
        </section>
        <section aria-labelledby="girdi-baslik">
          <div className="sec-head"><span className="sec-no">02</span><h2 id="girdi-baslik">Yaratıcı girdi ayarları</h2></div>
          <div className="card p-5 sm:p-6">
            <p className="mb-5 flex items-start gap-3 text-sm text-muted"><span className="kit-ico h-9 w-9"><Palette className="h-4 w-4" aria-hidden /></span><span className="pt-2">Katılımcıların dolduracağı alan türleri, sayıları ve son tarih.</span></p>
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
          </div>
        </section>
      </div>

      <section aria-labelledby="onizleme-baslik">
        <div className="sec-head"><span className="sec-no">03</span><h2 id="onizleme-baslik">Takım önizlemesi</h2></div>
        <div className="-mt-1 mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2.5 text-sm text-muted"><Shuffle className="h-4 w-4 shrink-0 text-[rgb(var(--coral-text))]" aria-hidden />Önizleme veritabanına takım yazmaz; yalnızca “Uygula” ile kalıcı olur.</p>
          <ActionForm action={createPreview}>
            <input type="hidden" name="eventId" value={eventId} />
            <SubmitButton className="btn-primary btn-sm" pendingText="Oluşturuluyor…">{gen ? <><RefreshCw className="h-3.5 w-3.5" /> Yeniden oluştur</> : "Önizleme oluştur"}</SubmitButton>
          </ActionForm>
        </div>
        {problem && <p role="alert" className="mb-4 flex items-start gap-2 alert alert-warning text-sm text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {problem} Eksik kişi tamamlanmadan takım oluşturulamaz.</p>}
        {!gen ? (
          <EmptyState title="Önizleme yok" description="“Önizleme oluştur” ile rastgele (tohumlu) dengeli bir dağıtım üretin." />
        ) : (
          <div className="space-y-5">
            <p className="font-mono text-[11px] text-muted">Tohum: <span className="font-mono text-fg">{gen.seed}</span> · {fmtDateTime(gen.createdAt)} · {snapshot.length} takım</p>
            <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {snapshot.map((t, i) => {
                const p = t.members.filter((m) => m.role === "PROGRAMMER").length;
                return (
                  <div key={t.name} className="tile tile-hover" style={{ ["--i" as string]: Math.min(i, 10) }}>
                    <div className="mb-3 flex items-center justify-between gap-2"><span className="font-display text-[17px] font-semibold tracking-tight">{t.name}</span><Badge>{t.members.length} kişi</Badge></div>
                    <RoleBar p={p} d={t.members.length - p} />
                    <ul className="mt-3.5 space-y-2 text-sm">
                      {t.members.map((m) => (
                        <li key={m.userId} className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><Avatar name={names.get(m.userId) ?? "—"} size={24} /><span className="truncate">{names.get(m.userId) ?? "—"}</span></span><Badge tone={m.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[m.role]}</Badge></li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            {hasGame ? (
              <p role="alert" className="alert alert-danger text-sm text-danger">Oyun kaydı olan takımlar bulunduğundan takımlar yeniden uygulanamaz.</p>
            ) : (
              <ActionForm action={applyGeneration} className="next-card space-y-3 p-5 sm:p-6 [&_.label]:text-[rgb(var(--mark-ink))] [&_p]:!text-[rgb(var(--mark-ink))]"
                confirm={existing.length ? `Mevcut ${existing.length} takım ve tüm çalışma verileri (görev, devlog, talep) SİLİNECEK. Devam edilsin mi?` : "Takımlar oluşturulacak ve tüm üyelere bildirim gönderilecek. Devam edilsin mi?"}>
                <input type="hidden" name="eventId" value={eventId} />
                <input type="hidden" name="generationId" value={gen.id} />
                {existing.length > 0 && (
                  <Field label={`Gerekçe (mevcut ${existing.length} takım silinecek)`} htmlFor="reason" required hint="Denetim kaydına yazılır.">
                    <input id="reason" name="reason" required minLength={5} maxLength={300} className="input" placeholder="Örn. Yeni katılımcılar eklendi, takımlar yeniden dağıtılıyor" />
                  </Field>
                )}
                <SubmitButton className="btn rounded-full bg-[rgb(var(--mark-ink))] px-5 py-2.5 text-[#fffdf9] hover:bg-[rgb(var(--mark-ink)/0.88)]" pendingText="Uygulanıyor…"><Check className="h-4 w-4" /> Uygula ve bildirim gönder</SubmitButton>
              </ActionForm>
            )}
          </div>
        )}
      </section>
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
    <div className="space-y-10">
      <section className="ink-panel p-6 sm:p-8" aria-label="Takım özeti">
        <dl className="stagger flex flex-wrap gap-x-10 gap-y-6">
          {[{ l: "Takım", v: teams.length }, { l: "Aktif üye", v: active.size }, { l: "Takımsız katılımcı", v: reserve.length }, { l: "Eksik rol uyarısı", v: suggestions.length }].map((s, i) => (
            <div key={s.l} className={i ? "ink-stat" : ""} style={{ ["--i" as string]: i }}>
              <dd className={`big-num ${i ? "text-[40px]" : "text-[64px]"} ${i > 1 && s.v > 0 ? "text-[rgb(var(--coral))]" : ""}`}><CountUp value={s.v} duration={1100} /></dd>
              <dt className={`${INK_LABEL} mt-2`}>{s.l}</dt>
            </div>
          ))}
        </dl>
      </section>

      {suggestions.length > 0 && (
        <section aria-labelledby="oneri-baslik">
          <div className="sec-head"><span className="sec-no">!</span><h2 id="oneri-baslik">Yeniden düzenleme önerileri</h2></div>
          <p className="-mt-1 mb-4 text-sm text-muted">Eksik kalan roller için yedek havuz veya fazla üyesi olan takımlar.</p>
          <div className="stagger grid gap-3 md:grid-cols-2">
            {suggestions.map((s, i) => (
              <div key={`${s.teamId}-${s.role}`} className="flex gap-3 rounded-2xl border border-warning/30 bg-warning/5 p-4 text-sm" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                <div>
                  <p className="font-semibold">{s.teamName}: {s.missing} {CATEGORY_LABEL[s.role].toLowerCase()} eksik</p>
                  <p className="mt-1 text-muted">
                    {s.fromReserve.length ? <>Takımsız yedek: {s.fromReserve.map((id) => nameById.get(id)).join(", ")}. </> : "Takımsız yedek yok. "}
                    {s.fromTeams.length ? <>Fazlası olan takımlar: {s.fromTeams.map((f) => `${nameById.get(f.userId)} (${f.teamName})`).join(", ")}.</> : null}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {reserve.length > 0 && (
        <section aria-labelledby="takimsiz-baslik">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="takimsiz-baslik">Takımsız katılımcılar</h2></div>
          <p className="-mt-1 mb-4 text-sm text-muted">Aktif ve kategorisi belli, ancak takımı olmayanlar.</p>
          <div className="stagger grid gap-3">
            {reserve.map((r, i) => (
              <div key={r.userId} className="tile grid gap-3 lg:grid-cols-[240px_1fr] lg:items-center" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <div className="flex items-center gap-2.5 text-sm font-medium"><Avatar name={r.name} size={30} /><span className="min-w-0 truncate">{r.name}</span> <Badge tone={r.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[r.role]}</Badge></div>
                <MoveForm userId={r.userId} label="Yerleştir" />
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="takimlar-baslik">
        <div className="sec-head"><span className="sec-no">{reserve.length > 0 ? "02" : "01"}</span><h2 id="takimlar-baslik">Takımlar</h2></div>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {teams.map((t) => {
            const act = t.members.filter((m) => !m.leftAt), left = t.members.filter((m) => m.leftAt);
            const p = act.filter((m) => m.role === "PROGRAMMER").length;
            return (
              <Card key={t.id} className="overflow-hidden">
                <div className="border-b border-border p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-[20px] font-semibold tracking-tight">{t.name}</h3>
                    <div className="flex items-center gap-3">
                      <span className="flex -space-x-2" aria-hidden>{act.slice(0, 6).map((m) => <span key={m.id} className="rounded-full ring-2 ring-[rgb(var(--surface))]"><Avatar name={m.user.name} size={28} /></span>)}</span>
                      <Badge>{act.length} üye</Badge>
                    </div>
                  </div>
                  <div className="mt-4"><RoleBar p={p} d={act.length - p} /></div>
                  <p className="mt-2 flex gap-4 font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-fg" aria-hidden />{p} programcı</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[rgb(var(--coral))]" aria-hidden />{act.length - p} tasarımcı</span></p>
                </div>
                <div className="space-y-3 p-5">
                  <ActionForm action={saveWorkspace} className="flex items-center gap-2">
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="teamId" value={t.id} />
                    <MapPin className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                    <input name="workspace" maxLength={80} defaultValue={t.workspace ?? ""} className="input h-9 min-w-0 text-sm" placeholder="Çalışma alanı (ör. B Blok · Lab 3 · Masa 4)" aria-label={`${t.name} çalışma alanı`} />
                    <SubmitButton className="btn-secondary btn-sm shrink-0">Kaydet</SubmitButton>
                  </ActionForm>
                  {act.map((m) => (
                    <details key={m.id} className="group rounded-2xl border border-fg/10 bg-surface-2/40 px-3 py-2.5 transition-colors open:border-[rgb(var(--coral)/0.5)] open:bg-surface">
                      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm">
                        <Avatar name={m.user.name} size={26} />
                        <span className="font-medium">{m.user.name}</span>
                        <Badge tone={m.role === "PROGRAMMER" ? "brand" : "orange"}>{CATEGORY_LABEL[m.role]}</Badge>
                        {m.task && <span className="text-xs text-muted">{m.task}</span>}
                        <span className="ml-auto text-xs font-medium text-[rgb(var(--coral-text))] group-open:hidden">Düzenle</span>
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
                </div>
              </Card>
            );
          })}
        </div>
      </section>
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
  const pct = (complete / rows.length) * 100;
  return (
    <div className="space-y-6">
      <section className="ink-panel p-6 sm:p-8" aria-labelledby="girdi-takip-baslik">
        <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-end sm:gap-10">
          <div>
            <h2 id="girdi-takip-baslik" className={INK_LABEL}>Yaratıcı girdi takibi</h2>
            <p className="big-num mt-3 text-[64px]"><CountUp value={complete} duration={1100} /> <span className="ink-muted text-[28px]">/ {rows.length}</span></p>
          </div>
          <div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/15" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${pct}%` }} /></div>
            <p className="ink-muted mt-3 text-sm">{`${complete} / ${rows.length} katılımcı tüm ${total} alanı doldurdu.`}</p>
          </div>
        </div>
      </section>
      <Card>
        <TableWrap>
          <table className="table">
            <thead><tr><th>Katılımcı</th><th>Doldurulan</th><th>Eksik</th><th className="w-48">İlerleme</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="font-medium"><span className="flex items-center gap-3"><Avatar name={r.name} size={28} /><span className="whitespace-nowrap">{r.name}</span></span></td>
                  <td className="font-mono tabular-nums">{r.filled} / {total}</td>
                  <td>{r.filled >= total ? <Badge dot tone="green">Tamam</Badge> : <Badge dot tone={r.filled === 0 ? "red" : "yellow"}>{total - r.filled} alan eksik</Badge>}</td>
                  <td><ProgressBar value={(r.filled / total) * 100} tone={r.filled >= total ? "success" : "brand"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Card>
    </div>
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
              const who = names.get(g.createdById);
              return (
                <tr key={g.id}>
                  <td className="whitespace-nowrap font-mono text-xs">{fmtDateTime(g.createdAt)}</td>
                  <td>{who ? <span className="flex items-center gap-2.5"><Avatar name={who} size={26} /><span className="whitespace-nowrap">{who}</span></span> : "—"}</td>
                  <td>{manual ? <Badge tone="orange">Elle değişiklik</Badge> : <Badge tone="brand">Otomatik</Badge>}</td>
                  <td className="font-mono tabular-nums">{n}</td>
                  <td className="font-mono text-xs">{manual ? "—" : g.seed}</td>
                  <td>{g.applied ? <Badge dot tone="green">Uygulandı</Badge> : <Badge>Önizleme</Badge>}</td>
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
