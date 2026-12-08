"use client";
import { useActionState, useEffect, useState } from "react";
import { Loader2, QrCode, RefreshCw, TimerOff } from "lucide-react";
import { CopyButton, type FormAction } from "@/components/ui/client";

type QrData = { dataUrl: string; url: string; expiresAt: string };

/** Süreli yoklama QR paneli: üretir, kalan süreyi gösterir, yeniler. */
export function QrPanel({ action, eventId, sessionId }: { action: FormAction; eventId: string; sessionId: string }) {
  const [state, formAction, pending] = useActionState(action, null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const data = state?.ok ? (state.data as QrData | undefined) : undefined;
  const remaining = data && now ? Math.max(0, Date.parse(data.expiresAt) - now) : 0;
  const expired = !!data && now > 0 && remaining === 0;
  const mm = String(Math.floor(remaining / 60000)).padStart(2, "0");
  const ss = String(Math.floor((remaining / 1000) % 60)).padStart(2, "0");

  return (
    <div className="grid gap-5 md:grid-cols-[auto_1fr] md:items-start">
      <div className="relative mx-auto grid h-[260px] w-[260px] place-items-center overflow-hidden rounded-2xl border border-border bg-white">
        {data ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.dataUrl} alt="Yoklama QR kodu" width={260} height={260} className={expired ? "opacity-20 blur-sm" : ""} />
        ) : (
          <QrCode className="h-16 w-16 text-zinc-300" aria-hidden />
        )}
        {expired && <div className="absolute flex flex-col items-center gap-1 text-zinc-700"><TimerOff className="h-8 w-8" /><span className="text-sm font-semibold">Süre doldu</span></div>}
      </div>
      <div>
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="sessionId" value={sessionId} />
          <div>
            <label htmlFor="qr-minutes" className="label">Geçerlilik süresi</label>
            <select id="qr-minutes" name="minutes" defaultValue="5" className="input max-w-[200px]">
              {[1, 2, 3, 5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} dakika</option>)}
            </select>
          </div>
          <button type="submit" className="btn-primary" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : data ? <RefreshCw className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
            {data ? "Yenile (yeni kod üret)" : "QR kodu oluştur"}
          </button>
          {state && !state.ok && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        </form>
        {data && (
          <div className="mt-4 space-y-2 text-sm">
            <div className={expired ? "font-semibold text-danger" : "font-semibold text-success"} aria-live="polite">
              {expired ? "Bu kodun süresi doldu; yenileyin." : <>Kalan süre: <span className="font-display tabular-nums">{mm}:{ss}</span></>}
            </div>
            <div className="flex items-center gap-1 text-muted"><span className="truncate">{data.url}</span><CopyButton text={data.url} /></div>
            <p className="text-xs text-muted">Yenilediğinizde önceki kod hemen geçersiz olur. Katılımcılar QR’ı okutup giriş yaparak katılır; oturum başladıktan 15 dk sonrası “geç” sayılır.</p>
          </div>
        )}
        {!data && <p className="mt-4 text-sm text-muted">Kod yalnızca seçtiğiniz süre boyunca geçerlidir ve tek seferde bir kod aktif olur.</p>}
      </div>
    </div>
  );
}
