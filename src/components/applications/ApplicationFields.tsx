import { Info } from "lucide-react";
import { Field } from "@/components/ui";
import { FileInput } from "@/components/ui/client";
import { FacultyDeptSelect } from "./FacultyDeptSelect";
import { FIXED_OPTIONAL_FIELDS, FIXED_KEYS, parseOptions, parseExtra } from "./shared";
import { fileUrl } from "@/lib/files";

export type FormFieldRow = { key: string; label: string; type: string; options: string | null; required: boolean; enabled: boolean };
export type AppDefaults = {
  id: string; fullName: string; studentNo: string; phone: string; facultyId: string; departmentId: string; classYear: number; gpa: number; category: string;
  github: string | null; portfolio: string | null; experience: string | null; tools: string | null; motivation: string | null; extra: string; transcriptId: string;
};

/** Başvuru formu alanları (sunucu bileşeni). Yeni başvuru ve düzenleme için ortak. */
export function ApplicationFields({ eventId, email, faculties, fields, defaults }: {
  eventId: string; email: string; faculties: { id: string; name: string; departments: { id: string; name: string }[] }[]; fields: FormFieldRow[]; defaults?: AppDefaults;
}) {
  const reqOf = (k: string) => !!fields.find((f) => f.key === k && f.enabled)?.required;
  const extra = parseExtra(defaults?.extra);
  const custom = fields.filter((f) => f.enabled && !FIXED_KEYS.includes(f.key));
  const d = defaults;
  return (
    <div className="space-y-8">
      <input type="hidden" name="eventId" value={eventId} />
      {d && <input type="hidden" name="appId" value={d.id} />}

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Kişisel ve akademik bilgiler</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ad soyad" htmlFor="fullName" required><input id="fullName" name="fullName" className="input" required minLength={3} maxLength={80} autoComplete="name" defaultValue={d?.fullName} /></Field>
          <Field label="Öğrenci numarası" htmlFor="studentNo" required hint="9-12 haneli, yalnızca rakam."><input id="studentNo" name="studentNo" className="input" required inputMode="numeric" pattern="\d{9,12}" defaultValue={d?.studentNo} /></Field>
          <Field label="Telefon" htmlFor="phone" required hint="5xx xxx xx xx"><input id="phone" name="phone" type="tel" className="input" required autoComplete="tel" defaultValue={d?.phone} placeholder="5xx xxx xx xx" /></Field>
          <Field label="E-posta" htmlFor="email" hint="Doğrulanmış üniversite e-postanız kullanılır; değiştirilemez."><input id="email" className="input" value={email} disabled readOnly /></Field>
          <FacultyDeptSelect faculties={faculties} defaultFacultyId={d?.facultyId} defaultDepartmentId={d?.departmentId} />
          <Field label="Sınıf" htmlFor="classYear" required hint="Hazırlık sınıfı öğrencileri başvuramaz.">
            <select id="classYear" name="classYear" className="input" required defaultValue={d?.classYear ?? ""}>
              <option value="">Seçiniz…</option>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}. sınıf</option>)}
            </select>
          </Field>
          <Field label="GNO" htmlFor="gpa" required hint="0 - 4 arası, ondalık (örn. 3,25)."><input id="gpa" name="gpa" className="input" required inputMode="decimal" pattern="[0-4]([.,][0-9]{1,2})?" defaultValue={d ? String(d.gpa) : undefined} /></Field>
          <Field label="Başvuru kategorisi" htmlFor="category" required>
            <select id="category" name="category" className="input" required defaultValue={d?.category ?? ""}>
              <option value="">Seçiniz…</option>
              <option value="PROGRAMMER">Programcı</option>
              <option value="DESIGNER">Tasarımcı</option>
            </select>
          </Field>
        </div>
        <Field label="Transkript (PDF)" htmlFor="transcript" required={!d} hint="En fazla 10 MB, yalnızca PDF. Yalnızca organizatörler görebilir.">
          <FileInput id="transcript" name="transcript" accept="application/pdf,.pdf" maxMb={10} required={!d} />
          {d && <p className="mt-1 text-xs text-muted">Mevcut transkript: <a href={fileUrl(d.transcriptId)} target="_blank" rel="noopener noreferrer" className="link">görüntüle</a>. Yeni dosya seçerseniz değiştirilir (öğrenci doğrulaması yeniden yapılır).</p>}
        </Field>
        <div className="flex gap-2 rounded-xl border border-brand/20 bg-brand/5 p-3 text-xs text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
          <p>Öğrenci Bilgi Sistemi (OBS) ile entegrasyon yoktur. Öğrencilik durumunuz, yüklediğiniz transkript organizatörler tarafından incelenerek “öğrenci doğrulandı” olarak işaretlenir. Okunaklı ve güncel bir transkript yükleyin.</p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Profil ve motivasyon</h2>
        {FIXED_OPTIONAL_FIELDS.map((f) => {
          const req = reqOf(f.key);
          const val = (d as unknown as Record<string, string | null> | undefined)?.[f.key] ?? "";
          const long = f.key === "experience" || f.key === "motivation";
          return (
            <Field key={f.key} label={f.label} htmlFor={f.key} required={req} hint={`${req ? "" : "İsteğe bağlı. "}${f.hint}`}>
              {long
                ? <textarea id={f.key} name={f.key} rows={4} maxLength={3000} required={req} className="input" defaultValue={val ?? ""} />
                : <input id={f.key} name={f.key} className="input" maxLength={f.key === "tools" ? 600 : 300} required={req} defaultValue={val ?? ""} type={f.key === "github" || f.key === "portfolio" ? "url" : "text"} placeholder={f.key === "github" ? "https://github.com/kullanici" : undefined} />}
            </Field>
          );
        })}
      </section>

      {custom.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-base font-semibold">Ek sorular</h2>
          {custom.map((f) => {
            const id = `x_${f.key}`;
            const val = extra[f.key] ?? "";
            return (
              <Field key={f.key} label={f.label} htmlFor={id} required={f.required}>
                {f.type === "textarea" ? <textarea id={id} name={id} rows={3} maxLength={3000} required={f.required} className="input" defaultValue={val} />
                  : f.type === "select" ? (
                    <select id={id} name={id} required={f.required} className="input" defaultValue={val}>
                      <option value="">Seçiniz…</option>
                      {parseOptions(f.options).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : <input id={id} name={id} type={f.type === "url" ? "url" : "text"} maxLength={300} required={f.required} className="input" defaultValue={val} />}
              </Field>
            );
          })}
        </section>
      )}
    </div>
  );
}
