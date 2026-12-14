import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/ui/client";
import { JamWorld } from "@/components/home/JamWorld";

const CHIPS = [
  { t: "QR ile yoklama", pos: "left-0 top-[10%]", d: "0s" },
  { t: "Dengeli takımlar", pos: "right-0 top-[44%]", d: "-2s" },
  { t: "Tarayıcıda oynanan oyunlar", pos: "left-[2%] bottom-[8%]", d: "-4s" },
];

/** Giriş / kayıt: solda mürekkep sahnede jam dünyası, sağda kâğıt kartta form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sketch grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <div className="auth-stage hidden lg:block">
        <div className="relative z-10 flex h-full flex-col p-10 xl:p-12">
          <Logo inverted />
          <div className="relative min-h-0 flex-1">
            <JamWorld controls={false} className="!absolute inset-0 !h-auto" />
            {CHIPS.map((c) => (
              <span key={c.t} className={`auth-chip absolute ${c.pos}`} style={{ animationDelay: `600ms, ${c.d}` }} aria-hidden>
                <span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--coral))]" />{c.t}
              </span>
            ))}
          </div>
          <div>
            <h2 className="max-w-[14ch] font-display text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] xl:text-[52px]">
              Fikirden oynanabilir oyuna, <span className="mark">48 saatte.</span>
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/65">Tek hesap, rolüne göre açılan çalışma alanı. Adayı sürükleyip çevirebilirsin.</p>
          </div>
        </div>
      </div>
      <main id="main" className="relative flex flex-col">
        <div className="flex items-center justify-between p-5 sm:p-6">
          <div className="lg:invisible"><Logo /></div>
          <div className="flex items-center gap-1"><Link href="/" className="btn-ghost btn-sm"><ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Siteye dön</Link><ThemeToggle /></div>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 pb-14 sm:px-6"><div className="auth-form paper-card w-full max-w-[480px] p-6 sm:p-9">{children}</div></div>
      </main>
    </div>
  );
}
