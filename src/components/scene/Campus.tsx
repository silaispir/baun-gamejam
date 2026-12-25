"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { drawCampus, inkFor, istanbulHour, skyCss } from "./campus-draw";

const FRAME = 45; // piksel sahne için ~22 kare/sn yeterli

/** Yalnızca görünürken ve sekme öndeyken çizer; hareketi azalt tercihinde tek kare. */
function useScene(ref: React.RefObject<HTMLCanvasElement | null>, frame: (tick: number, dt: number) => void) {
  const cb = useRef(frame);
  cb.current = frame;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0, last = 0, visible = true;
    const paint = () => cb.current(calm.matches ? 0 : performance.now(), 0);
    const loop = (t: number) => {
      if (t - last > FRAME) { cb.current(t, last ? Math.min(120, t - last) : 0); last = t; }
      raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      cancelAnimationFrame(raf); last = 0;
      if (visible && !document.hidden && !calm.matches) raf = requestAnimationFrame(loop); else paint();
    };
    const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync(); });
    const ro = new ResizeObserver(paint);
    io.observe(cv); ro.observe(cv);
    document.addEventListener("visibilitychange", sync); calm.addEventListener("change", sync);
    paint(); sync();
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", sync); calm.removeEventListener("change", sync); };
  }, [ref]);
}

/**
 * Kampüs şeridi: panel, giriş ve etkinlik başlıklarının zemini. Saat gerçek saattir (sunucudan `hour`).
 * Üstündeki yazı `--t` rengini kullanır: gündüz lacivert, gece beyaz.
 */
export function CampusStrip({ hour, roof, px = 3, className = "", children, label }: { hour: number; roof?: string; px?: number; className?: string; children?: ReactNode; label?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const from = useRef(0);
  useScene(cv, (tick) => {
    if (!cv.current) return;
    if (!from.current) from.current = performance.now();
    drawCampus(cv.current, { hour: hour + (performance.now() - from.current) / 36e5, px, tick, roof });
  });
  return (
    <section className={`campus-strip ${className}`} aria-label={label} aria-hidden={children ? undefined : true} style={{ ["--t" as string]: inkFor(hour), background: skyCss(hour) }}>
      <canvas ref={cv} aria-hidden />
      {children && <div className="campus-body">{children}</div>}
    </section>
  );
}

/** Jam'in saatleri: 48 saatlik plana göre; farklı süreli jam'lerde orantılanır. */
const MOMENTS: [number, string][] = [
  [0, "Tema açıklanıyor"], [1, "Takımlar fikir seçiyor"], [5, "İlk prototipler çalışıyor"], [10, "Akşam yemeği, ilk oynanış denemesi"],
  [15, "Gece vardiyası, laboratuvarlar dolu"], [21, "Kahvaltı ve mentor turu"], [26, "Çizimler ve sesler oyuna giriyor"],
  [33, "Son özellikler ekleniyor"], [39, "Hata avı"], [45, "Kesin sürümler yükleniyor"], [47.9, "Teslim kapandı"],
];
const START = 3, NIGHT = 14;

/** Ana sayfa sahnesi: jam'in başından sonuna sürülebilen, kendi kendine de ilerleyen kampüs. */
export function CampusHero({ startsAt, hours = 48, children }: { startsAt?: string; hours?: number; children: ReactNode }) {
  const root = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), range = useRef<HTMLInputElement>(null);
  const t = useRef(START), hold = useRef(0), auto = useRef(true);
  const [playing, setPlaying] = useState(true);
  const [view, setView] = useState(START);

  const base = startsAt ? new Date(startsAt) : null;
  const startHour = base ? istanbulHour(base) : 9;

  const paint = useCallback((tick: number) => {
    if (!cv.current) return;
    const hour = startHour + t.current;
    drawCampus(cv.current, { hour, px: window.innerWidth < 760 ? 3 : 4, tick, drift: t.current, party: t.current >= hours - 0.1 });
    const ink = inkFor(hour);
    root.current!.style.setProperty("--t", ink);
    document.documentElement.style.setProperty("--hero-t", ink);
  }, [startHour, hours]);

  useScene(cv, (tick, dt) => {
    if (auto.current && dt && performance.now() > hold.current) {
      if (t.current >= hours) t.current = 0;
      else {
        t.current = Math.min(hours, t.current + (dt / 1000) * 0.55 * (hours / 48));
        if (t.current >= hours) hold.current = performance.now() + 4000; // konfeti görünsün, sonra başa dön
      }
      if (range.current) range.current.value = String(t.current);
      setView(Math.floor(t.current * 6) / 6);
    }
    paint(tick);
  });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { auto.current = false; setPlaying(false); }
    // gece temasında sahne de gece başlar
    if (document.documentElement.classList.contains("dark")) { t.current = NIGHT * (hours / 48); setView(t.current); if (range.current) range.current.value = String(t.current); }
    paint(0);
    return () => { document.documentElement.style.removeProperty("--hero-t"); };
  }, [paint, hours]);

  const seek = (v: number) => { t.current = v; hold.current = performance.now() + 5000; setView(v); paint(performance.now()); };
  const toggle = () => { auto.current = !auto.current; hold.current = 0; setPlaying(auto.current); };

  const clock = clockText(base, startHour, view);
  const moment = MOMENTS.filter(([h]) => (h / 48) * hours <= view + 0.001).pop()![1];
  return (
    <section ref={root} className="campus-hero" data-hero style={{ ["--t" as string]: inkFor(startHour + START), background: skyCss(startHour + START) }}>
      <canvas ref={cv} aria-hidden />
      <div className="campus-copy">{children}</div>
      <div className="campus-clock" role="group" aria-label="Jam saati">
        <button type="button" onClick={toggle} className="campus-play" aria-label={playing ? "Zamanı durdur" : "Zamanı akıt"}>{playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}</button>
        <strong>{clock}</strong>
        <span className="campus-moment">{moment}</span>
        <input ref={range} type="range" min={0} max={hours} step={0.05} defaultValue={START} onChange={(e) => seek(+e.target.value)} aria-label="Jam'in hangi saati" aria-valuetext={`${clock}, ${moment}`} />
      </div>
    </section>
  );
}

function clockText(base: Date | null, startHour: number, t: number) {
  const min = Math.floor((((startHour + t) % 24) % 1) * 6 + 0.001) * 10, hh = String(Math.floor((startHour + t + 0.001) % 24)).padStart(2, "0");
  const day = base ? new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long" }).format(new Date(base.getTime() + t * 36e5)) : `${Math.floor((startHour + t) / 24) + 1}. gün`;
  return `${day} ${hh}.${String(min).padStart(2, "0")}`;
}
