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
    <div className="mt-8 rounded-2xl border border-dashed border-brand/40 bg-brand/5 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">Demo giriş</span>
        <span className="text-[11px] text-muted">Tek tıkla rol seç</span>
      </div>
      <div className="grid gap-2">
        {ACCOUNTS.map((a) => (
          <button key={a.email} type="button" disabled={!!busy}
            onClick={async () => {
              setBusy(a.email); setErr(null);
              const fd = new FormData(); fd.set("email", a.email); fd.set("password", password);
              const r = await loginAction(null, fd).catch(() => null); // başarıda sunucu yönlendirir
              if (r && !r.ok) { setErr(r.error); setBusy(null); }
            }}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2 text-left transition hover:border-brand/50 hover:bg-surface-2 disabled:opacity-60">
            <span><span className="block text-sm font-semibold">{a.role}</span><span className="block text-xs text-muted">{a.desc}</span></span>
            {busy === a.email ? <Loader2 className="h-4 w-4 animate-spin text-brand" /> : <span className="text-xs text-brand">Giriş →</span>}
          </button>
        ))}
      </div>
      {err && <p role="alert" className="mt-2 text-xs text-danger">{err} (Önce <code>npm run db:seed</code> çalıştırın.)</p>}
    </div>
  );
}
