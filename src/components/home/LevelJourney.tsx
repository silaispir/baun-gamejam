"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronsDown, FileCheck2, Flag, Lock, QrCode, ScrollText, Sparkles, Timer, Trophy, Users } from "lucide-react";
import { BIT, spritePaths } from "./pixel";
import { Reveal } from "./motion";

export type JourneyStep = { title: string; text: string; points: string[]; when?: string };

/** Harita düğümleri (viewBox 640x440) ve aralarındaki yollar. */
const NODES: [number, number][] = [[92, 360], [282, 318], [470, 206], [300, 150], [508, 70]];
const SEGS = [
  "M92 360 C 150 400, 226 350, 282 318",
  "M282 318 C 350 280, 440 300, 470 206",
  "M470 206 C 500 140, 380 116, 300 150",
  "M300 150 C 230 176, 360 40, 508 70",
];
const ICONS = [FileCheck2, Users, QrCode, Timer, Trophy];

/**
 * Süreç bölümü: geniş ekranda sabitlenen (sticky) bir seviye haritası. Sayfa kaydırıldıkça maskot Bit yol boyunca
 * seviyeden seviyeye yürür, yol çizilir, jetonlar toplanır ve soldaki açıklama değişir.
 * Küçük ekranda ve "hareketi azalt" tercihinde sade, dikey bir zaman çizelgesine döner.
 */
