"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Camera, Check, Clock3, Code2, FileCode2, Hourglass, Layers, Lightbulb, Music2, Palette, Pause, Play, Sparkles, Sun, Type } from "lucide-react";

/**
 * "Jam stüdyosu": bir takımın 48 saatte fikirden oyuna gidişini anlatan canlı ürün tanıtımı.
 * Sahne üç aşamada dönüşür — kalemle eskiz → gri kutu prototip → bitmiş oyun — altta 48 saatlik zaman çizelgesi,
 * takım imleçleri, hiyerarşi ve özellik paneli saatle birlikte değişir. Zaman çizelgesi sürüklenebilir (klavye: ok tuşları).
 * Tüm içerik örnektir (örnek proje, örnek tema); gerçek kişi ya da etkinlik teması içermez.
 */

const CYCLE = 22000, HOLD = 2600;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

const HIERARCHY = [
  { at: 0.5, icon: Layers, name: "Sahne" },
  { at: 1.5, icon: Camera, name: "Kamera" },
  { at: 9, icon: Box, name: "Oyuncu" },
  { at: 11, icon: Box, name: "Platformlar (4)" },
  { at: 20, icon: FileCode2, name: "GeriSarma.cs" },
  { at: 27, icon: Clock3, name: "Saat Kulesi" },
  { at: 31, icon: Hourglass, name: "Kum Saatleri (12)" },
  { at: 36, icon: Sun, name: "Işık" },
  { at: 41, icon: Music2, name: "Müzik" },
  { at: 44, icon: Type, name: "Arayüz" },
];
const TRACKS = [
  { name: "Tasarım", icon: Lightbulb, clips: [[0, 7, "Fikir ve kurallar"], [7, 12, "Seviye taslağı"]] },
  { name: "Kod", icon: Code2, clips: [[9, 19, "Hareket, zıplama"], [19, 33, "Zaman geri sarma"], [40, 47, "Hata ayıklama"]] },
  { name: "Sanat", icon: Palette, clips: [[12, 27, "Karakter"], [27, 40, "Ortam ve ışık"]] },
  { name: "Ses", icon: Music2, clips: [[30, 43, "Müzik ve efektler"]] },
] as const;
const MILESTONES = [[0, "Tema açıklandı"], [18, "İlk oynanabilir"], [47, "Teslim"]] as const;
const TOASTS = [
  [1, "Tasarımcı", "ilk eskizleri ekledi"], [9, "Programcı", "prototip sahnesini kurdu"], [18, "Takım", "v1 · ilk oynanabilir sürüm"],
  [24, "Programcı", "zaman geri sarma çalışıyor"], [30, "Tasarımcı", "karakter animasyonları"], [41, "Ses", "müzik ve efektler eklendi"],
] as const;
const STAGES = ["Fikir", "Prototip", "Oyun"];

