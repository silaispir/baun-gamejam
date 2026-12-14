"use client";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

/** Beklenmeyen hata: kullanıcıya güvenli, ayrıntı sızdırmayan mesaj + tekrar dene. */
export default function PanelError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="pop-in mx-auto mt-10 max-w-lg overflow-hidden rounded-[24px] border border-fg/10 bg-surface shadow-[0_24px_50px_-34px_rgb(18_18_28/0.45)]">
      <div className="ink-panel !rounded-none px-8 py-7">
        <span className="empty-ico grid h-12 w-12 place-items-center rounded-full bg-[rgb(var(--coral))] text-[rgb(var(--mark-ink))]"><AlertTriangle className="h-5 w-5" aria-hidden /></span>
        <p className="ink-muted mt-5 font-mono text-[10.5px] uppercase tracking-[0.16em]">Bir şeyler ters gitti</p>
        <h1 className="mt-2 font-display text-[28px] font-semibold leading-[1.08] tracking-[-0.03em]">Bu sayfa yüklenemedi</h1>
      </div>
      <div className="p-8 pt-6">
        <p className="text-[15px] leading-relaxed text-muted">Beklenmeyen bir hata oluştu. Tekrar deneyin; sorun sürerse sistem yöneticisine başvurun.</p>
        {error.digest && <p className="mt-4 inline-block rounded-full bg-surface-2 px-3 py-1 font-mono text-[11px] text-muted">Hata kodu: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          <button onClick={reset} className="btn-primary btn-sm"><RotateCcw className="h-3.5 w-3.5" /> Tekrar dene</button>
          <Link href="/panel" className="btn-secondary btn-sm">Panele dön</Link>
        </div>
      </div>
    </div>
  );
}