export function LevelJourney({ steps, current, eventName }: { steps: JourneyStep[]; current: number; eventName?: string }) {
  const sec = useRef<HTMLElement>(null);
  const bit = useRef<SVGGElement>(null);
  const trail = useRef<(SVGPathElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [coins, setCoins] = useState(0);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    const on = () => setPinned(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (!pinned) return;
    const el = sec.current, g = bit.current;
    if (!el || !g) return;
    const paths = trail.current.filter(Boolean) as SVGPathElement[];
    const lens = paths.map((p) => p.getTotalLength());
    paths.forEach((p, i) => { p.style.strokeDasharray = `${lens[i]}`; p.style.strokeDashoffset = `${lens[i]}`; });
    let raf = 0, lastX: number = NODES[0][0], face = 1, lastA = -1, lastC = -1;
    const n = NODES.length;
    const update = () => {
      const r = el.getBoundingClientRect();
      const top = parseFloat(getComputedStyle(el).getPropertyValue("--pin-top")) || 96;
      const total = r.height - (window.innerHeight - top);
      const prog = Math.max(0, Math.min(1, (top - r.top) / Math.max(1, total)));
      const s = prog * (n - 1);
      const i = Math.min(n - 2, Math.floor(s));
      const u = s - i;
      const w = s >= n - 1 ? 1 : u < 0.4 ? 0 : easeInOut((u - 0.4) / 0.6);
      paths.forEach((p, j) => { p.style.strokeDashoffset = `${j < i ? 0 : j === i ? lens[j] * (1 - w) : lens[j]}`; });
      let x: number, y: number;
      if (s >= n - 1) { [x, y] = NODES[n - 1]; }
      else if (w === 0) { [x, y] = NODES[i]; }
      else { const pt = paths[i].getPointAtLength(lens[i] * w); x = pt.x; y = pt.y - Math.abs(Math.sin(w * Math.PI * 5)) * 7; }
      if (Math.abs(x - lastX) > 0.4) face = x > lastX ? 1 : -1;
      lastX = x;
      g.setAttribute("transform", `translate(${x - (face > 0 ? 15 : -15)} ${y - 44}) scale(${face * 3} 3)`);
      const a = s >= n - 1 ? n - 1 : w > 0.55 ? i + 1 : i;
      const c = i + (w > 0.5 || s >= n - 1 ? 1 : 0);
      if (a !== lastA) { lastA = a; setActive(a); }
      if (c !== lastC) { lastC = c; setCoins(c); }
    };
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", on, { passive: true }); window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, [pinned]);

  const goTo = (i: number) => {
    const el = sec.current;
    if (!el) return;
    const top = parseFloat(getComputedStyle(el).getPropertyValue("--pin-top")) || 96;
    const total = el.offsetHeight - (window.innerHeight - top);
    const y = el.getBoundingClientRect().top + window.scrollY - top + (total * i) / (NODES.length - 1) + 2;
    window.scrollTo({ top: y, behavior: "smooth" });
  };

  const s = steps[active];
  return (
    <div id="surec" className="scroll-mt-24">
      <section className="journey-list mx-auto max-w-7xl px-4 pt-24 sm:px-6 lg:hidden">
        <Head eventName={eventName} current={current} />
        <ol className="relative mt-10 space-y-4 before:absolute before:bottom-6 before:left-[19px] before:top-6 before:w-px before:bg-border">
          {steps.map((s, i) => {
            const Icon = ICONS[i];
            const state = current < 0 ? "next" : i < current ? "done" : i === current ? "now" : "next";
            return (
              <Reveal as="li" key={s.title} delay={i * 60} className="relative flex gap-4">
                <span className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${state === "now" ? "ping border-brand bg-brand text-brand-fg" : state === "done" ? "border-fg bg-fg text-bg" : "border-border bg-surface text-muted"}`}>
                  {state === "done" ? <Check className="h-4 w-4" aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />}
                </span>
                <div className="card flex-1 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-pixel text-[11px] uppercase tracking-[0.14em] text-muted">Seviye {i + 1}</span>
                    {state === "now" && <span className="rounded-md bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">Şu an bu seviyede</span>}
                    {s.when && <span className="ml-auto font-mono text-xs text-muted">{s.when}</span>}
                  </div>
                  <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.text}</p>
                  <ul className="mt-3 space-y-1.5">{s.points.map((p) => <li key={p} className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />{p}</li>)}</ul>
                </div>
              </Reveal>
            );
          })}
        </ol>
      </section>
    <section ref={sec} className="journey relative hidden lg:block" style={{ height: `${steps.length * 90}vh` }} aria-label="Süreç seviye haritası">
      <div className="sticky top-[var(--pin-top)] flex h-[calc(100vh-var(--pin-top))] items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <Head eventName={eventName} current={current} />
            <div key={active} className="journey-in mt-10" aria-live="polite">
              <div className="flex items-center gap-3">
                <span className="font-pixel text-[13px] uppercase tracking-[0.16em] text-brand">Seviye {active + 1}</span>
                <span className="h-px flex-1 bg-border" />
                {s.when && <span className="font-mono text-xs text-muted">{s.when}</span>}
              </div>
              <h3 className="mt-4 font-display text-[44px] font-semibold leading-[1.02] tracking-tight">{s.title}</h3>
              <p className="mt-4 max-w-md text-[16px] leading-relaxed text-muted">{s.text}</p>
              <ul className="mt-6 space-y-2.5">
                {s.points.map((p, i) => (
                  <li key={p} className="journey-point flex items-center gap-3 text-[15px]" style={{ animationDelay: `${120 + i * 80}ms` }}>
                    <span className="grid h-6 w-6 place-items-center rounded-md bg-success/10 text-success"><Check className="h-3.5 w-3.5" aria-hidden /></span>{p}
                  </li>
                ))}
              </ul>
              {active === current && <p className="mt-6 inline-flex items-center gap-2 rounded-lg border border-brand/30 bg-brand/[0.06] px-3 py-1.5 text-sm font-medium text-brand"><Flag className="h-4 w-4" aria-hidden /> {eventName} şu an bu seviyede</p>}
            </div>
            <nav className="mt-10 flex gap-1.5" aria-label="Seviyeler">
              {steps.map((st, i) => (
                <button key={st.title} type="button" onClick={() => goTo(i)} aria-current={i === active ? "step" : undefined}
                  className={`journey-dot group relative h-1.5 rounded-full transition-all duration-500 ${i === active ? "w-12 bg-brand" : i < active ? "w-6 bg-fg/50" : "w-6 bg-border hover:bg-fg/30"}`}>
                  <span className="sr-only">Seviye {i + 1}: {st.title}</span>
                </button>
              ))}
            </nav>
          </div>

          <div className="journey-map relative aspect-[640/440] w-full overflow-hidden rounded-[22px] border border-white/10 bg-[#0b1022] shadow-[0_40px_80px_-40px_rgb(15_23_42/0.6)]">
            <svg viewBox="0 0 640 440" className="absolute inset-0 h-full w-full" shapeRendering="geometricPrecision" aria-hidden>
              <defs>
                <pattern id="jgrid" width="20" height="20" patternUnits="userSpaceOnUse"><rect x="9" y="9" width="2" height="2" fill="#ffffff" opacity="0.06" /></pattern>
                <linearGradient id="jtrail" x1="0" x2="1" y1="1" y2="0"><stop offset="0" stopColor="rgb(var(--brand))" /><stop offset="1" stopColor="rgb(var(--accent))" /></linearGradient>
                <radialGradient id="jglow"><stop offset="0" stopColor="rgb(var(--brand))" stopOpacity="0.55" /><stop offset="1" stopColor="rgb(var(--brand))" stopOpacity="0" /></radialGradient>
              </defs>
              <rect width="640" height="440" fill="url(#jgrid)" />
              <Deco />
              {SEGS.map((d) => <path key={d} d={d} fill="none" stroke="#ffffff" strokeOpacity="0.12" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 12" />)}
              {SEGS.map((d, i) => <path key={`t${i}`} ref={(p) => { trail.current[i] = p; }} d={d} fill="none" stroke="url(#jtrail)" strokeWidth="6" strokeLinecap="round" />)}
              {SEGS.map((d, i) => <MidCoin key={`c${i}`} d={d} taken={coins > i} />)}
              {NODES.map(([x, y], i) => {
                const Icon = ICONS[i];
                const reached = i <= active;
                const now = i === current;
                return (
                  <g key={i} className="journey-node" data-on={reached ? "" : undefined}>
                    {i === active && <circle cx={x} cy={y} r="58" fill="url(#jglow)" className="journey-glow" />}
                    <rect x={x - 26} y={y - 22} width="52" height="44" rx="12" fill={reached ? "rgb(var(--brand))" : "#161c36"} stroke={reached ? "rgb(255 255 255 / 0.35)" : "rgb(255 255 255 / 0.12)"} strokeWidth="1.5" style={{ transition: "fill 500ms" }} />
                    <rect x={x - 26} y={y + 16} width="52" height="6" rx="3" fill="#000" opacity="0.25" />
                    <foreignObject x={x - 12} y={y - 12} width="24" height="24">
                      <div className={`grid h-6 w-6 place-items-center ${reached ? "text-white" : "text-white/35"}`}>{reached ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}</div>
                    </foreignObject>
                    <text x={x} y={y + 44} textAnchor="middle" className="font-pixel" fontSize="12" fill={reached ? "#e2e8f0" : "#64748b"}>{i + 1}. {steps[i].title}</text>
                    {now && (
                      <g transform={`translate(${x + 18} ${y - 52})`}>
                        <rect x="0" y="0" width="2" height="30" fill="#e2e8f0" />
                        <path d="M2 0 h34 l-7 7 l7 7 h-34 z" fill="rgb(var(--accent))" className="journey-flag" />
                        <text x="6" y="10.5" fontSize="8.5" className="font-pixel" fill="#fff">ŞU AN</text>
                      </g>
                    )}
                  </g>
                );
              })}
              <g ref={bit} transform={`translate(${NODES[0][0] - 15} ${NODES[0][1] - 44}) scale(3 3)`}>
                <BitSprite />
              </g>
            </svg>
            <div className="absolute left-4 top-4 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1.5 font-pixel text-[11px] text-white/80 backdrop-blur">
              <span className="hud-coin" aria-hidden /> {coins} / {SEGS.length}
            </div>
            <div className="absolute right-4 top-4 flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[11px] text-white/70 backdrop-blur"><ChevronsDown className="h-3.5 w-3.5 animate-bounce" aria-hidden /> Kaydırdıkça ilerle</div>
            <div key={`m${active}`} className="journey-mock absolute bottom-4 right-4 w-[min(280px,44%)]"><Mock i={active} /></div>
          </div>
        </div>
      </div>
    </section>
    </div>
  );
}

function Head({ eventName, current }: { eventName?: string; current: number }) {
  return (
    <div>
      <div className="eyebrow flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />Süreç</div>
      <h2 className="mt-3 text-3xl font-semibold sm:text-[40px] sm:leading-[1.08]">Başvurudan belgeye<br className="hidden lg:block" /> beş seviye</h2>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">
        {eventName && current >= 0 ? `${eventName} şu an ${Math.min(current, 4) + 1}. seviyede. ` : ""}Her seviye rol bazlı yetkiyle yönetilir; herkes yalnızca kendi ekranlarını görür.
      </p>
    </div>
  );
}

function BitSprite() {
  const fill: Record<string, string> = { "1": "rgb(var(--brand-sprite, 129 140 248))", "2": "#0b1120", "3": "rgb(var(--accent))", "4": "#67e8f9", "5": "rgb(var(--accent))", "6": "#0b1120" };
  return (
    <g className="journey-bit" shapeRendering="crispEdges">
      {spritePaths(BIT.idle, fill).map((p) => <path key={p.fill} d={p.d} fill={p.fill} />)}
    </g>
  );
}

function MidCoin({ d, taken }: { d: string; taken: boolean }) {
  const ref = useRef<SVGGElement>(null);
  const [pt, setPt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    const q = p.getPointAtLength(p.getTotalLength() / 2);
    setPt({ x: q.x, y: q.y - 22 });
  }, [d]);
  if (!pt) return null;
  return (
    <g ref={ref} transform={`translate(${pt.x} ${pt.y})`} className="journey-coin" data-taken={taken ? "" : undefined}>
      <g className="journey-coin-inner">
        <circle r="8" fill="#b45309" /><circle r="6" fill="#fbbf24" /><rect x="-1" y="-4" width="2" height="8" fill="#fff7cc" opacity="0.8" />
      </g>
      <text y="-12" textAnchor="middle" fontSize="10" className="font-pixel journey-plus" fill="#fde68a">+1</text>
    </g>
  );
}

function Deco() {
  // Haritayı süsleyen sakin piksel öğeler: ağaçlar, kayalar, yıldızlar
  const trees = [[40, 250], [160, 210], [560, 330], [600, 200], [380, 400], [200, 80], [420, 60]];
  return (
    <g opacity="0.9">
      {trees.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`} shapeRendering="crispEdges">
          <rect x="-2" y="6" width="4" height="8" fill="#1e2547" />
          <rect x="-9" y="-6" width="18" height="12" fill="#1b2a4f" /><rect x="-6" y="-10" width="12" height="4" fill="#1b2a4f" /><rect x="-5" y="-6" width="6" height="4" fill="#243766" />
        </g>
      ))}
      {[[110, 70], [250, 40], [590, 120], [40, 150], [520, 400], [620, 40]].map(([x, y], i) => <rect key={`s${i}`} x={x} y={y} width="3" height="3" fill="#c7d2fe" className="journey-star" style={{ animationDelay: `${i * 0.7}s` }} />)}
    </g>
  );
}

function easeInOut(x: number) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }

/** Her seviyenin küçük arayüz önizlemesi (örnek veriler, gerçek kişi bilgisi içermez). */
function Mock({ i }: { i: number }) {
  const box = "rounded-xl border border-white/10 bg-[#111833]/90 p-3.5 text-[12px] text-slate-200 shadow-2xl backdrop-blur";
  const bar = (label: string, v: number, max: number, d: number) => (
    <div key={label}>
      <div className="flex justify-between text-[11px] text-slate-400"><span>{label}</span><span className="tabular-nums text-slate-200">{v}/{max}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="mock-bar h-full rounded-full bg-[rgb(var(--brand-sprite,129_140_248))]" style={{ width: `${(v / max) * 100}%`, animationDelay: `${d}ms` }} /></div>
    </div>
  );
  if (i === 0) return (
    <div className={box}>
      <div className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-emerald-400" /><span className="font-medium">transkript.pdf okundu</span></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-white/5 p-2"><div className="text-[10px] uppercase tracking-wide text-slate-400">Sınıf</div><div className="text-lg font-semibold">3</div></div>
        <div className="rounded-lg bg-white/5 p-2"><div className="text-[10px] uppercase tracking-wide text-slate-400">GNO</div><div className="text-lg font-semibold tabular-nums">3,21</div></div>
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400"><Check className="h-3.5 w-3.5" /> Üniversite e-postası doğrulandı</div>
    </div>
  );
  if (i === 1) return (
    <div className={`${box} space-y-2`}>
      {bar("GitHub", 18, 20, 0)}{bar("Programlama dersleri", 26, 30, 80)}{bar("GNO", 21, 25, 160)}
      <div className="flex items-center justify-between border-t border-white/10 pt-2"><span className="text-slate-400">Toplam <b className="text-slate-100">87</b></span><span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">Asil öneri</span></div>
    </div>
  );
  if (i === 2) return (
    <div className={`${box} flex items-center gap-3`}>
      <div className="grid h-16 w-16 shrink-0 grid-cols-5 gap-[2px] rounded-md bg-white p-1.5">
        {"1110110101011101010111011".split("").map((b, k) => <span key={k} className={b === "1" ? "bg-slate-900" : ""} />)}
      </div>
      <div className="min-w-0">
        <div className="font-medium">Unity ile 2D platform</div>
        <div className="mt-0.5 text-[11px] text-slate-400">Kod 5 dk sonra yenilenir</div>
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400"><Sparkles className="h-3.5 w-3.5" /> 24 / 26 katılım · %92</div>
      </div>
    </div>
  );
  if (i === 3) return (
    <div className={box}>
      <div className="flex items-center justify-between"><span className="font-medium">Piksel Korsanları</span><span className="font-mono text-[11px] text-amber-300">05:42:10</span></div>
      <ul className="mt-2.5 space-y-1.5">
        {["v1 · ilk oynanabilir", "v2 · ses ve menü", "v3 · jüriye sunuldu"].map((v, k) => (
          <li key={v} className="mock-row flex items-center gap-2" style={{ animationDelay: `${k * 90}ms` }}>
            <span className={`h-1.5 w-1.5 rounded-full ${k === 2 ? "bg-emerald-400" : "bg-slate-500"}`} />{v}{k === 2 && <span className="ml-auto rounded bg-white/10 px-1.5 text-[10px]">WebGL</span>}
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className={box}>
      <div className="flex items-center gap-2"><ScrollText className="h-4 w-4 text-amber-300" /><span className="font-medium">Katılım belgesi</span></div>
      <div className="mt-2 rounded-lg border border-dashed border-white/15 p-2 font-mono text-[11px] text-slate-300">Kod: GJ-27-4F2K-9QX</div>
      <div className="mt-2 flex items-center justify-between"><span className="flex items-center gap-1.5 text-[11px] text-emerald-400"><Check className="h-3.5 w-3.5" /> QR ile doğrulandı</span><span className="text-[11px] text-slate-400">Jüri ort. <b className="text-slate-100">8,6</b></span></div>
    </div>
  );
}
