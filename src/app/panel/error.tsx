"use client";
import Link from "next/link";
import { RotateCcw } from "lucide-react";

/** Beklenmeyen hata: kullanıcıya güvenli, ayrıntı sızdırmayan mesaj + tekrar dene. */
export default function PanelError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="frame mx-auto mt-10 max-w-xl p-8">
      <h1 className="font-display text-[52px] leading-[0.92]">Bu sayfa yüklenemedi</h1>
      <p className="mt-4 text-[16px] leading-relaxed text-muted">Beklenmeyen bir hata oluştu. Tekrar deneyin; sorun sürerse sistem yöneticisine başvurun.</p>
      {error.digest && <p className="mt-4 text-[14px] tabular-nums text-muted">Hata kodu: {error.digest}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button onClick={reset} className="btn-primary"><RotateCcw className="h-4 w-4" aria-hidden /> Tekrar dene</button>
        <Link href="/panel" className="btn-secondary">Panele dön</Link>
      </div>
    </div>
  );
}
