import Link from "next/link";
import { Gamepad2, Lock, Clock, Download, CheckCircle2, ExternalLink } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { activeTeamOf } from "@/lib/authz";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Card, CardBody, CardHeader, PageHeader, EmptyState, Badge, Field, TableWrap } from "@/components/ui";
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

  return (
    <>
      <PageHeader eyebrow={team.name} title="Oyun teslimi" description="Oyun bilgilerinizi kaydedin, sürüm yükleyin ve jüriye sunulacak kesin sürümü belirleyin."
        actions={game?.published ? <Link href={`/oyun/${game.slug}`} className="btn-secondary btn-sm">Herkese açık sayfa <ExternalLink className="h-3.5 w-3.5" /></Link> : undefined} />

      <div className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4 ${locked ? "border-danger/30 bg-danger/10" : "border-border bg-surface"}`}>
        <div className="flex items-center gap-3">
          {locked ? <Lock className="h-5 w-5 text-danger" /> : <Clock className="h-5 w-5 text-brand" />}
          <div>
            <p className="text-sm font-semibold">{locked ? "Teslim süresi doldu — değişiklik yapılamaz" : "Son teslim zamanı"}</p>
            <p className="text-xs text-muted">{fmtDateTime(deadline)}{privileged && isPastDeadline(ctx.event) ? " • Organizatör olarak düzenleyebilirsiniz" : ""}</p>
          </div>
        </div>
        {!isPastDeadline(ctx.event) && <Countdown to={deadline.toISOString()} className="text-fg" />}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Oyun bilgileri" description={game ? `Kalıcı adres: /oyun/${game.slug}` : "Önce oyununuzu kaydedin; ardından sürüm yükleyebilirsiniz."} icon={<Gamepad2 className="h-4 w-4" />}
              action={game && <Badge tone={game.published ? "green" : "gray"}>{game.published ? "Yayında" : "Yayınlanmadı"}</Badge>} />
            <CardBody>
              <ActionForm action={saveGameInfo} className="space-y-4">
                <input type="hidden" name="eventId" value={eventId} />
                <fieldset disabled={dis} className="space-y-4">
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
                    <Field label="Kapak görseli" htmlFor="cover" hint="PNG/JPG/WebP, en çok 5 MB.">
                      {game?.coverUrl && (
                        <div className="mb-2 flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={game.coverUrl} alt="Mevcut kapak" className="h-16 w-28 rounded-lg object-cover" />
                          <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" name="removeCover" value="1" /> Kaldır</label>
                        </div>
                      )}
                      <FileInput id="cover" name="cover" accept="image/png,image/jpeg,image/webp" maxMb={5} />
                    </Field>
                    <Field label={`Ekran görüntüleri (${shots.length}/6)`} htmlFor="screenshots" hint="En fazla 6 görsel; her biri en çok 5 MB. Toplam yükleme boyutuna dikkat edin.">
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
                      <input id="screenshots" name="screenshots" type="file" multiple accept="image/png,image/jpeg,image/webp" className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-brand/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand" />
                    </Field>
                  </div>
                  {!dis && <SubmitButton pendingText="Kaydediliyor…">{game ? "Bilgileri güncelle" : "Oyunu kaydet"}</SubmitButton>}
                </fieldset>
              </ActionForm>
            </CardBody>
          </Card>

          {game && (
            <Card>
              <CardHeader title="Sürüm yükle" description="ZIP yükleyin. Kökünde (veya tek alt klasörde) index.html varsa oyun tarayıcıda oynanabilir hale gelir." />
              <CardBody>
                <ActionForm action={uploadSubmission} resetOnSuccess className="space-y-4">
                  <input type="hidden" name="eventId" value={eventId} />
                  <fieldset disabled={dis} className="space-y-4">
                    <Field label="ZIP dosyası" htmlFor="file" required hint="En çok 100 MB. HTML5 paketlerinde izinli uzantılar: html, js, css, json, png, jpg, gif, webp, svg, wasm, mp3, ogg, wav, ttf, woff, woff2, txt, data, pck, glb, gltf, bin (en çok 500 dosya / 200 MB).">
                      <FileInput id="file" name="file" accept=".zip,application/zip" maxMb={100} required />
                    </Field>
                    <Field label="Sürüm notu" htmlFor="note"><input id="note" name="note" className="input" maxLength={500} placeholder="Bu sürümde neler değişti?" /></Field>
                    {!dis && <SubmitButton pendingText="Yükleniyor ve işleniyor…">Sürümü yükle</SubmitButton>}
                  </fieldset>
                </ActionForm>
              </CardBody>
            </Card>
          )}

          {game && (
            <Card>
              <CardHeader title="Sürüm geçmişi" description={final ? `Jüriye sunulacak kesin sürüm: v${final}${game.finalVersion == null ? " (son tarih geçtiği için en son sürüm otomatik kabul edildi)" : ""}` : "Henüz kesin sürüm belirlenmedi. Son tarihte seçim yapılmamışsa en son sürüm kesin kabul edilir."} />
              {game.submissions.length === 0 ? (
                <CardBody><EmptyState title="Henüz sürüm yüklenmedi" description="İlk ZIP sürümünüzü yukarıdan yükleyin." /></CardBody>
              ) : (
                <TableWrap>
                  <table className="table">
                    <thead><tr><th>Sürüm</th><th>Zaman</th><th>Yükleyen</th><th>Tür</th><th>Not</th><th /></tr></thead>
                    <tbody>
                      {game.submissions.map((s) => (
                        <tr key={s.id}>
                          <td className="font-semibold">v{s.version} {final === s.version && <Badge tone="green" className="ml-1"><CheckCircle2 className="h-3 w-3" /> Kesin</Badge>}</td>
                          <td className="whitespace-nowrap">{fmtDateTime(s.createdAt)}</td>
                          <td>{uname.get(s.createdById) ?? "—"}</td>
                          <td>{s.html5Dir ? <Badge tone="brand">HTML5</Badge> : <Badge>ZIP</Badge>}</td>
                          <td className="max-w-[220px] truncate text-muted" title={s.note ?? ""}>{s.note ?? "—"}</td>
                          <td className="whitespace-nowrap text-right">
                            {s.fileId && <a href={fileUrl(s.fileId)} className="btn-ghost btn-sm" download><Download className="h-3.5 w-3.5" /></a>}
                            {!dis && final !== s.version && (
                              <ActionForm action={setFinalVersion} className="inline" showSuccess={false} confirm={`v${s.version} sürümü jüriye sunulacak KESİN sürüm olarak belirlensin mi? Son tarihe kadar değiştirebilirsiniz.`}>
                                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="version" value={s.version} />
                                <SubmitButton className="btn-secondary btn-sm">Kesinleştir</SubmitButton>
                              </ActionForm>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              )}
            </Card>
          )}
        </div>

        <aside>
          <Card>
            <CardHeader title="Üyeler ve görevler" description="Oyun sayfasında ad ve görev gösterilir." />
            <CardBody>
              <ActionForm action={saveMemberTasks} className="space-y-3">
                <input type="hidden" name="eventId" value={eventId} />
                <fieldset disabled={dis} className="space-y-3">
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
