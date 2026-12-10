import Link from "next/link";
import { ArrowUpRight, Menu } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Logo, LogoMark } from "./Logo";
import { ThemeToggle } from "@/components/ui/client";
import { ScrollFx } from "@/components/home/motion";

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
      <div className="hidden border-b border-white/10 bg-[rgb(var(--mark-ink))] text-[#fffdf9] sm:block">
        <div className="mx-auto flex h-8 max-w-7xl items-center justify-between px-6 font-mono text-[10.5px] uppercase tracking-[0.14em]">
          <span className="truncate opacity-80">T.C. Balıkesir Üniversitesi · Mühendislik Fakültesi · Bilgisayar Mühendisliği</span>
          <span className="hidden opacity-60 xl:inline">Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu</span>
        </div>
      </div>
      <div className="header-bar border-b border-border bg-bg/85 backdrop-blur-md transition-shadow duration-300">
        <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-7 text-[14px] md:flex" aria-label="Ana menü">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="nav-link text-muted transition-colors hover:text-fg">{n.label}</Link>)}
          </nav>
          <div className="flex items-center gap-1.5">
            <details className="group md:hidden">
              <summary className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-md border border-border hover:bg-surface-2 [&::-webkit-details-marker]:hidden" aria-label="Menü"><Menu className="h-4 w-4" /></summary>
              <nav aria-label="Mobil menü" className="pop-in absolute inset-x-3 top-full mt-1 rounded-xl border border-border bg-surface p-1.5 shadow-pop">
                {NAV.map((n) => <Link key={n.href} href={n.href} className="block rounded-md px-3 py-2 text-sm hover:bg-surface-2">{n.label}</Link>)}
                {!user && <Link href="/giris" className="mt-1 block rounded-md border-t border-border px-3 py-2 text-sm font-medium hover:bg-surface-2 sm:hidden">Giriş yap</Link>}
              </nav>
            </details>
            <ThemeToggle />
            {user ? (
              <Link href="/panel" className="btn-ink btn-sm whitespace-nowrap"><span>Panel<span className="hidden sm:inline">im</span></span><ArrowUpRight className="hidden h-3.5 w-3.5 sm:block" aria-hidden /></Link>
            ) : (
              <>
                <Link href="/giris" className="btn-ghost btn-sm hidden sm:inline-flex">Giriş yap</Link>
                <Link href="/kayit" className="btn-ink btn-sm whitespace-nowrap"><span className="sm:hidden">Kayıt ol</span><span className="hidden sm:inline">Hesap oluştur</span></Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-28 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="font-display text-lg font-semibold">BAÜN Game Jam</span>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            Balıkesir Üniversitesi öğrencileri için eğitim kampı ve Game Jam süreçlerini başvurudan sertifikaya kadar tek yerden yöneten platform.
          </p>
        </div>
        {[
          { t: "Platform", l: [["/#etkinlikler", "Etkinlikler"], ["/oyunlar", "Oyun galerisi"], ["/arsiv", "Arşiv"]] },
          { t: "Katılımcılar", l: [["/kayit", "Hesap oluştur"], ["/giris", "Giriş yap"], ["/panel/basvurularim", "Başvurularım"]] },
          { t: "Doğrulama", l: [["/dogrula", "Sertifika doğrula"], ["https://www.turkiye.gov.tr/belge-dogrulama", "e-Devlet belge doğrulama"]] },
        ].map((c) => (
          <div key={c.t}>
            <div className="eyebrow mb-4">{c.t}</div>
            <ul className="space-y-2.5 text-sm">
              {c.l.map(([h, x]) => (
                <li key={h}>{h!.startsWith("http")
                  ? <a href={h} target="_blank" rel="noopener noreferrer" className="text-fg/80 hover:text-fg">{x}</a>
                  : <Link href={h!} className="text-fg/80 hover:text-fg">{x}</Link>}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} Balıkesir Üniversitesi</span>
          <span>KVKK uyumlu · Veriler yalnızca etkinlik amacıyla işlenir</span>
        </div>
      </div>
    </footer>
  );
}
