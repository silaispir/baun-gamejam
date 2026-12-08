import { Field } from "@/components/ui";
import { toIstanbulInput } from "@/server/training";

type Opt = { id: string; name: string };
type Sess = { id: string; title: string; description: string; location: string; startsAt: Date; plannedMinutes: number; staff: { userId: string; role: string }[] };

/** Oturum oluşturma/düzenleme formu alanları (ActionForm içinde kullanılır). */
export function SessionFormFields({ eventId, instructors, assistants, session, idp }: { eventId: string; instructors: Opt[]; assistants: Opt[]; session?: Sess; idp: string }) {
  const sel = (role: string) => new Set(session?.staff.filter((s) => s.role === role).map((s) => s.userId));
  const ins = sel("INSTRUCTOR"), ass = sel("ASSISTANT");
  return (
    <div className="space-y-4">
      <input type="hidden" name="eventId" value={eventId} />
      {session && <input type="hidden" name="id" value={session.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Başlık" htmlFor={`${idp}-title`} required className="sm:col-span-2"><input id={`${idp}-title`} name="title" required minLength={3} maxLength={140} defaultValue={session?.title} className="input" /></Field>
        <Field label="Konum" htmlFor={`${idp}-loc`} required><input id={`${idp}-loc`} name="location" required maxLength={140} defaultValue={session?.location} className="input" placeholder="Örn. Bilgisayar Lab 2" /></Field>
        <Field label="Başlangıç" htmlFor={`${idp}-start`} required hint="Türkiye saati"><input id={`${idp}-start`} name="startsAt" type="datetime-local" required defaultValue={session ? toIstanbulInput(session.startsAt) : ""} className="input" /></Field>
        <Field label="Planlanan süre (dk)" htmlFor={`${idp}-min`} required><input id={`${idp}-min`} name="plannedMinutes" type="number" min={5} max={720} step={5} required defaultValue={session?.plannedMinutes ?? 90} className="input" /></Field>
        <Field label="Açıklama" htmlFor={`${idp}-desc`} className="sm:col-span-2"><textarea id={`${idp}-desc`} name="description" rows={3} maxLength={3000} defaultValue={session?.description} className="input" /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset><legend className="label">Eğitmenler</legend><Checks name="instructorIds" opts={instructors} checked={ins} empty="Etkinlikte eğitmen rolü olan kullanıcı yok." /></fieldset>
        <fieldset><legend className="label">Yardımcı eğitmenler</legend><Checks name="assistantIds" opts={assistants} checked={ass} empty="Etkinlikte yardımcı eğitmen rolü olan kullanıcı yok." /></fieldset>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emailNotify" className="h-4 w-4 accent-[rgb(var(--brand))]" /> Değişiklik/atamalar için ayrıca e-posta gönder</label>
    </div>
  );
}

function Checks({ name, opts, checked, empty }: { name: string; opts: Opt[]; checked: Set<string>; empty: string }) {
  if (!opts.length) return <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted">{empty}</p>;
  return (
    <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-border bg-surface-2/40 p-2">
      {opts.map((o) => (
        <label key={o.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2">
          <input type="checkbox" name={name} value={o.id} defaultChecked={checked.has(o.id)} className="h-4 w-4 accent-[rgb(var(--brand))]" /> {o.name}
        </label>
      ))}
    </div>
  );
}
