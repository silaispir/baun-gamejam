import { Upload } from "lucide-react";
import { Field } from "@/components/ui";
import { ActionForm, SubmitButton, FileInput } from "@/components/ui/client";
import { uploadMedia } from "@/server/media";

export function UploadForm({ eventId, albums, users, teams }: {
  eventId: string;
  albums: { id: string; name: string }[];
  users: { id: string; name: string }[];
  teams: { id: string; name: string }[];
}) {
  return (
    <ActionForm action={uploadMedia} resetOnSuccess className="space-y-4">
      <input type="hidden" name="eventId" value={eventId} />
      <Field label="Fotoğraf / video" htmlFor="m-file" required hint="PNG, JPG, WEBP, GIF veya MP4 — en fazla 25 MB.">
        <FileInput id="m-file" name="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4" maxMb={25} required />
      </Field>
      <Field label="Açıklama" htmlFor="m-cap"><textarea id="m-cap" name="caption" className="input min-h-[80px]" maxLength={500} placeholder="Bu an hakkında birkaç söz…" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Görünürlük" htmlFor="m-vis" hint="Herkese açık gönderiler canlı duvarda da görünür.">
          <select id="m-vis" name="visibility" className="input" defaultValue="EVENT">
            <option value="EVENT">Yalnızca etkinlik üyeleri</option>
            <option value="PUBLIC">Herkese açık</option>
          </select>
        </Field>
        <Field label="Albüm" htmlFor="m-alb">
          <select id="m-alb" name="albumId" className="input" defaultValue="">
            <option value="">Albümsüz</option>
            {albums.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
      </div>
      {(users.length > 0 || teams.length > 0) && (
        <details className="rounded-xl border border-border p-3">
          <summary className="cursor-pointer text-sm font-medium">Kişi / takım etiketle (isteğe bağlı)</summary>
          <div className="mt-3 grid max-h-56 gap-4 overflow-y-auto sm:grid-cols-2">
            {teams.length > 0 && (
              <fieldset><legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Takımlar</legend>
                {teams.map((t) => <label key={t.id} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" name="tags" value={`team:${t.id}`} className="h-4 w-4" />{t.name}</label>)}
              </fieldset>
            )}
            {users.length > 0 && (
              <fieldset><legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Kişiler</legend>
                {users.map((u) => <label key={u.id} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" name="tags" value={`user:${u.id}`} className="h-4 w-4" />{u.name}</label>)}
              </fieldset>
            )}
          </div>
        </details>
      )}
      <SubmitButton pendingText="Yükleniyor…"><Upload className="h-4 w-4" /> Paylaş</SubmitButton>
    </ActionForm>
  );
}
