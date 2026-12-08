"use client";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { loginAction } from "@/server/auth-actions";

const ACCOUNTS = [
  { role: "Sistem yöneticisi", email: "admin@balikesir.edu.tr", desc: "Tüm etkinlikler, kullanıcılar, denetim" },
  { role: "Organizatör", email: "organizator@balikesir.edu.tr", desc: "Başvuru, seçim, takım, jüri, bütçe" },
  { role: "Eğitmen", email: "egitmen@balikesir.edu.tr", desc: "Eğitimler, materyal, yoklama, hakediş" },
  { role: "Yardımcı eğitmen", email: "yardimci@balikesir.edu.tr", desc: "Oturum desteği, hakediş" },
  { role: "Jüri", email: "juri@example.com", desc: "Oyun değerlendirme" },
  { role: "Katılımcı", email: "katilimci@ogr.balikesir.edu.tr", desc: "Takım, oyun teslimi, devam" },
  { role: "Başvuru sahibi", email: "ogrenci@ogr.balikesir.edu.tr", desc: "Etkinliğe başvuru" },
];

/** Yalnızca DEMO_MODE=1 iken gösterilir; sentetik seed hesapları içindir. */
export function DemoLogin({ password }: { password: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mt-8">
      <div className="mb-3 flex items-center gap-3">
        <span className="eyebrow">Demo hesapları</span>
        <span className="h-px flex-1 bg-border" aria-hidden />
        <span className="font-mono text-[10px] text-muted">tek tıkla giriş</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {ACCOUNTS.map((a, i) => (
          <button key={a.email} type="button" disabled={!!busy} title={a.desc}
            onClick={async () => {
              setBusy(a.email); setErr(null);
              const fd = new FormData(); fd.set("email", a.email); fd.set("password", password);
              const r = await loginAction(null, fd).catch(() => null); // başarıda sunucu yönlendirir
              if (r && !r.ok) { setErr(r.error); setBusy(null); }
            }}
            className={`group flex items-center gap-2.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-left transition-colors hover:border-fg/30 disabled:opacity-60 ${i === ACCOUNTS.length - 1 ? "col-span-2" : ""}`}>
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-surface-2 font-mono text-[11px] font-semibold text-fg/70 group-hover:bg-fg group-hover:text-bg">
              {busy === a.email ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : a.role.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0"><span className="block truncate text-[13px] font-medium">{a.role}</span><span className="block truncate text-[11px] text-muted">{a.desc}</span></span>
          </button>
        ))}
      </div>
      {err && <p role="alert" className="mt-2 text-xs text-danger">{err} (Önce <code>npm run db:seed</code> çalıştırın.)</p>}
    </div>
  );
}
