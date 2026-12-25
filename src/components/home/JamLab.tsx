"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, Bot, Eraser, Lightbulb, Play, RotateCcw, Square } from "lucide-react";
import { COLS, DEFAULT_LEVEL, DEFAULT_TUNING, ROWS, STEP, cell, lightsOf, setCell, solve, start, step, type Input, type State, type Tuning } from "./jam-game";
import { drawStage, type Spark, type StageKey } from "./jam-draw";

const STAGES: { key: StageKey; hour: string; name: string; title: string; text: string }[] = [
  { key: "eskiz", hour: "3. saat", name: "Eskiz", title: "Bölümü kendin çiz", text: "Karelere basıp sürükle: blok koy, ışık as, istemediğini sil. Çizdiğin bölüm sonraki iki aşamaya aynen geçer." },
  { key: "prototip", hour: "14. saat", name: "Prototip", title: "Gri kutularla dene", text: "Sıçramayı ve hızı ayarla. Noktalı çizgi nereye kadar atlayabileceğini gösterir." },
  { key: "oyun", hour: "45. saat", name: "Oyun", title: "Işıkları yak", text: "Bütün ışıkları topla, sonra kapıya koş. Her ışıkla arkadaki binanın pencereleri yanar." },
];
const TOOLS = [["#", "Blok", Square], ["o", "Işık", Lightbulb], [".", "Silgi", Eraser]] as const;
type Tool = (typeof TOOLS)[number][0];
const MAX_LIGHTS = 12, WIPE = 520;
const secs = (t: number) => `${t.toFixed(1).replace(".", ",")} sn`;