export function JamStudio({ projectName = "Saat Kulesi" }: { projectName?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const left = useRef<HTMLSpanElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const state = useRef({ p: 0, playing: true, hold: 0 });
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(true);

  // Saat → CSS değişkenleri (her karede yalnızca stil yazılır; React yalnızca saat başı yeniden çizer)
  const apply = (p: number) => {
    const el = root.current;
    if (!el) return;
    const h = p * 48;
    el.style.setProperty("--p", String(p));
    el.style.setProperty("--h", h.toFixed(3));
    el.style.setProperty("--sk", clamp(h / 8).toFixed(3));
    const w2 = clamp((h - 10) / 3), w3 = clamp((h - 28) / 3);
    el.style.setProperty("--w2", w2.toFixed(3));
    el.style.setProperty("--w3", w3.toFixed(3));
    el.style.setProperty("--scan2", w2 > 0 && w2 < 1 ? "1" : "0");
    el.style.setProperty("--scan3", w3 > 0 && w3 < 1 ? "1" : "0");
    const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    if (clock.current) clock.current.textContent = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    const rem = 48 - h, rh = Math.floor(rem), rm = Math.floor((rem - rh) * 60);
    if (left.current) left.current.textContent = `${String(rh).padStart(2, "0")}:${String(rm).padStart(2, "0")}`;
    if (range.current && document.activeElement !== range.current) range.current.value = String(Math.round(p * 480));
    setHour((prev) => (Math.floor(h) === prev ? prev : Math.floor(h)));
  };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const s = state.current;
    if (reduce) { s.playing = false; setPlaying(false); s.p = 1; }
    apply(s.p);

    let raf = 0, last = 0, visible = true;
    const frame = (t: number) => {
      const dt = Math.min(64, t - (last || t));
      last = t;
      if (s.playing) {
        if (s.p >= 1) { s.hold += dt; if (s.hold > HOLD) { s.hold = 0; s.p = 0; } }
        else s.p = Math.min(1, s.p + dt / CYCLE);
        apply(s.p);
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const sync = () => (visible && !document.hidden ? start() : stop());
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0.05 });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);

    // Kaydırınca hafif 3B eğimden düz görünüme
    let sraf = 0;
    const onScroll = () => {
      cancelAnimationFrame(sraf);
      sraf = requestAnimationFrame(() => {
        if (!tilt.current || reduce) return;
        const r = tilt.current.getBoundingClientRect();
        const k = clamp((window.innerHeight - r.top) / (window.innerHeight * 0.9));
        tilt.current.style.transform = `perspective(1800px) rotateX(${(1 - k) * 14}deg) scale(${0.94 + k * 0.06})`;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { stop(); io.disconnect(); document.removeEventListener("visibilitychange", sync); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(sraf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    const s = state.current;
    if (s.p >= 1) { s.p = 0; s.hold = 0; }
    s.playing = !s.playing; setPlaying(s.playing);
  };
  const scrub = (v: number) => { const s = state.current; s.playing = false; setPlaying(false); s.p = v / 480; s.hold = 0; apply(s.p); };

  const stage = hour < 12 ? 0 : hour < 30 ? 1 : 2;
  const toast = [...TOASTS].reverse().find(([at]) => hour >= at && hour < at + 4);
  const selected = stage === 0 ? "Sahne" : stage === 1 ? "Oyuncu" : "Kum Saatleri (12)";
  const done = hour >= 47;

  return (
    <div ref={tilt} className="studio-tilt">
      <div ref={root} className="studio relative overflow-hidden rounded-[18px] border border-white/10 bg-[#0d111c] text-slate-300 shadow-[0_50px_120px_-40px_rgb(15_23_42/0.55)]"
        role="region" aria-label={`Örnek proje "${projectName}": bir takımın 48 saatte fikirden oynanabilir oyuna gidişini gösteren tanıtım`}>
        {/* Başlık çubuğu */}
        <div className="flex h-11 items-center gap-3 border-b border-white/[0.07] bg-[#121726] px-4 text-[12px]">
          <div className="flex gap-1.5" aria-hidden><span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" /><span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" /></div>
          <span className="hidden truncate font-medium text-slate-200 sm:inline">{projectName}<span className="text-slate-500"> · örnek jam projesi</span></span>
          <div className="mx-auto flex items-center gap-1 rounded-lg bg-black/30 p-0.5" aria-hidden>
            {STAGES.map((s, i) => (
              <span key={s} className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors duration-500 ${i === stage ? "bg-white/10 text-white" : i < stage ? "text-slate-400" : "text-slate-600"}`}>
                {i < stage && <Check className="mr-1 inline h-3 w-3 text-emerald-400" />}{s}
              </span>
            ))}
          </div>
          <div className="hidden -space-x-1.5 md:flex" aria-hidden>
            {[["EK", "bg-sky-500"], ["BA", "bg-amber-500"], ["ZD", "bg-emerald-500"], ["MT", "bg-rose-500"]].map(([n, c]) => <span key={n} className={`grid h-6 w-6 place-items-center rounded-full border-2 border-[#121726] text-[9px] font-bold text-white ${c}`}>{n}</span>)}
          </div>
          <span className={`hidden items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium sm:inline-flex ${stage === 2 ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-slate-500"}`} aria-hidden>
            <Play className="h-3 w-3" /> {stage === 2 ? "Oynanıyor" : "Oynat"}
          </span>
        </div>

        <div className="grid md:grid-cols-[170px_1fr_200px] lg:grid-cols-[190px_1fr_220px]" aria-hidden>
          {/* Hiyerarşi */}
          <div className="hidden border-r border-white/[0.07] bg-[#0f1422] p-2.5 text-[12px] md:block">
            <div className="mb-2 px-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Hiyerarşi</div>
            <ul className="space-y-0.5">
              {HIERARCHY.filter((x) => hour >= x.at).map((x) => (
                <li key={x.name} className={`studio-item flex items-center gap-2 rounded-md px-1.5 py-1 ${x.name === selected ? "bg-[rgb(var(--brand)/0.25)] text-white" : ""}`}>
                  <x.icon className="h-3.5 w-3.5 shrink-0 text-slate-500" /><span className="truncate">{x.name}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Sahne görünümü */}
          <div className="relative aspect-[16/9] overflow-hidden bg-[#fbfaf5] md:aspect-auto md:min-h-[330px] lg:min-h-[360px]">
            <Scene collected={Math.max(0, Math.min(12, Math.round((hour - 30) * 0.7)))} />
            <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-md bg-black/55 px-2 py-1 text-[11px] font-medium text-white backdrop-blur">
              <span className={`h-1.5 w-1.5 rounded-full ${stage === 2 ? "bg-emerald-400" : stage === 1 ? "bg-sky-400" : "bg-amber-400"}`} />
              {stage === 0 ? "Eskiz" : stage === 1 ? "Gri kutu prototip" : "Oyun görünümü"}
            </div>
            {stage === 2 && <div className="absolute right-3 top-3 rounded-md bg-black/55 px-2 py-1 font-mono text-[10.5px] text-emerald-300 backdrop-blur">60 fps</div>}
            {toast && (
              <div key={toast[0]} className="studio-toast absolute bottom-3 left-3 flex max-w-[78%] items-center gap-2 rounded-lg bg-[#0d111c]/90 px-2.5 py-1.5 text-[11.5px] text-slate-200 shadow-xl backdrop-blur">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" /><span><b className="font-semibold text-white">{toast[1]}</b> {toast[2]}</span>
              </div>
            )}
            {done && (
              <div className="studio-done absolute inset-x-0 top-1/2 mx-auto flex w-fit -translate-y-1/2 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-semibold text-slate-900 shadow-2xl">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-white"><Check className="h-4 w-4" /></span> v3 jüriye teslim edildi
              </div>
            )}
            {/* Takım imleçleri */}
            <Cursor stage={stage} who="tasarim" label="Tasarımcı" color="#f59e0b" />
            <Cursor stage={stage} who="kod" label="Programcı" color="#38bdf8" />
          </div>

          {/* Özellikler paneli */}
          <div className="hidden border-l border-white/[0.07] bg-[#0f1422] p-3 text-[12px] md:block">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Özellikler</div>
            <div className="mb-3 flex items-center gap-2 font-medium text-white"><Box className="h-3.5 w-3.5 text-sky-400" />{hour >= 9 ? "Oyuncu" : "Sahne"}</div>
            <Prop k="Konum" v={hour >= 9 ? `${(120 + hour * 3).toFixed(0)}, 64` : "—"} />
            <Prop k="Hız" v={hour >= 9 ? (hour >= 20 ? "6,5" : "4,0") : "—"} hl={hour >= 20 && hour < 23} />
            <Prop k="Zıplama gücü" v={hour >= 9 ? (hour >= 16 ? "12" : "9") : "—"} hl={hour >= 16 && hour < 19} />
            <Prop k="Çift zıplama" v={hour >= 16 ? "Açık" : "Kapalı"} />
            <Prop k="Geri sarma" v={hour >= 20 ? "3,0 sn" : "—"} hl={hour >= 20 && hour < 23} />
            <Prop k="Görsel" v={hour >= 27 ? "fener.png" : "—"} hl={hour >= 27 && hour < 30} />
            <div className="mt-3 border-t border-white/[0.07] pt-3">
              <div className="mb-1.5 flex justify-between text-[11px] text-slate-500"><span>Toplanan</span><span className="font-mono text-slate-300">{Math.max(0, Math.min(12, Math.round((hour - 30) * 0.7)))} / 12</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-amber-400 transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(1, (hour - 30) / 17)) * 100}%` }} /></div>
            </div>
          </div>
        </div>

        {/* Zaman çizelgesi */}
        <div className="grid grid-cols-[112px_1fr] border-t border-white/[0.07] bg-[#121726] sm:grid-cols-[150px_1fr]">
          <div className="flex flex-col justify-center gap-2 border-r border-white/[0.07] px-3 py-3 sm:px-4">
            <div className="flex items-center gap-2">
              <button type="button" onClick={toggle} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-slate-900 transition-transform hover:scale-105 active:scale-95" aria-label={playing ? "Tanıtımı duraklat" : "Tanıtımı oynat"}>
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <div className="leading-none" aria-hidden>
                <div className="font-mono text-[17px] font-semibold tabular-nums text-white"><span ref={clock}>00:00</span></div>
                <div className="mt-1 font-mono text-[10px] text-slate-500">/ 48:00</div>
              </div>
            </div>
            <div className="hidden font-mono text-[10.5px] text-slate-500 sm:block" aria-hidden>Kalan <span ref={left} className="text-amber-300">48:00</span></div>
          </div>
          <div className="relative flex flex-col justify-center px-3 py-3 sm:block sm:px-4 sm:pb-2.5 sm:pt-2">
            <div className="relative hidden h-5 font-mono text-[9.5px] text-slate-500 sm:block" aria-hidden>
              {[6, 12, 24, 30, 36, 42].map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / 48) * 100}%` }}>{t}s</span>)}
            </div>
            <div className="relative space-y-1" aria-hidden>
              {TRACKS.map((tr) => (
                <div key={tr.name} className="relative hidden h-[18px] rounded bg-white/[0.03] sm:block">
                  {tr.clips.map(([a, b, label]) => (
                    <span key={label} className={`studio-clip clip-${tr.name}`} style={{ left: `${(a / 48) * 100}%`, width: `${((b - a) / 48) * 100}%`, ["--a" as string]: a, ["--len" as string]: b - a }}>
                      <span className="truncate px-1.5">{label}</span>
                    </span>
                  ))}
                </div>
              ))}
              <div className="relative h-[18px] rounded bg-white/[0.03] sm:hidden"><span className="studio-clip clip-Kod" style={{ left: 0, width: "100%", ["--a" as string]: 0, ["--len" as string]: 48 }} /></div>
              {MILESTONES.map(([t, label]) => (
                <span key={label} className="studio-flag" style={{ left: `${(t / 48) * 100}%` }} data-on={hour >= t ? "" : undefined}><span>{label}</span></span>
              ))}
              <span className="studio-playhead" />
            </div>
            <input ref={range} type="range" min={0} max={480} defaultValue={0} onChange={(e) => scrub(Number(e.target.value))}
              className="studio-range" aria-label="Jam zaman çizelgesi (saat)" aria-valuetext={`${hour}. saat · ${STAGES[stage]} aşaması`} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Prop({ k, v, hl }: { k: string; v: string; hl?: boolean }) {
  return (
    <div className={`flex items-center justify-between rounded-md px-1.5 py-1 transition-colors duration-500 ${hl ? "bg-amber-400/10" : ""}`}>
      <span className="text-slate-500">{k}</span><span className={`font-mono text-[11.5px] ${hl ? "text-amber-300" : "text-slate-200"}`}>{v}</span>
    </div>
  );
}

const CURSOR_POS: Record<string, [number, number][]> = {
  tasarim: [[28, 38], [60, 52], [74, 36]],
  kod: [[64, 70], [40, 74], [22, 58]],
};
function Cursor({ stage, who, label, color }: { stage: number; who: string; label: string; color: string }) {
  const [x, y] = CURSOR_POS[who][stage];
  return (
    <div className={`studio-cursor cur-${who}`} style={{ left: `${x}%`, top: `${y}%` }}>
      <svg viewBox="0 0 16 16" className="h-4 w-4 drop-shadow"><path d="M1 1 L14 7 L8 8.5 L5.5 15 Z" fill={color} stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" /></svg>
      <span className="ml-3 -mt-0.5 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-white shadow" style={{ background: color }}>{label}</span>
    </div>
  );
}

/** Üç katmanlı sahne: eskiz → gri kutu → bitmiş oyun. Geçişler soldan sağa "tarama" ile. */
function Scene({ collected }: { collected: number }) {
  const ink = { fill: "none", stroke: "#3f4654", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, pathLength: 1, className: "sk" };
  return (
    <>
      {/* 1 · Eskiz */}
      <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <rect width="640" height="360" fill="#fbfaf5" />
        {Array.from({ length: 11 }).map((_, i) => <line key={i} x1="0" x2="640" y1={30 + i * 30} y2={30 + i * 30} stroke="#e8e4da" strokeWidth="1" />)}
        <line x1="44" x2="44" y1="0" y2="360" stroke="#f1c4c4" strokeWidth="1" />
        <path {...ink} d="M20 302 Q 170 296 320 303 T 625 299" />
        <path {...ink} d="M92 247 L186 250 L184 263 L94 261 Z" />
        <path {...ink} d="M258 207 L354 204 L356 218 L259 220 Z" />
        <path {...ink} d="M420 170 L506 172 L505 185 L421 184 Z" />
        <path {...ink} d="M548 300 L547 116 L594 118 L596 301" />
        <path {...ink} d="M553 116 L571 92 L591 117" />
        <circle {...ink} cx="571" cy="150" r="15" />
        <path {...ink} d="M571 150 L571 140 M571 150 L579 154" />
        <circle {...ink} cx="64" cy="268" r="8" />
        <path {...ink} d="M64 276 L64 292 M64 292 L56 302 M64 292 L72 302 M64 282 L54 286 M64 282 L74 278" />
        <path {...ink} d="M76 262 Q 112 186 136 240" strokeDasharray="0.03 0.03" />
        <path {...ink} d="M128 232 L136 241 L139 229" />
        <path {...ink} d="M196 238 Q 228 168 270 200" strokeDasharray="0.03 0.03" />
        <path {...ink} d="M610 210 A 26 26 0 1 1 600 180" />
        <path {...ink} d="M600 180 L604 190 L594 188" />
        <g className="sk-note">
          <text x="150" y="176" fontSize="15" fill="#3f4654" fontStyle="italic">çift zıplama?</text>
          <text x="470" y="236" fontSize="15" fill="#3f4654" fontStyle="italic">zamanı geri sar ↺</text>
          <g transform="rotate(-4 90 70)"><rect x="60" y="40" width="150" height="58" rx="4" fill="#fde68a" /><text x="72" y="64" fontSize="13" fontWeight="600" fill="#713f12">Örnek tema</text><text x="72" y="84" fontSize="13" fill="#713f12">Zaman döngüsü</text></g>
          <g transform="rotate(3 330 70)"><rect x="268" y="44" width="138" height="54" rx="4" fill="#fbcfe8" /><text x="280" y="66" fontSize="13" fontWeight="600" fill="#831843">Hedef</text><text x="280" y="86" fontSize="13" fill="#831843">12 kum saati topla</text></g>
        </g>
      </svg>

      {/* 2 · Gri kutu prototip */}
      <div className="layer-grey absolute inset-0">
        <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <defs><pattern id="gbgrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0 H0 V20" fill="none" stroke="#3a4050" strokeWidth="1" /></pattern></defs>
          <rect width="640" height="360" fill="#2a2f3b" /><rect width="640" height="360" fill="url(#gbgrid)" />
          <rect x="0" y="300" width="640" height="60" fill="#4a5163" />
          <rect x="92" y="248" width="94" height="14" fill="#6b7386" /><rect x="420" y="172" width="86" height="14" fill="#6b7386" />
          <g className="gb-drag"><rect x="258" y="206" width="98" height="14" fill="#7c859a" /><rect x="254" y="202" width="106" height="22" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="4 3" />
            <path d="M307 213 H350" stroke="#ef4444" strokeWidth="2.5" /><path d="M350 213 l-7 -4 v8 z" fill="#ef4444" />
            <path d="M307 213 V174" stroke="#22c55e" strokeWidth="2.5" /><path d="M307 174 l-4 7 h8 z" fill="#22c55e" />
            <text x="258" y="240" fontSize="10.5" fill="#cbd5e1" fontFamily="monospace">Platform_02  98×14</text></g>
          <rect x="548" y="118" width="48" height="182" fill="#596074" /><circle cx="572" cy="150" r="13" fill="#7c859a" />
          <rect x="56" y="268" width="17" height="32" rx="8.5" fill="#a3acbf" /><rect x="53" y="265" width="23" height="38" rx="10" fill="none" stroke="#22c55e" strokeWidth="1" />
          <rect x="24" y="40" width="300" height="250" fill="none" stroke="#ffffff" strokeOpacity="0.25" strokeDasharray="6 5" />
          <text x="30" y="56" fontSize="10.5" fill="#94a3b8" fontFamily="monospace">Kamera</text>
          <path d="M74 260 Q 112 196 136 244" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 4" />
        </svg>
        <span className="scan" style={{ left: "calc(var(--w2) * 100%)", opacity: "var(--scan2)" }} />
      </div>

      {/* 3 · Bitmiş oyun (katmanlı vektör sahne) */}
      <div className="layer-final absolute inset-0">
        <FinalScene collected={collected} />
        <span className="scan" style={{ left: "calc(var(--w3) * 100%)", opacity: "var(--scan3)" }} />
      </div>
    </>
  );
}

/** Prototipteki yerleşimin bitmiş hâli: alacakaranlıkta saat kulesi, yüzen adalar, kum saatleri ve fenerli gezgin. */
const ISLANDS: [number, number, number][] = [[92, 248, 94], [258, 206, 98], [420, 172, 86]];
const GLASSES: [number, number][] = [[139, 224], [307, 182], [463, 148], [214, 270], [372, 270]];
function island(x: number, y: number, w: number) {
  return `M${x} ${y + 5} Q${x} ${y} ${x + 6} ${y} H${x + w - 6} Q${x + w} ${y} ${x + w} ${y + 5} L${x + w - 10} ${y + 16} Q${x + w * 0.62} ${y + 30} ${x + w * 0.5} ${y + 40} Q${x + w * 0.38} ${y + 30} ${x + 10} ${y + 16} Z`;
}
function FinalScene({ collected }: { collected: number }) {
  return (
    <svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <defs>
        <linearGradient id="fsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d0f2e" /><stop offset="0.45" stopColor="#2a2265" /><stop offset="0.72" stopColor="#7a3f7e" /><stop offset="1" stopColor="#f4a06e" /></linearGradient>
        <radialGradient id="fsun"><stop offset="0" stopColor="#ffd9a6" stopOpacity="0.95" /><stop offset="0.35" stopColor="#ffb07a" stopOpacity="0.45" /><stop offset="1" stopColor="#ffb07a" stopOpacity="0" /></radialGradient>
        <radialGradient id="fglow"><stop offset="0" stopColor="#fde68a" stopOpacity="0.95" /><stop offset="1" stopColor="#fde68a" stopOpacity="0" /></radialGradient>
        <linearGradient id="frock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a2d6e" /><stop offset="1" stopColor="#140f2e" /></linearGradient>
        <linearGradient id="fray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe2b8" stopOpacity="0" /><stop offset="1" stopColor="#ffe2b8" stopOpacity="0.16" /></linearGradient>
        <radialGradient id="fvig" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.45" /></radialGradient>
      </defs>
      <rect width="640" height="360" fill="url(#fsky)" />
      {[[40, 34], [120, 80], [205, 26], [300, 58], [356, 18], [470, 40], [530, 90], [610, 22], [80, 120], [250, 104]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.1 : 1.7} fill="#fff" className="f-star" style={{ animationDelay: `${i * 0.37}s` }} />)}
      {/* Güneş ve ışık hüzmeleri */}
      <g className="f-rays" opacity="0.9">{[-38, -18, 0, 18, 38].map((r) => <path key={r} d="M392 262 L372 -20 L412 -20 Z" fill="url(#fray)" transform={`rotate(${r} 392 262)`} />)}</g>
      <circle cx="392" cy="262" r="140" fill="url(#fsun)" />
      <circle cx="392" cy="262" r="34" fill="#ffd6a0" />
      {/* Bulutlar */}
      <g className="f-cloud" fill="#fff" opacity="0.1"><ellipse cx="120" cy="70" rx="60" ry="9" /><ellipse cx="150" cy="62" rx="34" ry="8" /><ellipse cx="460" cy="110" rx="70" ry="8" /><ellipse cx="500" cy="103" rx="30" ry="7" /></g>
      {/* Uzak dağlar, orta orman, yakın tepeler */}
      <path d="M0 250 L60 200 L110 228 L170 170 L230 222 L290 190 L350 236 L420 196 L470 226 L540 178 L600 214 L640 196 V360 H0 Z" fill="#5c3f88" opacity="0.75" />
      <path d="M0 276 Q 80 236 160 262 T 320 256 T 480 250 T 640 262 V360 H0 Z" fill="#3a2b69" />
      <g fill="#2c215a">{[24, 52, 196, 228, 250, 520, 556, 590].map((x, i) => <path key={x} d={`M${x} ${262 - (i % 3) * 8 - 26} l11 ${30 + (i % 3) * 8} h-22 z`} />)}</g>
      <path d="M0 300 Q 120 270 240 292 T 470 286 T 640 296 V360 H0 Z" fill="#221a48" />
      <rect x="0" y="300" width="640" height="60" fill="#150f30" />
      <path d="M0 300.5 H640" stroke="#ffb98a" strokeOpacity="0.55" />
      {[30, 170, 330, 450, 600].map((x) => <path key={x} d={`M${x} 300 q2 -7 4 0 q2 -9 4 0 q2 -6 4 0`} fill="#2e245e" />)}
      {/* Saat kulesi */}
      <g>
        <rect x="546" y="108" width="52" height="194" fill="#1a1438" />
        {[130, 158, 186, 214, 242, 270].map((y) => <path key={y} d={`M546 ${y} H598`} stroke="#2a2256" />)}
        <path d="M540 110 L572 72 L604 110 Z" fill="#1a1438" /><path d="M572 72 V52" stroke="#1a1438" strokeWidth="2" />
        <path d="M573 53 h16 l-4 5 l4 5 h-16 z" fill="rgb(var(--accent))" className="f-flag" />
        <circle cx="572" cy="150" r="26" fill="url(#fglow)" opacity="0.8" /><circle cx="572" cy="150" r="15" fill="#fde68a" stroke="#1a1438" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <circle key={i} cx={572 + Math.cos(a) * 11} cy={150 + Math.sin(a) * 11} r="0.9" fill="#1a1438" />; })}
        <line x1="572" y1="150" x2="572" y2="141" stroke="#1a1438" strokeWidth="2" strokeLinecap="round" className="f-hand-m" />
        <line x1="572" y1="150" x2="578" y2="153" stroke="#1a1438" strokeWidth="2" strokeLinecap="round" className="f-hand-h" />
        {[[556, 196], [580, 196], [556, 236], [580, 236]].map(([x, y], i) => <rect key={i} x={x} y={y} width="10" height="16" rx="5" fill="#fbbf24" opacity={i === 3 ? 0.35 : 0.85} className={i === 1 ? "f-win" : ""} />)}
        <rect x="562" y="276" width="20" height="26" rx="10" fill="#0d0a22" />
      </g>
      {/* Yüzen adalar */}
      {ISLANDS.map(([x, y, w], i) => (
        <g key={i} className={i === 1 ? "f-float" : ""}>
          <path d={island(x, y, w)} fill="url(#frock)" />
          <path d={`M${x + 18} ${y + 14} v12 M${x + w - 24} ${y + 14} v9 M${x + w * 0.5} ${y + 38} v8`} stroke="#140f2e" strokeWidth="2" strokeLinecap="round" />
          <rect x={x} y={y - 1} width={w} height="6" rx="3" fill="#4b3a8a" />
          <path d={`M${x + 4} ${y - 0.5} H${x + w - 4}`} stroke="#ffc896" strokeOpacity="0.8" strokeLinecap="round" />
        </g>
      ))}
      {/* Kum saatleri */}
      {GLASSES.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}><g className="f-bob" style={{ animationDelay: `${i * 0.35}s` }}>
          <circle r="15" fill="url(#fglow)" opacity="0.55" />
          <path d="M-5 -8 H5 L0.9 0 L5 8 H-5 L-0.9 0 Z" fill="#ffffff" fillOpacity="0.16" stroke="#fde68a" strokeWidth="1" strokeLinejoin="round" />
          <path d="M-3 -6 H3 L0 -1.5 Z M-4 7 H4 L0 3 Z" fill="#fbbf24" />
          <path d="M-6.5 -8.5 H6.5 M-6.5 8.5 H6.5" stroke="#fff3d1" strokeWidth="2" strokeLinecap="round" />
          <circle cx="7" cy="-9" r="1.2" fill="#fff" className="f-spark" style={{ animationDelay: `${i * 0.5}s` }} />
        </g></g>
      ))}
      {/* Ateş böcekleri */}
      {[[60, 230], [200, 160], [330, 240], [470, 210], [520, 270], [250, 280]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#fde68a" className="f-fly" style={{ animationDelay: `${i * 0.8}s` }} />)}
      {/* Gezgin */}
      <g className="f-hero">
        <ellipse cx="0" cy="1" rx="10" ry="2.5" fill="#000" opacity="0.35" className="f-shadow" />
        <g className="f-hero-body">
          <path d="M-7 -6 Q -18 -10 -24 -4 Q -18 -2 -8 -1 Z" fill="rgb(var(--accent))" className="f-cape" />
          <path d="M-8 0 Q -9 -19 0 -27 Q 9 -19 8 0 Q 4 -2 0 0 Q -4 -2 -8 0 Z" fill="#ebe7fb" />
          <path d="M-4.5 -23 Q 0 -29 4.5 -23 L3.6 -16 Q 0 -14 -3.6 -16 Z" fill="#17122f" />
          <circle cx="-1.6" cy="-19.5" r="1" fill="#7dd3fc" /><circle cx="1.8" cy="-19.5" r="1" fill="#7dd3fc" />
          <path d="M5 -12 L13 -20" stroke="#cbd5e1" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="13" cy="-17" r="9" fill="url(#fglow)" opacity="0.9" /><rect x="11" y="-19.5" width="4" height="5" rx="1.2" fill="#fde68a" />
        </g>
      </g>
      <rect width="640" height="360" fill="url(#fvig)" />
      {/* Oyun arayüzü */}
      <g transform="translate(227 42)">
        <rect width="118" height="28" rx="9" fill="#0b0a1f" opacity="0.55" />
        <path d="M14 8 H22 L18.7 14 L22 20 H14 L17.3 14 Z" fill="#fbbf24" />
        <text x="30" y="18.5" fontSize="12" fontWeight="600" fill="#fff" style={{ fontFamily: "var(--font-sans)" }}>Kum saati {collected}/12</text>
      </g>
      <g transform="translate(353 42)"><rect width="58" height="28" rx="9" fill="#0b0a1f" opacity="0.55" />{[0, 1, 2].map((i) => <path key={i} transform={`translate(${12 + i * 16} 14)`} d="M0 3.5 L-5 -1 A2.8 2.8 0 0 1 0 -3.6 A2.8 2.8 0 0 1 5 -1 Z" fill={i < 2 ? "#fb7185" : "#ffffff40"} />)}</g>
    </svg>
  );
}
