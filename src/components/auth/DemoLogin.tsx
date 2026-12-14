"use client";
import { useState } from "react";
import { FileText, Gamepad2, Gavel, GraduationCap, HandHelping, Loader2, Settings2, ShieldCheck, type LucideIcon } from "lucide-react";
import { loginAction } from "@/server/auth-actions";

const ACCOUNTS: { role: string; email: string; desc: string; icon: LucideIcon }[] = [
  { role: "Sistem yöneticisi", email: "admin@balikesir.edu.tr", desc: "Tüm etkinlikler, kullanıcılar, denetim", icon: ShieldCheck },
  { role: "Organizatör", email: "organizator@balikesir.edu.tr", desc: "Başvuru, seçim, takım, jüri, bütçe", icon: Settings2 },
  { role: "Eğitmen", email: "egitmen@balikesir.edu.tr", desc: "Eğitimler, materyal, yoklama, hakediş", icon: GraduationCap },
  { role: "Yardımcı eğitmen", email: "yardimci@balikesir.edu.tr", desc: "Oturum desteği, hakediş", icon: HandHelping },
  { role: "Jüri", email: "juri@example.com", desc: "Oyun değerlendirme", icon: Gavel },
  { role: "Katılımcı", email: "katilimci@ogr.balikesir.edu.tr", desc: "Takım, oyun teslimi, devam", icon: Gamepad2 },
  { role: "Başvuru sahibi", email: "ogrenci@ogr.balikesir.edu.tr", desc: "Etkinliğe başvuru", icon: FileText },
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
      <div className="grid gap-2 sm:grid-cols-2">
        {ACCOUNTS.map((a, i) => (
          <button key={a.email} type="button" disabled={!!busy} title={a.desc} style={{ ["--i" as string]: i }}
            onClick={async () => {
              setBusy(a.email); setErr(null);
              const fd = new FormData(); fd.set("email", a.email); fd.set("password", password);
              const r = await loginAction(null, fd).catch(() => null); // başarıda sunucu yönlendirir
              if (r && !r.ok) { setErr(r.error); setBusy(null); }
            }}
            className={`demo-card group disabled:opacity-60 ${i === ACCOUNTS.length - 1 ? "sm:col-span-2" : ""}`}>
            <span className="demo-ico">{busy === a.email ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <a.icon className="h-4 w-4" aria-hidden />}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{a.role}</span><span className="block truncate text-[11.5px] text-muted">{a.desc}</span></span>
          </button>
        ))}
      </div>
      {err && <p role="alert" className="mt-2 text-xs text-danger">{err} (Önce <code>npm run db:seed</code> çalıştırın.)</p>}
    </div>
  );
}
