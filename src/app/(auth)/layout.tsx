import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/ui/client";
import { JamCube } from "@/components/home/sketch";

const ROLES = [
  ["Katılımcı", "Başvuru, takım, oyun teslimi, belgeler"],
  ["Organizatör", "Seçim, eğitim, takımlar, bütçe, raporlar"],
  ["Eğitmen", "Oturumlar, materyal, QR yoklama, hakediş"],
  ["Jüri", "Kriter bazlı ağırlıklı puanlama"],
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sketch grid min-h-screen lg:grid-cols-[1fr_1fr]">
      <div className="relative hidden overflow-hidden border-r border-fg/10 bg-[rgb(var(--fg)/0.025)] lg:block">
        <div className="absolute right-[5%] top-[10%]"><JamCube className="cube-sm" scroll={false} /></div>
        <div className="relative flex h-full flex-col justify-between gap-10 p-12">
          <Logo />
          <div>
            <h2 className="max-w-[12ch] font-display text-[46px] font-semibold leading-[1.04] tracking-[-0.03em]">
              Fikirden oynanabilir oyuna, <span className="mark"><span className="mark-bg" aria-hidden />48 saatte.</span>
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted">Tek hesap, rolüne göre açılan çalışma alanı. Yetkin olmadığın ekranları göremez, işlemleri yapamazsın.</p>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            {ROLES.map(([r, d]) => (
              <div key={r} className="paper-card !rounded-2xl px-4 py-3.5">
                <dt className="flex items-center gap-2 text-sm font-semibold"><span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--coral))]" aria-hidden />{r}</dt>
                <dd className="mt-1 text-[13px] leading-snug text-muted">{d}</dd>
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
        <div className="flex flex-1 items-center justify-center px-4 pb-16 sm:px-6"><div className="paper-card w-full max-w-[440px] p-6 sm:p-9">{children}</div></div>
      </main>
    </div>
  );
}
