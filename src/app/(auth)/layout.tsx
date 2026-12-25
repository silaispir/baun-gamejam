import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/ui/client";
import { CampusStrip } from "@/components/scene/Campus";
import { istanbulHour } from "@/components/scene/campus-draw";

/** Giriş / kayıt: solda kampüsün şu anki hâli, sağda form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[1.15fr_1fr]">
      <CampusStrip hour={istanbulHour(new Date())} px={4} label="Çağış Yerleşkesi, şu an" className="h-[170px] lg:sticky lg:top-0 lg:h-screen">
        <div className="p-5 sm:p-8 lg:p-12">
          <Logo />
          <p className="mt-10 hidden max-w-[9ch] font-display text-[clamp(64px,6.6vw,112px)] leading-[0.82] lg:block">Kampüste seni bekleyen bir ekip var</p>
        </div>
      </CampusStrip>
      <main id="main" className="flex flex-col">
        <div className="flex items-center justify-end gap-1 p-4 sm:px-8"><Link href="/" className="btn-ghost btn-sm">Siteye dön</Link><ThemeToggle /></div>
        <div className="flex flex-1 items-center justify-center px-5 pb-14 sm:px-8"><div className="w-full max-w-[460px]">{children}</div></div>
      </main>
    </div>
  );
}
