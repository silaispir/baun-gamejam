import { Info } from "lucide-react";
import { Field } from "@/components/ui";
import { TranscriptPicker } from "./TranscriptPicker";
import { FIXED_OPTIONAL_FIELDS, FIXED_KEYS, parseOptions, parseExtra, type TranscriptPreview } from "./shared";
import { fileUrl } from "@/lib/files";

export type FormFieldRow = { key: string; label: string; type: string; options: string | null; required: boolean; enabled: boolean };
export type AppDefaults = {
  id: string; fullName: string; studentNo: string; phone: string; facultyId: string; departmentId: string; classYear: number; gpa: number; category: string;
  github: string | null; portfolio: string | null; experience: string | null; tools: string | null; motivation: string | null; extra: string; transcriptId: string;
};

/** Başvuru formu alanları (sunucu bileşeni). Yeni başvuru ve düzenleme için ortak. */
export function ApplicationFields({ eventId, email, fields, defaults, current }: {
  eventId: string; email: string; fields: FormFieldRow[]; defaults?: AppDefaults; current?: TranscriptPreview | null;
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
        <div>
          <h2 className="text-base font-semibold">Transkript</h2>
          <p className="mt-1 text-sm text-muted">Ad soyad, öğrenci numarası, fakülte/bölüm, sınıf ve GNO ayrıca sorulmaz; yüklediğiniz e-Devlet not döküm belgesinden otomatik okunur. Programcı adayları transkriptteki programlama dersleri notlarıyla da değerlendirilir.</p>
        </div>
        <TranscriptPicker required={!d} current={current} />
        {d && <p className="text-xs text-muted">Mevcut transkript: <a href={fileUrl(d.transcriptId)} target="_blank" rel="noopener noreferrer" className="link">görüntüle</a>. Yeni dosya seçerseniz bilgileriniz yeniden okunur (öğrenci doğrulaması yeniden yapılır).</p>}
        <div className="flex gap-2 rounded-xl border border-brand/20 bg-brand/5 p-3 text-xs text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
          <p>Yalnızca Balıkesir Üniversitesi&apos;nin aktif öğrencileri başvurabilir. T.C. kimlik numaranız ve doğum tarihiniz okunmaz, saklanmaz. Belgenin doğruluğu organizatörlerce barkod numarasıyla e-Devlet üzerinden kontrol edilir.</p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">İletişim ve kategori</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telefon" htmlFor="phone" required hint="5xx xxx xx xx"><input id="phone" name="phone" type="tel" className="input" required autoComplete="tel" defaultValue={d?.phone} placeholder="5xx xxx xx xx" /></Field>
          <Field label="E-posta" htmlFor="email" hint="Doğrulanmış üniversite e-postanız kullanılır; değiştirilemez."><input id="email" className="input" value={email} disabled readOnly /></Field>
          <Field label="Başvuru kategorisi" htmlFor="category" required>
            <select id="category" name="category" className="input" required defaultValue={d?.category ?? ""}>
              <option value="">Seçiniz…</option>
              <option value="PROGRAMMER">Programcı</option>
              <option value="DESIGNER">Tasarımcı</option>
            </select>
          </Field>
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
