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
    <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
      <div className="pop-in relative mx-auto grid aspect-square w-full max-w-[260px] place-items-center overflow-hidden rounded-[22px] border-[3px] border-[rgb(var(--coral))] bg-white shadow-[0_24px_50px_-24px_rgb(var(--coral)/0.7)]">
        {data ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.dataUrl} alt="Yoklama QR kodu" width={260} height={260} className={expired ? "opacity-20 blur-sm" : ""} />
        ) : (
          <QrCode className="h-16 w-16 text-zinc-300" aria-hidden />
        )}
        {expired && <div className="absolute flex flex-col items-center gap-1 text-zinc-700"><TimerOff className="h-8 w-8" /><span className="text-sm font-semibold">Süre doldu</span></div>}
      </div>
      <div className="min-w-0">
        {data && (
          <div className="mb-5" aria-live="polite">
            {expired ? (
              <p className="inline-flex items-center gap-2 font-display text-xl font-semibold"><TimerOff className="h-5 w-5 text-[rgb(var(--coral))]" aria-hidden /> Bu kodun süresi doldu; yenileyin.</p>
            ) : (
              <>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/60">Kalan süre:</p>
                <p className="big-num mt-1 text-[56px] text-[rgb(var(--coral))] sm:text-[72px]">{mm}:{ss}</p>
              </>
            )}
          </div>
        )}
        <form action={formAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="sessionId" value={sessionId} />
          <div>
            <label htmlFor="qr-minutes" className="label !text-white/85">Geçerlilik süresi</label>
            <select id="qr-minutes" name="minutes" defaultValue="5" className="input w-[160px]">
              {[1, 2, 3, 5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} dakika</option>)}
            </select>
          </div>
          <button type="submit" className="btn rounded-full bg-[rgb(var(--coral))] px-5 text-[rgb(var(--mark-ink))] hover:brightness-105" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : data ? <RefreshCw className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
            {data ? "Yenile (yeni kod üret)" : "QR kodu oluştur"}
          </button>
          {state && !state.ok && <p role="alert" className="w-full rounded-xl bg-surface px-3 py-2 text-sm text-danger">{state.error}</p>}
        </form>
        {data && (
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex items-center gap-1 text-white/70 [&_button]:text-white/80"><span className="truncate">{data.url}</span><CopyButton text={data.url} /></div>
            <p className="text-xs leading-relaxed text-white/55">Yenilediğinizde önceki kod hemen geçersiz olur. Katılımcılar QR’ı okutup giriş yaparak katılır; oturum başladıktan 15 dk sonrası “geç” sayılır.</p>
          </div>
        )}
        {!data && <p className="mt-4 text-sm leading-relaxed text-white/60">Kod yalnızca seçtiğiniz süre boyunca geçerlidir ve tek seferde bir kod aktif olur.</p>}
      </div>
    </div>
  );
}