/** Jam masası: ziyaretçinin çizdiği bölüm eskizden prototipe, prototipten oynanabilir oyuna dönüşür. */
export function JamLab() {
  const cv = useRef<HTMLCanvasElement>(null), clock = useRef<HTMLSpanElement>(null);
  const [stage, setStage] = useState<StageKey>("eskiz");
  const [lv, setLv] = useState(DEFAULT_LEVEL);
  const [tn, setTn] = useState<Tuning>(DEFAULT_TUNING);
  const [tool, setTool] = useState<Tool>("#");
  const [got, setGot] = useState(0);
  const [won, setWon] = useState<{ t: number; bot: boolean } | null>(null);
  const [playing, setPlaying] = useState(false); // sıra ziyaretçide; değilse "Oyna" düğmesi görünür ve oyun durur
  const [auto, setAuto] = useState(false); // test oyuncusu oynuyor
  const [note, setNote] = useState("");
  const total = lightsOf(lv).length;

  // Oyun döngüsünün okuduğu, ekranı yeniden çizdirmeyen değerler
  const g = useRef({ s: start(DEFAULT_LEVEL) as State, keys: new Set<string>(), jump: false, bot: null as Input[] | null, sparks: [] as Spark[], from: undefined as StageKey | undefined, since: 0, cursor: null as { c: number; r: number } | null, brush: null as Tool | null, reveal: 0, moved: false, play: false });
  const live = useRef({ stage, lv, tn });
  live.current = { stage, lv, tn };

  const reset = useCallback((level = live.current.lv) => {
    const x = g.current;
    x.s = start(level); x.bot = null; x.jump = false; x.sparks = []; x.moved = false;
    setAuto(false); setGot(0); setWon(null); setNote("");
  }, []);
  const turn = useCallback((on: boolean) => { g.current.play = on; setPlaying(on); }, []);
  /** Dar ekranda düğmeler oyunun altında kalır; oyun alanı görünmüyorsa oraya kaydırır. */
  const show = () => {
    const el = cv.current, b = el?.getBoundingClientRect();
    if (!el || !b || (Math.min(b.bottom, window.innerHeight) - Math.max(b.top, 72)) / b.height > 0.6) return;
    el.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const go = (k: StageKey, focus: boolean) => {
    if (k === stage) return;
    g.current.from = stage; g.current.since = performance.now(); g.current.cursor = null; g.current.reveal = COLS;
    setStage(k); reset(); turn(false);
    if (focus) cv.current?.focus({ preventScroll: true });
    show();
  };

  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0, last = 0, acc = 0, visible = false;
    const burst = (x: number, y: number, n: number, up: number) => {
      if (calm.matches) return;
      for (let i = 0; i < n; i++) g.current.sparks.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: -Math.random() * up, life: 0.5 + Math.random() * 0.6, color: ["#ffe08a", "#fff3c4", "#dd6a4e", "#6cc4ea", "#79c46a"][i % (n > 20 ? 5 : 2)]! });
    };
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const x = g.current, { stage, lv, tn } = live.current, dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
      last = t;
      if (x.reveal < COLS) x.reveal = calm.matches ? COLS : Math.min(COLS, x.reveal + dt * 16);
      if (stage !== "eskiz" && !x.s.won && (x.play || x.bot)) {
        acc += dt;
        while (acc >= STEP) {
          acc -= STEP;
          const before = x.s;
          let inp: Input = { x: ((x.keys.has("right") ? 1 : 0) - (x.keys.has("left") ? 1 : 0)) as Input["x"], jump: x.jump };
          if (x.bot) { const b = x.bot.shift(); if (b) inp = b; else { x.bot = null; setAuto(false); } }
          x.jump = false;
          x.moved ||= !!x.bot || inp.x !== 0 || inp.jump;
          x.s = step(before, inp, lv, tn);
          if (!x.moved) x.s.t = 0; // süre ilk harekette başlar
          if (x.s.got !== before.got) { setGot([...x.s.got.toString(2)].filter((b) => b === "1").length); burst(x.s.x + 2, x.s.y, 12, 60); }
          if (x.s.won) { setWon({ t: x.s.t, bot: !!x.bot }); setNote(""); setAuto(false); turn(false); x.bot = null; x.keys.clear(); burst(x.s.x, x.s.y - 4, 60, 120); break; }
        }
        if (clock.current) clock.current.textContent = secs(x.s.t);
      } else acc = 0;
      x.sparks = x.sparks.filter((p) => { p.life -= dt; p.vy += 160 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.life > 0; });
      const mix = calm.matches || !x.from ? 1 : (t - x.since) / WIPE;
      if (mix >= 1) x.from = undefined;
      drawStage(el, stage, { lv, s: x.s, tn, tick: t, cursor: x.cursor, sparks: x.sparks, calm: calm.matches, upto: x.reveal }, x.from, mix);
    };
    const sync = () => { cancelAnimationFrame(raf); last = 0; if (visible && !document.hidden) raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync(); }, { threshold: 0.15 });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, [turn]);

  /* ── Çizim ── */
  const paint = (c: number, r: number, ch: Tool) => {
    const cur = live.current.lv;
    if (ch === "o" && cell(cur, c, r) !== "o" && lightsOf(cur).length >= MAX_LIGHTS) { setNote(`En fazla ${MAX_LIGHTS} ışık asabilirsin.`); return; }
    const next = setCell(cur, c, r, ch);
    if (next !== cur) { live.current.lv = next; setLv(next); reset(next); }
  };
  const at = (e: React.PointerEvent) => { const b = cv.current!.getBoundingClientRect(); return { c: Math.floor(((e.clientX - b.left) / b.width) * COLS), r: Math.floor(((e.clientY - b.top) / b.height) * ROWS) }; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button) return;
    if (stage !== "eskiz") { if (!auto && won === null) turn(true); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e);
    g.current.brush = cell(lv, p.c, p.r) === tool ? "." : tool; // dolu kareye aynı araçla basmak siler
    g.current.reveal = COLS;
    paint(p.c, p.r, g.current.brush);
  };
  const move = (e: React.PointerEvent) => {
    if (stage !== "eskiz") return;
    const p = at(e);
    g.current.cursor = p.r < 0 || p.r >= ROWS || p.c < 0 || p.c >= COLS ? null : p;
    if (g.current.brush) paint(p.c, p.r, g.current.brush);
  };

  /* ── Oyun denetimleri ── */
  const press = (k: "left" | "right" | "jump") => { const x = g.current; if (x.s.won) return; if (x.bot) { x.bot = null; setAuto(false); setNote(""); } if (!x.play) turn(true); if (k === "jump") x.jump = true; else x.keys.add(k); };
  /** Sırayı ziyaretçiye verir: biten oyunu baştan başlatır, duran oyunu sürdürür. */
  const begin = () => { if (won !== null) reset(); cv.current?.focus({ preventScroll: true }); turn(true); show(); };
  const KEY: Record<string, "left" | "right" | "jump"> = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "jump", KeyW: "jump", Space: "jump" };
  // Oyun ekrandayken sağa/sola basmak yeter; önce oyun alanına tıklamak gerekmez. Bir düğme ya da alan seçiliyse karışmaz.
  const wake = useRef<(e: KeyboardEvent) => void>(() => {});
  wake.current = (e) => {
    const k = KEY[e.code], b = cv.current?.getBoundingClientRect();
    if (stage === "eskiz" || won !== null || (k !== "left" && k !== "right") || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.activeElement !== document.body) return;
    if (!b || (Math.min(b.bottom, window.innerHeight) - Math.max(b.top, 72)) / b.height < 0.6) return;
    e.preventDefault();
    cv.current?.focus({ preventScroll: true });
    press(k);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => wake.current(e);
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (stage === "eskiz") {
      const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.code];
      const cur = g.current.cursor ?? { c: 9, r: 6 };
      if (d) { e.preventDefault(); g.current.cursor = g.current.cursor ? { c: Math.min(COLS - 1, Math.max(0, cur.c + d[0])), r: Math.min(ROWS - 1, Math.max(0, cur.r + d[1])) } : cur; }
      else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); g.current.cursor = cur; paint(cur.c, cur.r, cell(lv, cur.c, cur.r) === tool ? "." : tool); }
      return;
    }
    if (e.code === "KeyR" || (!playing && !auto && e.code === "Enter")) { e.preventDefault(); if (e.code === "KeyR") reset(); begin(); return; }
    const k = KEY[e.code];
    if (!k) return;
    e.preventDefault();
    if (!e.repeat) press(k);
  };
  const pad = (k: "left" | "right" | "jump") => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); press(k); },
    onPointerUp: () => g.current.keys.delete(k), onPointerCancel: () => g.current.keys.delete(k), onLostPointerCapture: () => g.current.keys.delete(k),
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(), // odak oyunda kalsın; yoksa blur basılı tuşu siler
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const test = () => {
    reset();
    const path = solve(lv, tn);
    if (path) { turn(false); cv.current?.focus({ preventScroll: true }); show(); setAuto(true); g.current.bot = path; setNote("Test oyuncusu oynuyor. Bir tuşa basarsan sırayı sen alırsın."); }
    else setNote(stage === "prototip" ? "Test oyuncusu bitiremedi. Sıçramayı artır ya da çizimde bir basamak ekle." : "Test oyuncusu bitiremedi. Prototipe dönüp sıçramayı artırabilirsin.");
  };

  const now = STAGES.find((x) => x.key === stage)!;
  const tune = (k: keyof Tuning, label: string, min: number, max: number, unit: string) => (
    <label className="block">
      <span className="flex justify-between text-[15px] font-semibold">{label}<span className="tabular-nums">{tn[k].toFixed(1).replace(".", ",")} {unit}</span></span>
      <input type="range" min={min} max={max} step={0.2} value={tn[k]} onChange={(e) => { setTn({ ...tn, [k]: Number(e.target.value) }); g.current.bot = null; setAuto(false); setNote(""); }} aria-valuetext={`${tn[k].toFixed(1).replace(".", ",")} ${unit}`} className="px-range" />
    </label>
  );

  return (
    <div className="frame">
      <div role="group" aria-label="Oyunun aşaması" className="grid grid-cols-3 border-b-4 border-night dark:border-border">
        {STAGES.map((x) => (
          <button key={x.key} type="button" aria-pressed={x.key === stage} onClick={(e) => go(x.key, e.detail > 0)} className={`border-l-4 border-night px-2 py-3 text-left -outline-offset-4 first:border-l-0 dark:border-border sm:px-5 ${x.key === stage ? "bg-lamp text-night" : "hover:bg-surface-2"}`}>
            <span className="block font-display text-[26px] leading-none sm:text-[34px]">{x.name}</span>
            <span className="mt-1 block text-[14px] font-medium">{x.hour}</span>
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1.9fr)_minmax(300px,1fr)]">
        <div className={`min-w-0 ${stage === "eskiz" ? "bg-[#fdfefe]" : "bg-night"}`}>
          <div className="relative">
          <canvas
            ref={cv} tabIndex={0} role="application" aria-label={stage === "eskiz" ? "Çizim alanı" : "Oyun alanı"} aria-describedby="jam-ipucu"
            className="lab-canvas" style={{ touchAction: stage === "eskiz" ? "none" : "pan-y", cursor: stage === "eskiz" ? "crosshair" : "default" }}
            onPointerDown={down} onPointerMove={move} onPointerUp={() => { g.current.brush = null; }} onPointerCancel={() => { g.current.brush = null; }} onPointerLeave={() => { if (!g.current.brush) g.current.cursor = null; }}
            onKeyDown={onKey} onKeyUp={(e) => { const k = KEY[e.code]; if (k) g.current.keys.delete(k); }} onBlur={() => { g.current.keys.clear(); turn(false); }}
          />
          {stage !== "eskiz" && !playing && !auto && (
            <button type="button" onClick={begin} className="btn-primary absolute left-1/2 top-[5%] -translate-x-1/2 whitespace-nowrap px-6 py-2.5 font-display text-[24px] leading-none sm:text-[32px]">
              <Play className="h-5 w-5 fill-current sm:h-6 sm:w-6" aria-hidden /> {won ? (won.bot ? "Şimdi sen oyna" : "Yeniden oyna") : g.current.moved ? "Devam et" : "Oyna"}
            </button>
          )}
          </div>
          {stage !== "eskiz" && (
            <div className="lab-pads touch-none select-none gap-2 border-t-4 border-night bg-night p-2.5 dark:border-border">
              <button type="button" aria-label="Sola yürü" tabIndex={-1} className="lab-pad" {...pad("left")}><ArrowLeft aria-hidden /></button>
              <button type="button" aria-label="Sağa yürü" tabIndex={-1} className="lab-pad" {...pad("right")}><ArrowRight aria-hidden /></button>
              <button type="button" tabIndex={-1} className="lab-pad flex-1" {...pad("jump")}><ArrowUp aria-hidden /> Zıpla</button>
            </div>
          )}
        </div>
        <div className="flex flex-col border-t-4 border-night p-5 dark:border-border sm:p-7 lg:border-l-4 lg:border-t-0">
          <h3 className="font-display text-[36px] leading-[0.95]">{won ? `${secs(won.t)} sürdü` : now.title}</h3>
          <p className="mt-3 text-[16px] leading-relaxed text-muted">{won?.bot ? "Test oyuncusu bitirdi. Şimdi sıra sende, süresini geçebilir misin?" : won ? (stage === "oyun" ? "Bütün ışıklar yandı, oyun teslim edildi. Daha zor bir bölüm çizip yeniden dene." : "Bölüm bitirilebiliyor. Şimdi aynı bölümü bitmiş oyunda oyna.") : now.text}</p>

          <div className="mt-5 space-y-4">
            {stage === "eskiz" && (
              <div role="group" aria-label="Çizim aracı" className="grid grid-cols-3 gap-2">
                {TOOLS.map(([k, label, Icon]) => <button key={k} type="button" aria-pressed={tool === k} onClick={() => setTool(k)} className={`flex flex-col items-center gap-1.5 border-2 py-3 text-[15px] font-semibold ${tool === k ? "border-fg bg-lamp text-night" : "border-border hover:border-fg"}`}><Icon className="h-5 w-5" aria-hidden />{label}</button>)}
              </div>
            )}
            {stage === "prototip" && <>{tune("jump", "Sıçrama", 1, 6, "kare")}{tune("speed", "Hız", 3, 12, "kare/sn")}</>}
            {stage !== "eskiz" && (
              <p className="flex items-baseline gap-5 font-display text-[30px] leading-none"><span>{got} / {total} ışık</span><span ref={clock} className="tabular-nums text-muted" aria-hidden>0,0 sn</span></p>
            )}
          </div>
          <p role="status" className="mt-4 min-h-[3em] text-[15px] font-medium leading-normal">{note}</p>

          <div className="mt-auto flex flex-wrap gap-2.5 pt-3">
            {stage === "eskiz" ? (
              <>
                <button type="button" onClick={(e) => go("prototip", e.detail > 0)} className="btn-primary">Prototipi dene</button>
                <button type="button" onClick={() => { go("oyun", true); turn(true); }} className="btn-secondary"><Play className="h-4 w-4" aria-hidden /> Hemen oyna</button>
                {lv !== DEFAULT_LEVEL && <button type="button" onClick={() => { setLv(DEFAULT_LEVEL); live.current.lv = DEFAULT_LEVEL; reset(DEFAULT_LEVEL); }} className="btn-ghost"><RotateCcw className="h-4 w-4" aria-hidden /> Hazır bölüme dön</button>}
              </>
            ) : (
              <>
                {stage === "prototip" && <button type="button" onClick={(e) => go("oyun", e.detail > 0)} className="btn-primary">Oyunu aç</button>}
                <button type="button" onClick={test} className="btn-secondary"><Bot className="h-4 w-4" aria-hidden /> Test oyuncusu denesin</button>
                <button type="button" onClick={() => { reset(); begin(); }} className="btn-ghost"><RotateCcw className="h-4 w-4" aria-hidden /> Baştan</button>
              </>
            )}
          </div>
          <p id="jam-ipucu" className="lab-keys mt-4 text-[15px] font-medium">{stage === "eskiz" ? "Klavyede ok tuşlarıyla kare seç, boşlukla çiz." : "Klavyede ok tuşlarıyla yürü, boşlukla zıpla. R baştan başlatır."}</p>
        </div>
      </div>
    </div>
  );
}
