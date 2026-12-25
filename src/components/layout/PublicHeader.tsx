import Link from "next/link";
import { Menu } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "./Logo";
import { ThemeToggle } from "@/components/ui/client";
import { ScrollFx } from "@/components/home/motion";
import { CampusStrip } from "@/components/scene/Campus";
import { istanbulHour } from "@/components/scene/campus-draw";

const NAV = [
  { href: "/#etkinlikler", label: "Etkinlikler" },
  { href: "/#surec", label: "Süreç" },
  { href: "/#sss", label: "SSS" },
  { href: "/oyunlar", label: "Oyunlar" },
  { href: "/arsiv", label: "Arşiv" },
  { href: "/dogrula", label: "Belge doğrula" },
];

export async function PublicHeader() {
  const user = await getCurrentUser();
  return (
    <header className="site-header sticky top-0 z-40">
      <ScrollFx />
      <div className="relative mx-auto flex h-[70px] max-w-[88rem] items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6 lg:px-[clamp(16px,4vw,56px)]">
        <Logo />
        <nav className="hidden items-center gap-4 whitespace-nowrap text-[15px] font-medium lg:flex xl:gap-6 xl:text-[15.5px]" aria-label="Ana menü">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="nav-link">{n.label}</Link>)}
        </nav>
        <div className="flex items-center gap-1.5">
          <span className="hidden sm:block"><ThemeToggle /></span>
          <details className="group lg:hidden">
            <summary className="grid h-10 w-10 cursor-pointer list-none place-items-center hover:bg-fg/10 [&::-webkit-details-marker]:hidden" aria-label="Menü"><Menu className="h-5 w-5" /></summary>
            <nav aria-label="Mobil menü" className="pop-in absolute inset-x-3 top-full mt-1 bg-surface p-2 text-fg shadow-pop">
              {NAV.map((n) => <Link key={n.href} href={n.href} className="block px-3 py-2.5 text-[15.5px] hover:bg-surface-2">{n.label}</Link>)}
              <div className="flex items-center justify-between border-t-2 border-border px-3 pt-1 text-[15.5px] sm:hidden">Görünüm <ThemeToggle /></div>
              {!user && <Link href="/kayit" className="mt-1 block border-t-2 border-border px-3 py-2.5 text-[15.5px] font-semibold hover:bg-surface-2">Hesap oluştur</Link>}
            </nav>
          </details>
          {user ? <Link href="/panel" className="btn-primary btn-sm">Panelim</Link> : (
            <>
              <Link href="/kayit" className="btn hidden whitespace-nowrap px-3 hover:underline xl:inline-flex">Hesap oluştur</Link>
              <Link href="/giris" className="btn-primary btn-sm whitespace-nowrap">Giriş yap</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

const LINKS = [
  { t: "Platform", l: [["/#etkinlikler", "Etkinlikler"], ["/oyunlar", "Oyun galerisi"], ["/arsiv", "Arşiv"]] },
  { t: "Katılımcılar", l: [["/kayit", "Hesap oluştur"], ["/giris", "Giriş yap"], ["/panel/basvurularim", "Başvurularım"]] },
  { t: "Doğrulama", l: [["/dogrula", "Sertifika doğrula"], ["https://www.turkiye.gov.tr/belge-dogrulama", "e-Devlet belge doğrulama"]] },
];

/** Sayfa altı: kampüsün o anki hâli, altında gece laciverti bağlantılar. */
export function PublicFooter() {
  return (
    <footer className="mt-24">
      <CampusStrip hour={istanbulHour(new Date())} className="h-[190px]" />
      <div className="bg-night text-white [--focus:var(--lamp)]">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-[#cfd8f5]">Balıkesir Üniversitesi Mühendislik Fakültesi, Bilgisayar Mühendisliği Bölümü. Oyun Geliştirme Kampı ve Game Jam yönetim platformu.</p>
          </div>
          {LINKS.map((c) => (
            <div key={c.t}>
              <h2 className="font-sans text-[15px] font-semibold">{c.t}</h2>
              <ul className="mt-3 space-y-2.5 text-[15px] text-[#cfd8f5]">
                {c.l.map(([h, x]) => (
                  <li key={h}>{h!.startsWith("http")
                    ? <a href={h} target="_blank" rel="noopener noreferrer" className="hover:text-white hover:underline">{x}</a>
                    : <Link href={h!} className="hover:text-white hover:underline">{x}</Link>}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mx-auto max-w-7xl px-4 pb-8 text-[14px] text-[#aab5de] sm:px-6">© {new Date().getFullYear()} Balıkesir Üniversitesi. Veriler KVKK kapsamında, yalnızca etkinlik amacıyla işlenir.</p>
      </div>
    </footer>
  );
}
