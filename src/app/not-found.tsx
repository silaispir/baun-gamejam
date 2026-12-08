import Link from "next/link";
import { LogoMark } from "@/components/layout/Logo";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-6">
      <div className="max-w-md text-center">
        <LogoMark className="mx-auto h-12 w-12" />
        <p className="mt-6 font-mono text-xs uppercase tracking-[0.2em] text-muted">Hata 404</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Sayfa bulunamadı</h1>
        <p className="mt-3 text-sm text-muted">Aradığınız sayfa taşınmış, kaldırılmış ya da erişim izniniz olmayabilir.</p>
        <div className="mt-7 flex justify-center gap-2">
          <Link href="/" className="btn-ink btn-sm">Ana sayfa</Link>
          <Link href="/panel" className="btn-secondary btn-sm">Panelim</Link>
        </div>
      </div>
    </main>
  );
}
