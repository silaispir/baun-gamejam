import Link from "next/link";
import { Gamepad2, Lock, Clock, Download, CheckCircle2, ExternalLink, UploadCloud, Users } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { activeTeamOf } from "@/lib/authz";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Card, CardBody, CardHeader, PageHeader, EmptyState, Badge, Field } from "@/components/ui";
import { ActionForm, FileInput, SubmitButton, Countdown } from "@/components/ui/client";
import { saveGameInfo, saveMemberTasks, uploadSubmission, setFinalVersion } from "@/server/games";
import { deadlineOf, effectiveFinalVersion, ENGINES, GENRES, isPastDeadline, parseShots } from "@/server/game-utils";
import { fileUrl } from "@/lib/files";

export const metadata = { title: "Oyun teslimi" };

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["PARTICIPANT"]);
  const team = await activeTeamOf(ctx.user.id, eventId);
  if (!team) {
    return (
      <>
        <PageHeader title="Oyun teslimi" />
        <EmptyState icon={<Gamepad2 className="h-5 w-5" />} title="Henüz bir takımınız yok" description="Oyun teslimi için takımın aktif üyesi olmalısınız. Takımlar oluşturulduğunda burada oyununuzu kaydedebilirsiniz." />
      </>
    );
  }

  const privileged = ctx.admin || ctx.roles.includes("ORGANIZER");
  const deadline = deadlineOf(ctx.event);
  const locked = isPastDeadline(ctx.event) && !privileged;
  const [game, members] = await Promise.all([
    db.game.findUnique({ where: { teamId: team.id }, include: { submissions: { orderBy: { version: "desc" } } } }),
    db.teamMember.findMany({ where: { teamId: team.id, leftAt: null }, include: { user: { select: { name: true } } }, orderBy: { joinedAt: "asc" } }),
  ]);
  const uploaders = game ? await db.user.findMany({ where: { id: { in: [...new Set(game.submissions.map((s) => s.createdById))] } }, select: { id: true, name: true } }) : [];
  const uname = new Map(uploaders.map((u) => [u.id, u.name]));
  const final = game ? effectiveFinalVersion(game, game.submissions, ctx.event) : null;
  const shots = parseShots(game?.screenshots);
  const dis = locked;
  // Teslim yolculuğu: kayıt → sürüm → kesin sürüm
  const track = [
    { l: "Oyun kaydı", on: !!game },
    { l: "Sürüm yüklendi", on: !!game && game.submissions.length > 0 },
    { l: "Kesin sürüm", on: !!final },
  ];

  return (
    <>
      <PageHeader eyebrow={team.name} title="Oyun teslimi" description="Oyun bilgilerinizi kaydedin, sürüm yükleyin ve jüriye sunulacak kesin sürümü belirleyin."
        actions={game?.published ? <Link href={`/oyun/${game.slug}`} className="btn-secondary btn-sm">Herkese açık sayfa <ExternalLink className="h-3.5 w-3.5" /></Link> : undefined} />

      {/* Teslim durumu */}
      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Teslim durumu">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div className="min-w-0">
            <div className="flex items-start gap-3">
              <span className={`pop-in grid h-11 w-11 shrink-0 place-items-center rounded-full ${locked ? "bg-danger text-white" : "bg-[rgb(var(--coral))] text-[rgb(var(--mark-ink))]"}`}>{locked ? <Lock className="h-5 w-5" aria-hidden /> : <Clock className="h-5 w-5" aria-hidden />}</span>
              <div className="min-w-0">
                <p className="font-display text-[22px] font-semibold leading-[1.1] tracking-tight sm:text-[26px]">{locked ? "Teslim süresi doldu — değişiklik yapılamaz" : "Son teslim zamanı"}</p>
                <p className="mt-1.5 font-mono text-[12px] ink-muted">{fmtDateTime(deadline)}{privileged && isPastDeadline(ctx.event) ? " • Organizatör olarak düzenleyebilirsiniz" : ""}</p>
              </div>
            </div>
            {!isPastDeadline(ctx.event) && <Countdown to={deadline.toISOString()} className="mt-6" />}
          </div>
          <div className="min-w-0">
            <p className="break-words font-display text-[20px] font-semibold tracking-tight">{game?.title ?? "Oyun henüz kaydedilmedi"}</p>
            <div className="stagger mt-3 flex flex-wrap gap-2">
              {game && <span className="ink-chip" style={{ ["--i" as string]: 0 }}><span className={`h-1.5 w-1.5 rounded-full ${game.published ? "bg-success" : "bg-white/40"}`} aria-hidden />{game.published ? "Yayında" : "Yayınlanmadı"}</span>}
              <span className="ink-chip" style={{ ["--i" as string]: 1 }}>{game?.submissions.length ?? 0} sürüm</span>
              {final && <span className="ink-chip" style={{ ["--i" as string]: 2 }}><CheckCircle2 className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden />Kesin: v{final}</span>}
            </div>
            <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Teslim adımları">
              {track.map((t, i) => (
                <li key={t.l}>
                  <span className="block h-1.5 overflow-hidden rounded-full bg-white/15">{t.on && <i className="bar-fill block h-full rounded-full bg-[rgb(var(--coral))]" style={{ animationDelay: `${300 + i * 140}ms` }} />}</span>
                  <span className={`mt-2 block font-mono text-[10px] uppercase tracking-[0.12em] ${t.on ? "" : "ink-muted"}`}>{t.l}<span className="sr-only">{t.on ? " (tamam)" : " (bekliyor)"}</span></span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="sec-bilgi">
            <div className="sec-head"><span className="sec-no">01</span><h2 id="sec-bilgi">Oyun bilgileri</h2>{game && <Badge tone={game.published ? "green" : "gray"}>{game.published ? "Yayında" : "Yayınlanmadı"}</Badge>}</div>
            <p className="-mt-1 mb-4 break-all text-[13px] text-muted">{game ? `Kalıcı adres: /oyun/${game.slug}` : "Önce oyununuzu kaydedin; ardından sürüm yükleyebilirsiniz."}</p>
            <Card>
              <CardBody>
                <ActionForm action={saveGameInfo} className="space-y-4">
                  <input type="hidden" name="eventId" value={eventId} />
                  <fieldset disabled={dis} className="min-w-0 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Oyun adı" htmlFor="title" required><input id="title" name="title" className="input" required minLength={2} maxLength={80} defaultValue={game?.title ?? ""} /></Field>
                      <Field label="Teknolojiler" htmlFor="technologies" hint="Virgülle ayırın: C#, Blender, FMOD"><input id="technologies" name="technologies" className="input" maxLength={300} defaultValue={game?.technologies ?? ""} /></Field>
                      <Field label="Tür" htmlFor="genre" required><input id="genre" name="genre" list="genres" className="input" required maxLength={40} defaultValue={game?.genre ?? ""} /><datalist id="genres">{GENRES.map((g) => <option key={g} value={g} />)}</datalist></Field>
                      <Field label="Oyun motoru" htmlFor="engine" required><input id="engine" name="engine" list="engines" className="input" required maxLength={40} defaultValue={game?.engine ?? ""} /><datalist id="engines">{ENGINES.map((g) => <option key={g} value={g} />)}</datalist></Field>
                    </div>
                    <Field label="Açıklama" htmlFor="description" required hint="En az 20 karakter."><textarea id="description" name="description" rows={5} className="input" required minLength={20} maxLength={4000} defaultValue={game?.description ?? ""} /></Field>
                    <Field label="Oynanış talimatları" htmlFor="instructions" hint="Kontroller, hedef, ipuçları."><textarea id="instructions" name="instructions" rows={4} className="input" maxLength={3000} defaultValue={game?.instructions ?? ""} /></Field>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label="Tanıtım videosu URL" htmlFor="videoUrl"><input id="videoUrl" name="videoUrl" type="url" className="input" placeholder="https://youtu.be/…" defaultValue={game?.videoUrl ?? ""} /></Field>
                      <Field label="Kaynak kodu / GitHub URL" htmlFor="repoUrl"><input id="repoUrl" name="repoUrl" type="url" className="input" placeholder="https://github.com/…" defaultValue={game?.repoUrl ?? ""} /></Field>
                      <Field label="İndirme bağlantısı" htmlFor="downloadUrl"><input id="downloadUrl" name="downloadUrl" type="url" className="input" placeholder="https://…" defaultValue={game?.downloadUrl ?? ""} /></Field>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Kapak görseli" htmlFor="cover" hint="PNG/JPG/WebP, en çok 5 MB." className="min-w-0 rounded-[14px] border border-dashed border-fg/20 bg-surface-2/40 p-4">
                        {game?.coverUrl && (
                          <div className="mb-2 flex items-center gap-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={game.coverUrl} alt="Mevcut kapak" className="h-16 w-28 rounded-lg object-cover" />
                            <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" name="removeCover" value="1" /> Kaldır</label>
                          </div>
                        )}
                        <FileInput id="cover" name="cover" accept="image/png,image/jpeg,image/webp" maxMb={5} />
                      </Field>
                      <Field label={`Ekran görüntüleri (${shots.length}/6)`} htmlFor="screenshots" hint="En fazla 6 görsel; her biri en çok 5 MB. Toplam yükleme boyutuna dikkat edin." className="min-w-0 rounded-[14px] border border-dashed border-fg/20 bg-surface-2/40 p-4">
                        {shots.length > 0 && (
                          <ul className="mb-2 grid grid-cols-3 gap-2">
                            {shots.map((s) => (
                              <li key={s} className="text-xs text-muted">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={s} alt="Ekran görüntüsü" className="h-14 w-full rounded-lg object-cover" />
                                <label className="mt-1 flex items-center gap-1"><input type="checkbox" name="removeShot" value={s} /> Kaldır</label>
                              </li>
                            ))}
                          </ul>
                        )}
                        <input id="screenshots" name="screenshots" type="file" multiple accept="image/png,image/jpeg,image/webp" className="block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-[rgb(var(--coral)/0.14)] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[rgb(var(--coral-deep))]" />
                      </Field>
                    </div>
                    {!dis && <SubmitButton pendingText="Kaydediliyor…">{game ? "Bilgileri güncelle" : "Oyunu kaydet"}</SubmitButton>}
                  </fieldset>
                </ActionForm>
              </CardBody>
            </Card>
          </section>

          {game && (
            <section aria-labelledby="sec-yukle">
              <div className="sec-head"><span className="sec-no">02</span><h2 id="sec-yukle">Sürüm yükle</h2></div>
              <div className="rounded-[22px] border-2 border-dashed border-[rgb(var(--coral)/0.55)] bg-[rgb(var(--coral)/0.06)] p-5 sm:p-7">
                <div className="mb-5 flex items-start gap-4">
                  <span className="kit-ico h-12 w-12 [&_svg]:h-5 [&_svg]:w-5"><UploadCloud aria-hidden /></span>
                  <p className="min-w-0 text-[14px] leading-relaxed text-muted">ZIP yükleyin. Kökünde (veya tek alt klasörde) index.html varsa oyun tarayıcıda oynanabilir hale gelir.</p>
                </div>
                <ActionForm action={uploadSubmission} resetOnSuccess className="space-y-4">
                  <input type="hidden" name="eventId" value={eventId} />
                  <fieldset disabled={dis} className="min-w-0 space-y-4">
                    <Field label="ZIP dosyası" htmlFor="file" required hint="En çok 100 MB. HTML5 paketlerinde izinli uzantılar: html, js, css, json, png, jpg, gif, webp, svg, wasm, mp3, ogg, wav, ttf, woff, woff2, txt, data, pck, glb, gltf, bin (en çok 500 dosya / 200 MB).">
                      <FileInput id="file" name="file" accept=".zip,application/zip" maxMb={100} required />
                    </Field>
                    <Field label="Sürüm notu" htmlFor="note"><input id="note" name="note" className="input" maxLength={500} placeholder="Bu sürümde neler değişti?" /></Field>
                    {!dis && <SubmitButton pendingText="Yükleniyor ve işleniyor…">Sürümü yükle</SubmitButton>}
                  </fieldset>
                </ActionForm>
              </div>
            </section>
          )}

          {game && (
            <section aria-labelledby="sec-gecmis">
              <div className="sec-head"><span className="sec-no">03</span><h2 id="sec-gecmis">Sürüm geçmişi</h2></div>
              <p className="-mt-1 mb-5 text-[13px] text-muted">{final ? `Jüriye sunulacak kesin sürüm: v${final}${game.finalVersion == null ? " (son tarih geçtiği için en son sürüm otomatik kabul edildi)" : ""}` : "Henüz kesin sürüm belirlenmedi. Son tarihte seçim yapılmamışsa en son sürüm kesin kabul edilir."}</p>
              {game.submissions.length === 0 ? (
                <EmptyState title="Henüz sürüm yüklenmedi" description="İlk ZIP sürümünüzü yukarıdan yükleyin." />
              ) : (
                <ol className="tl">
                  {game.submissions.map((s, i) => (
                    <li key={s.id} data-on={final === s.version ? "" : undefined} className="min-w-0" style={{ ["--i" as string]: Math.min(i, 8) }}>
                      <div className={`tile ${final === s.version ? "border-[rgb(var(--coral)/0.55)]" : ""}`}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <span className="big-num text-[26px]">v{s.version}</span>
                          {final === s.version && <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Kesin</Badge>}
                          {s.html5Dir ? <Badge tone="brand">HTML5</Badge> : <Badge>ZIP</Badge>}
                          <div className="ml-auto flex flex-wrap items-center gap-1.5">
                            {s.fileId && <a href={fileUrl(s.fileId)} className="btn-ghost btn-sm" download aria-label={`v${s.version} indir`}><Download className="h-3.5 w-3.5" /></a>}
                            {!dis && final !== s.version && (
                              <ActionForm action={setFinalVersion} className="inline" showSuccess={false} confirm={`v${s.version} sürümü jüriye sunulacak KESİN sürüm olarak belirlensin mi? Son tarihe kadar değiştirebilirsiniz.`}>
                                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="version" value={s.version} />
                                <SubmitButton className="btn-secondary btn-sm">Kesinleştir</SubmitButton>
                              </ActionForm>
                            )}
                          </div>
                        </div>
                        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_auto_1fr]">
                          <div><dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Zaman</dt><dd>{fmtDateTime(s.createdAt)}</dd></div>
                          <div><dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Yükleyen</dt><dd>{uname.get(s.createdById) ?? "—"}</dd></div>
                          <div className="min-w-0"><dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Not</dt><dd className="break-words text-muted">{s.note ?? "—"}</dd></div>
                        </dl>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-6">
          <Card>
            <CardHeader title="Üyeler ve görevler" description="Oyun sayfasında ad ve görev gösterilir." icon={<Users />} />
            <CardBody>
              <ActionForm action={saveMemberTasks} className="space-y-3">
                <input type="hidden" name="eventId" value={eventId} />
                <fieldset disabled={dis} className="min-w-0 space-y-3">
                  {members.map((m) => (
                    <Field key={m.id} label={m.user.name} htmlFor={`task_${m.id}`}>
                      <input id={`task_${m.id}`} name={`task_${m.id}`} className="input" maxLength={80} placeholder="Örn. Oyun tasarımı, 2D sanat…" defaultValue={m.task ?? ""} />
                    </Field>
                  ))}
                  {!dis && <SubmitButton pendingText="Kaydediliyor…">Görevleri kaydet</SubmitButton>}
                </fieldset>
              </ActionForm>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
