import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/ui/client";

const ROLES = [
  ["Katılımcı", "Başvuru, takım, oyun teslimi, belgeler"],
  ["Organizatör", "Seçim, eğitim, takımlar, bütçe, raporlar"],
  ["Eğitmen", "Oturumlar, materyal, QR yoklama, hakediş"],
  ["Jüri", "Kriter bazlı ağırlıklı puanlama"],
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="relative hidden overflow-hidden bg-[#0f172a] text-white lg:block">
        <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:18px_18px]" aria-hidden />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="[&_rect.fill-fg]:fill-white [&_rect.fill-bg]:fill-[#0f172a]"><Logo inverted /></div>
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/50">Balıkesir Üniversitesi</div>
            <h2 className="mt-5 font-display text-[52px] font-semibold leading-[1.02] tracking-tight">
              Fikirden oynanabilir<br />oyuna, <span className="text-[#ff8048]">48 saatte.</span>
            </h2>
            <p className="mt-6 max-w-md text-[15px] leading-relaxed text-white/60">Tek hesap, rolüne göre açılan çalışma alanı. Yetkin olmadığın ekranları göremez, işlemleri yapamazsın.</p>
          </div>
          <dl className="grid grid-cols-2 border-t border-white/10">
            {ROLES.map(([r, d], i) => (
              <div key={r} className={`py-5 ${i % 2 ? "pl-6" : "border-r border-white/10 pr-6"} ${i > 1 ? "border-t border-white/10" : ""}`}>
                <dt className="text-sm font-semibold">{r}</dt>
                <dd className="mt-1 text-[13px] text-white/50">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <main id="main" className="relative flex flex-col">
        <div className="flex items-center justify-between p-6">
          <div className="lg:invisible"><Logo /></div>
          <div className="flex items-center gap-1"><Link href="/" className="btn-ghost btn-sm">Siteye dön</Link><ThemeToggle /></div>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16"><div className="w-full max-w-[380px]">{children}</div></div>
      </main>
    </div>
  );
}
