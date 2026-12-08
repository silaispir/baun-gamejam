"use client";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { ActionForm, FileInput, SubmitButton } from "@/components/ui/client";
import { Field } from "@/components/ui";
import { saveThemeAction } from "@/server/events";
import { LAYOUTS, LAYOUT_LABEL, THEME_FONTS, contrast, fontHref, safeAssetUrl, themeStyle, type ThemeData } from "./theme";

/** Tema formu + canlı mini önizleme. Kaydetme HER ZAMAN yeni bir versiyon satırı oluşturur. */
export function ThemeEditor({ eventId, base, baseId, baseVersion, eventName }: { eventId: string; base: ThemeData; baseId: string | null; baseVersion: number; eventName: string }) {
  const [t, setT] = useState({ primaryColor: base.primaryColor, accentColor: base.accentColor, bgColor: base.bgColor, textColor: base.textColor, font: base.font, layout: base.layout });
  const set = (k: keyof typeof t) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setT((p) => ({ ...p, [k]: e.target.value }));
  const ratio = contrast(t.textColor, t.bgColor);
  const view: ThemeData = { ...t, logoUrl: base.logoUrl, coverUrl: base.coverUrl, backgroundUrl: base.backgroundUrl };
  const cover = safeAssetUrl(base.coverUrl), logo = safeAssetUrl(base.logoUrl);
  const colors: [keyof typeof t, string][] = [["primaryColor", "Ana renk"], ["accentColor", "Vurgu rengi"], ["bgColor", "Arka plan"], ["textColor", "Metin rengi"]];

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <ActionForm action={saveThemeAction} className="card space-y-5 p-5">
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="baseId" value={baseId ?? ""} />
        <div className="grid gap-4 sm:grid-cols-2">
          {colors.map(([k, label]) => (
            <Field key={k} label={label} htmlFor={k}>
              <div className="flex items-center gap-2">
                <input id={k} name={k} type="color" value={t[k]} onChange={set(k)} className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-transparent p-1" />
                <code className="text-xs text-muted">{t[k]}</code>
              </div>
            </Field>
          ))}
          <Field label="Yazı tipi" htmlFor="font">
            <select id="font" name="font" value={t.font} onChange={set("font")} className="input">{THEME_FONTS.map((f) => <option key={f}>{f}</option>)}</select>
          </Field>
          <Field label="Düzen" htmlFor="layout">
            <select id="layout" name="layout" value={t.layout} onChange={set("layout")} className="input">{LAYOUTS.map((l) => <option key={l} value={l}>{LAYOUT_LABEL[l]}</option>)}</select>
          </Field>
        </div>
        {ratio < 3 && <p role="alert" className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Metin ve arka plan kontrastı düşük ({ratio.toFixed(1)}:1); en az 3:1 gerekir.</p>}

        <div className="grid gap-4 sm:grid-cols-3">
          {([["logo", "Logo", "logoUrl", "removeLogo"], ["cover", "Kapak görseli", "coverUrl", "removeCover"], ["background", "Arka plan görseli", "backgroundUrl", "removeBackground"]] as const).map(([name, label, cur, rm]) => (
            <Field key={name} label={label} htmlFor={name} hint="PNG/JPG/WebP, en fazla 5 MB">
              <FileInput id={name} name={name} accept="image/png,image/jpeg,image/webp" maxMb={5} />
              {base[cur] && <label className="mt-2 flex items-center gap-2 text-xs text-muted"><input type="checkbox" name={rm} /> Mevcut görseli kaldır</label>}
            </Field>
          ))}
        </div>
        <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm"><input type="checkbox" name="activate" className="h-4 w-4 accent-[rgb(var(--brand))]" /> Kaydettikten sonra hemen aktif yap (herkese açık sayfa bu temayı kullanır)</label>
        <p className="text-xs text-muted">{baseVersion ? `Şu an v${baseVersion} temasını düzenliyorsunuz. ` : ""}Kaydetmek mevcut sürümü değiştirmez; yeni bir versiyon oluşturur.</p>
        <SubmitButton pendingText="Kaydediliyor…">Yeni versiyon olarak kaydet</SubmitButton>
      </ActionForm>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Canlı önizleme</p>
        <link rel="stylesheet" href={fontHref(t.font)} precedence="theme-editor" />
        <div className="overflow-hidden rounded-2xl border border-border bg-bg font-sans text-fg" style={themeStyle(view)}>
          <div className="relative p-6" style={{ background: cover ? `linear-gradient(rgb(var(--bg)/.7), rgb(var(--bg)/.9)), url("${cover}") center/cover` : `linear-gradient(135deg, rgb(var(--brand)/.35), rgb(var(--accent)/.25))` }}>
            <div className={t.layout === "hero" ? "text-center" : ""}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo && <img src={logo} alt="" className={`mb-3 h-10 w-auto ${t.layout === "hero" ? "mx-auto" : ""}`} />}
              <h3 className="font-display text-2xl font-bold">{eventName}</h3>
              <p className="mt-1 text-sm text-muted">Düzen: {LAYOUT_LABEL[t.layout]}</p>
              <div className={`mt-4 flex gap-2 ${t.layout === "hero" ? "justify-center" : ""}`}>
                <span className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-brand-fg">Başvur</span>
                <span className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold">Oyunlar</span>
              </div>
            </div>
          </div>
          <div className="space-y-3 p-5">
            <div className="rounded-xl border border-border bg-surface p-4"><div className="text-sm font-semibold">Kart başlığı</div><p className="text-xs text-muted">Örnek açıklama metni, ikincil renkle.</p></div>
            <span className="inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">Vurgu rozeti</span>
          </div>
        </div>
      </div>
    </div>
  );
}
