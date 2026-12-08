"use client";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

/** Beklenmeyen hata: kullanıcıya güvenli, ayrıntı sızdırmayan mesaj + tekrar dene. */
export default function PanelError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <span className="mx-auto grid h-11 w-11 place-items-center rounded-lg border border-danger/25 bg-danger/[0.06] text-danger"><AlertTriangle className="h-5 w-5" /></span>
      <h1 className="mt-4 text-xl font-semibold">Bu sayfa yüklenemedi</h1>
      <p className="mt-2 text-sm text-muted">Beklenmeyen bir hata oluştu. Tekrar deneyin; sorun sürerse sistem yöneticisine başvurun.</p>
      {error.digest && <p className="mt-3 font-mono text-[11px] text-muted">Hata kodu: {error.digest}</p>}
      <div className="mt-6 flex justify-center gap-2">
        <button onClick={reset} className="btn-ink btn-sm"><RotateCcw className="h-3.5 w-3.5" /> Tekrar dene</button>
        <Link href="/panel" className="btn-secondary btn-sm">Panele dön</Link>
      </div>
    </div>
  );
}
