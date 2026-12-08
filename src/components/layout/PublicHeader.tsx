import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "./Logo";
import { ThemeToggle } from "@/components/ui/client";

export async function PublicHeader() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-bg/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 text-sm md:flex" aria-label="Ana menü">
          <Link href="/#etkinlikler" className="btn-ghost">Etkinlikler</Link>
          <Link href="/oyunlar" className="btn-ghost">Oyunlar</Link>
          <Link href="/arsiv" className="btn-ghost">Arşiv</Link>
          <Link href="/dogrula" className="btn-ghost">Belge doğrula</Link>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <Link href="/panel" className="btn-primary btn-sm">Panelim</Link>
          ) : (
            <>
              <Link href="/giris" className="btn-ghost btn-sm">Giriş</Link>
              <Link href="/kayit" className="btn-primary btn-sm">Kayıt ol</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} Balıkesir Üniversitesi · Bilgisayar Mühendisliği</p>
        <div className="flex gap-4">
          <Link href="/arsiv" className="hover:text-fg">Arşiv</Link>
          <Link href="/oyunlar" className="hover:text-fg">Oyunlar</Link>
          <Link href="/dogrula" className="hover:text-fg">Belge doğrulama</Link>
        </div>
      </div>
    </footer>
  );
}
