"use client";
import { useRef, useState } from "react";
import { Maximize2, Play, RotateCcw } from "lucide-react";

/**
 * Güvenli HTML5 oyun oynatıcı. iframe `sandbox="allow-scripts allow-pointer-lock"` ile yüklenir;
 * `allow-same-origin` YOKTUR → opak origin: ana sitenin çerez/DOM/depolamasına erişemez.
 * Oyun yalnızca kullanıcı "Oyna"ya bastığında yüklenir (otomatik çalışmaz).
 */
export function GamePlayer({ src, title }: { src: string; title: string }) {
  const [started, setStarted] = useState(false);
  const [key, setKey] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-black">
      <div className="relative aspect-video w-full">
        {started ? (
          <iframe
            key={key}
            ref={frame}
            src={src}
            title={`${title} — oyun`}
            sandbox="allow-scripts allow-pointer-lock"
            allow="fullscreen; autoplay; gamepad"
            referrerPolicy="no-referrer"
            loading="lazy"
            className="absolute inset-0 h-full w-full border-0 bg-black"
          />
        ) : (
          <button type="button" onClick={() => setStarted(true)} className="absolute inset-0 grid place-items-center bg-gradient-to-br from-brand/40 to-black text-white transition hover:from-brand/55" aria-label={`${title} oyununu başlat`}>
            <span className="flex flex-col items-center gap-3">
              <span className="grid h-16 w-16 place-items-center rounded-full bg-white/15 backdrop-blur"><Play className="h-7 w-7" /></span>
              <span className="text-sm font-semibold">Tarayıcıda oyna</span>
            </span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-surface px-3 py-2">
        <span className="text-xs text-muted">Oyun yalıtılmış (sandbox) çerçevede çalışır; hesabınıza erişemez.</span>
        <div className="flex gap-2">
          {started && (
            <button type="button" className="btn-secondary btn-sm" onClick={() => setKey((k) => k + 1)}><RotateCcw className="h-3.5 w-3.5" /> Yeniden başlat</button>
          )}
          <button type="button" className="btn-secondary btn-sm" disabled={!started} onClick={() => frame.current?.requestFullscreen?.().catch(() => {})}>
            <Maximize2 className="h-3.5 w-3.5" /> Tam ekran
          </button>
        </div>
      </div>
    </div>
  );
}
