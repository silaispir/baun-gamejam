"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsUp, Gamepad2, Volume2, VolumeX, X } from "lucide-react";
import { BIT, BUG, BUG_SQUASHED, COIN, drawSprite, mix, pixelText, rng, textWidth } from "./pixel";

/**
 * Ana sayfa kahramanı: oynanabilir piksel kampüs.
 * - Kendi kendine koşan maskot "Bit" jeton toplar, böcekleri (bug) ezer; "Oyna" ile kontrol kullanıcıya geçer.
 * - Açık temada gündüz, koyu temada gece; tema değişince güneş batar, ay doğar.
 * - Paralaks katmanlar (tepeler, şehir, kampüs binası, LED pano, ağaçlar), fare ile hafif derinlik.
 * - Görünmezken / sekme arkadayken durur; "hareketi azalt" tercihinde tek kare çizer.
 * Metin ve skor tablosu DOM'da (okunaklı yazı tipi); tuval yalnızca sahne için.
 */

const DAY = {
  hill: "#dfe4f3", city: "#ccd4ea", cityWin: "#e3e8f5", lit: "#f6c66b", mark: "#b9c3df", markDark: "#a3afd2", markWin: "#dde3f3",
  canopy: "#aebcdd", canopyHi: "#c3cfea", trunk: "#8d9bc2", groundTop: "#8a99c8", ground: "#bcc6e2", groundDark: "#aeb9da", groundDot: "#cbd3ea",
  cloud: "#ffffff", signBg: "#1d2446", legs: "#334155", star: "#ffffff", feet: "#1e293b",
};
const NIGHT = {
  hill: "#151b36", city: "#1a2142", cityWin: "#222a50", lit: "#fcd34d", mark: "#1f284f", markDark: "#161d3d", markWin: "#28315d",
  canopy: "#141b39", canopyHi: "#1b2347", trunk: "#10162f", groundTop: "#3d4c8f", ground: "#121833", groundDark: "#0e1330", groundDot: "#1b2349",
  cloud: "#2b3461", signBg: "#0b1022", legs: "#94a3b8", star: "#e8ecff", feet: "#0b1120",
};
type Pal = typeof DAY;
const KEYS = Object.keys(DAY) as (keyof Pal)[];

const GRAV = 560, JUMP = 178, CH = 150;

type Coin = { x: number; dy: number };
type Bug = { x: number; min: number; max: number; dir: number; anim: number; dead: number };
type Part = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string };
type Pop = { x: number; y: number; text: string; life: number; c: string };
type Hud = { coins: number; bugs: number; score: number };

const ACH: Record<string, string> = {
  coin1: "İlk jeton", coin10: "Jeton avcısı · 10 jeton", bug1: "İlk hata ayıklandı", bug5: "Hata avcısı · 5 bug", run: "Maratoncu · kampüsü turladın",
};

export function HeroWorld({ primary, accent, sign }: { primary: string; accent: string; sign: string }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ play(): void; stop(): void; key(k: "l" | "r" | "j", down: boolean): void } | null>(null);
  const soundOn = useRef(false);
  const [mode, setMode] = useState<"auto" | "play">("auto");
  const [hud, setHud] = useState<Hud>({ coins: 0, bugs: 0, score: 0 });
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [sound, setSound] = useState(false);
  const [coarse, setCoarse] = useState(false);

  useEffect(() => {
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
    try { const s = localStorage.getItem("gj-sound") === "1"; setSound(s); soundOn.current = s; } catch { /* yok */ }
  }, []);

  useEffect(() => {
    const canvas = cv.current, wrap = box.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isDark = () => document.documentElement.classList.contains("dark");

    let PX = 4, W = 0, H = 0, G = 0, GH = 14;
    const S = { t: 0, cam: 0, night: isDark() ? 1 : 0, target: isDark() ? 1 : 0, mx: 0, mxT: 0 };
    const P = { x: 36, y: -24, vx: 0, vy: 0, on: false, face: 1, run: 0, coyote: 0, cut: false };
    const keys = { l: false, r: false, j: false, jp: false };
    let mode: "auto" | "play" = "auto";
    let idle = 0, score = 0, nCoins = 0, nBugs = 0, dist = 0;
    const got = new Set<string>();
    const coins = new Map<string, Coin>(), bugs = new Map<string, Bug>(), made = new Set<number>();
    const parts: Part[] = [], pops: Pop[] = [];

    // ── Sabit katman verileri (tohumlu, her açılışta aynı) ──
    const r0 = rng(20270);
    const stars = Array.from({ length: 90 }, () => ({ x: r0(), y: r0(), ph: r0() * 6.28, sp: 0.6 + r0() * 1.6 }));
    const clouds = Array.from({ length: 4 }, (_, i) => ({ x: r0(), y: 0.18 + r0() * 0.5, sp: 2 + r0() * 3, blobs: Array.from({ length: 4 }, () => ({ dx: Math.floor(r0() * 22), dy: Math.floor(r0() * 4), r: 3 + Math.floor(r0() * 4) })), k: i }));
    const CITY_L = 620;
    const city: { x: number; w: number; h: number; roof: number; seed: number }[] = [];
    for (let x = 0; x < CITY_L - 12;) { const w = 10 + Math.floor(r0() * 16); city.push({ x, w, h: 14 + Math.floor(r0() * 30), roof: Math.floor(r0() * 3), seed: Math.floor(r0() * 1e6) }); x += w + 1 + Math.floor(r0() * 4); }
    const NEAR_L = 380;
    const near: { x: number; type: number; s: number }[] = [];
    for (let x = 8; x < NEAR_L - 16;) { near.push({ x, type: Math.floor(r0() * 4), s: Math.floor(r0() * 3) }); x += 34 + Math.floor(r0() * 40); }
    const msg = ` ${sign.toLocaleUpperCase("tr-TR")} • `;
    const msgW = textWidth(msg);

    let palCache: Pal = DAY, palAt = -1;
    const pal = (): Pal => {
      if (Math.abs(palAt - S.night) < 0.003) return palCache;
      const o = {} as Pal;
      for (const k of KEYS) o[k] = mix(DAY[k], NIGHT[k], S.night);
      palAt = S.night; palCache = o; return o;
    };

    // ── Ses (isteğe bağlı, varsayılan kapalı) ──
    let ac: AudioContext | null = null;
    const blip = (f1: number, f2: number, dur: number, type: OscillatorType = "square", vol = 0.05) => {
      if (!soundOn.current || mode !== "play") return;
      try {
        ac ??= new AudioContext();
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
        o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
      } catch { /* ses yok */ }
    };

    const pushHud = () => setHud({ coins: nCoins, bugs: nBugs, score });
    let toastN = 0;
    const unlock = (k: string) => {
      if (mode !== "play" || got.has(k)) return;
      got.add(k); setToast({ id: ++toastN, text: ACH[k] });
      blip(523, 1046, 0.25, "triangle", 0.06);
    };

    function resize() {
      const r = wrap!.getBoundingClientRect();
      const big = r.width >= 1024 && window.innerHeight >= 860;
      PX = big ? 4 : 3; GH = big ? 14 : 12;
      W = Math.ceil(r.width / PX); H = Math.ceil(r.height / PX); G = H - GH;
      canvas!.width = W; canvas!.height = H;
      canvas!.style.width = `${W * PX}px`; canvas!.style.height = `${H * PX}px`;
      wrap!.style.setProperty("--ground", `${GH * PX}px`);
      if (P.y > G || P.on) P.y = G;
      if (!running) draw();
    }

    function gen(c: number) {
      if (made.has(c)) return;
      made.add(c);
      if (c === 0) return;
      const r = rng(c * 7919 + 17), base = c * CH, k = r();
      const x0 = base + 18 + Math.floor(r() * 50);
      const add = (i: number, x: number, dy: number) => coins.set(`${c}:${i}`, { x, dy });
      if (k < 0.45) [[0, -8], [7, -15], [14, -18], [21, -15], [28, -8]].forEach(([dx, dy], i) => add(i, x0 + dx, dy));
      else if (k < 0.8) for (let i = 0; i < 3; i++) add(i, x0 + i * 9, -5);
      else { add(0, x0, -19); add(1, x0 + 8, -19); add(2, x0 + 16, -19); }
      if (r() < 0.6) { const bx = base + 108 + Math.floor(r() * 24); bugs.set(`${c}`, { x: bx, min: bx - 16, max: bx + 16, dir: r() < 0.5 ? -1 : 1, anim: 0, dead: 0 }); }
    }

    const burst = (x: number, y: number, n: number, c: string, sp = 50) => {
      for (let i = 0; i < n; i++) { const a = (Math.PI * 2 * i) / n + Math.random() * 0.5; parts.push({ x, y, vx: Math.cos(a) * sp * (0.5 + Math.random()), vy: Math.sin(a) * sp * (0.5 + Math.random()) - 30, life: 0, max: 0.45 + Math.random() * 0.3, c }); }
    };
    const jump = () => { P.vy = -JUMP; P.on = false; P.coyote = 0; P.cut = false; blip(330, 660, 0.12); };

    function step(dt: number) {
      S.t += dt;
      S.night += (S.target - S.night) * Math.min(1, dt * 2.4);
      S.mx += (S.mxT - S.mx) * Math.min(1, dt * 3);
      const c0 = Math.floor((S.cam - 60) / CH), c1 = Math.floor((S.cam + W + 80) / CH);
      for (let c = c0; c <= c1; c++) gen(c);

      if (mode === "auto") {
        P.vx += (44 - P.vx) * Math.min(1, dt * 5);
        if (P.on) {
          for (const c of coins.values()) { const dx = c.x - P.x; if (dx > 5 && dx < 24 && c.dy < -10) { jump(); break; } }
          if (P.on) for (const b of bugs.values()) { const dx = b.x - P.x; if (!b.dead && dx > 7 && dx < 17) { jump(); break; } }
        }
      } else {
        const dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
        P.vx += (dir * 70 - P.vx) * Math.min(1, dt * (dir ? 9 : 7));
        if (keys.jp && (P.on || P.coyote > 0)) jump();
        keys.jp = false;
        if (!keys.j && P.vy < -50 && !P.cut) { P.vy *= 0.5; P.cut = true; }
        idle = dir || keys.j ? 0 : idle + dt;
        dist += Math.abs(P.vx) * dt;
        if (dist > 1600) unlock("run");
        if (idle > 14) api.current?.stop();
      }

      const prevY = P.y;
      P.vy += GRAV * dt; P.x += P.vx * dt; P.y += P.vy * dt;

      // böcekler: ezme (yukarıdan) ya da yandan itilme
      for (const b of bugs.values()) {
        if (b.dead) { b.dead += dt; continue; }
        b.x += b.dir * 9 * dt; b.anim += dt;
        if (b.x < b.min) b.dir = 1; else if (b.x > b.max) b.dir = -1;
        const dx = P.x - b.x;
        if (Math.abs(dx) < 6) {
          const top = G - 5;
          if (P.vy > 0 && prevY <= top + 1 && P.y >= top - 1) {
            b.dead = 0.001; P.y = top; P.vy = -JUMP * 0.62; P.on = false;
            nBugs++; score += 5; pushHud();
            burst(b.x, G - 2, 8, "#ef4444", 60); pops.push({ x: b.x, y: G - 12, text: "+5", life: 0, c: "#fca5a5" });
            blip(180, 60, 0.18, "sawtooth", 0.05);
            if (nBugs === 1) unlock("bug1"); if (nBugs === 5) unlock("bug5");
          } else if (P.y > top + 2 && Math.abs(dx) < 5) {
            P.vx = dx < 0 ? -55 : 55; b.dir = dx < 0 ? 1 : -1;
          }
        }
      }

      if (P.y >= G) { if (!P.on && P.vy > 140) burst(P.x, G, 5, "rgba(148,163,184,0.9)", 26); P.y = G; P.vy = 0; P.on = true; P.coyote = 0.09; }
      else { P.on = false; P.coyote -= dt; }
      if (P.vx > 3) P.face = 1; else if (P.vx < -3) P.face = -1;
      P.run += Math.abs(P.vx) * dt;

      const lead = mode === "auto" ? W * 0.3 : W * 0.42;
      S.cam += (P.x - lead - S.cam) * Math.min(1, dt * 3.2);

      for (const [id, c] of coins) {
        const cy = G + c.dy;
        if (Math.abs(P.x - c.x) < 5 && P.y - 11 < cy + 2 && P.y > cy - 2) {
          coins.delete(id); nCoins++; score += 1; pushHud();
          burst(c.x, cy, 6, "#fde68a", 40); pops.push({ x: c.x, y: cy - 6, text: "+1", life: 0, c: "#fde68a" });
          blip(988, 1568, 0.09);
          if (nCoins === 1) unlock("coin1"); if (nCoins === 10) unlock("coin10");
        } else if (c.x < S.cam - 400 || c.x > S.cam + W + 600) coins.delete(id);
      }
      for (const [id, b] of bugs) if (b.dead > 1.2 || b.x < S.cam - 400 || b.x > S.cam + W + 600) bugs.delete(id);
      // uzaklaşılan parçalar tekrar üretilebilsin
      for (const c of made) if (c * CH < S.cam - 500 || c * CH > S.cam + W + 700) made.delete(c);

      for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life += dt; p.vy += 220 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > p.max) parts.splice(i, 1); }
      for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.life += dt; p.y -= 16 * dt; if (p.life > 0.8) pops.splice(i, 1); }
    }

    const disc = (cx: number, cy: number, r: number) => { for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy)); ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1); } };

    function draw() {
      if (!W) return;
      const p = pal(), n = S.night, t = S.t;
      const par = (f: number) => S.cam * f + S.mx * 5 * f;
      ctx!.clearRect(0, 0, W, H);

      // yıldızlar
      if (n > 0.02) {
        ctx!.fillStyle = p.star;
        for (const s of stars) {
          ctx!.globalAlpha = n * (0.18 + 0.32 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph)));
          const x = (((s.x * W * 1.4 - par(0.02)) % W) + W) % W;
          ctx!.fillRect(Math.floor(x), Math.floor(s.y * (G - 60)), 1, 1);
        }
        ctx!.globalAlpha = 1;
      }
      // güneş / ay (tema değişince batar / doğar)
      const sx = Math.floor(W * 0.55 - S.mx * 2), sy = G - 46;
      if (n < 0.99) { ctx!.globalAlpha = (1 - n) * 0.35; ctx!.fillStyle = "#fde68a"; disc(sx, sy + n * 40, 13); ctx!.globalAlpha = 1 - n; ctx!.fillStyle = "#fcd679"; disc(sx, sy + n * 40, 9); }
      if (n > 0.01) { const my = sy + (1 - n) * 40; ctx!.globalAlpha = n * 0.12; ctx!.fillStyle = "#c7d2fe"; disc(sx, my, 14); ctx!.globalAlpha = n; ctx!.fillStyle = "#e8ecff"; disc(sx, my, 8); ctx!.fillStyle = "#c9d0f2"; ctx!.fillRect(sx - 3, my - 2, 2, 2); ctx!.fillRect(sx + 2, my + 2, 2, 1); ctx!.fillRect(sx + 1, my - 4, 1, 1); }
      ctx!.globalAlpha = 1;
      // bulutlar
      ctx!.fillStyle = p.cloud;
      for (const c of clouds) {
        ctx!.globalAlpha = 0.85 - n * 0.55;
        const span = W + 60;
        const x = ((((c.x * span + t * c.sp - par(0.06)) % span) + span) % span) - 40;
        const y = Math.floor(c.y * (G - 70));
        for (const b of c.blobs) disc(Math.floor(x + b.dx), y + b.dy, b.r);
      }
      ctx!.globalAlpha = 1;

      // uzak tepeler
      ctx!.fillStyle = p.hill;
      const ho = par(0.1);
      for (let i = 0; i < W; i++) { const wx = i + ho; const h = Math.floor(20 + 8 * Math.sin(wx * 0.017) + 5 * Math.sin(wx * 0.043 + 2) + 2 * Math.sin(wx * 0.13)); ctx!.fillRect(i, G - h, 1, h); }

      // şehir silueti + pencereler
      const co = par(0.24);
      for (let k = Math.floor(co / CITY_L); k <= Math.floor((co + W) / CITY_L); k++) {
        for (const b of city) {
          const x = Math.floor(k * CITY_L + b.x - co);
          if (x + b.w < 0 || x > W) continue;
          const top = G - 2 - b.h;
          ctx!.fillStyle = p.city; ctx!.fillRect(x, top, b.w, b.h + 2);
          if (b.roof === 1) ctx!.fillRect(x + (b.w >> 1), top - 5, 1, 5);
          else if (b.roof === 2) ctx!.fillRect(x + 2, top - 2, b.w - 4, 2);
          for (let wy = top + 3; wy < G - 5; wy += 4) for (let wx = x + 2; wx < x + b.w - 2; wx += 3) {
            const h = (b.seed + (wx - x) * 31 + (wy - top) * 17) % 11;
            const lit = n > 0.15 && h < 3 && Math.sin(t * 0.6 + h * 7 + b.seed) < 0.96;
            ctx!.fillStyle = lit ? p.lit : p.cityWin;
            if (lit) ctx!.globalAlpha = n;
            ctx!.fillRect(wx, wy, 1, 2);
            ctx!.globalAlpha = 1;
          }
        }
      }

      // kampüs binası + LED pano
      const LM = 640, lo = par(0.5);
      for (let k = Math.floor((lo - 420) / LM); k <= Math.floor((lo + W) / LM); k++) {
        const bx = Math.floor(k * LM + 40 - lo);
        if (bx < W && bx + 90 > 0) {
          ctx!.fillStyle = p.mark; ctx!.fillRect(bx, G - 30, 86, 30); ctx!.fillRect(bx + 34, G - 44, 18, 14);
          ctx!.fillStyle = p.markDark; ctx!.fillRect(bx - 2, G - 32, 90, 2); ctx!.fillRect(bx + 32, G - 46, 22, 2); ctx!.fillRect(bx + 38, G - 9, 10, 9); ctx!.fillRect(bx + 42, G - 58, 1, 12);
          ctx!.fillStyle = accent; const wave = Math.floor(t * 4) % 2; ctx!.fillRect(bx + 43, G - 58 + wave, 6, 2); ctx!.fillRect(bx + 43, G - 56 + wave, 5 + wave, 2);
          ctx!.fillStyle = n > 0.3 ? p.lit : p.markWin; ctx!.globalAlpha = 0.6 + n * 0.4; disc(bx + 43, G - 38, 2); ctx!.globalAlpha = 1;
          for (let row = 0; row < 3; row++) for (let col = 0; col < 13; col++) {
            const wx = bx + 4 + col * 6;
            if (wx > bx + 30 && wx < bx + 52 && row > 0) continue;
            const lit = n > 0.2 && ((col * 7 + row * 3 + k) % 5 < 2);
            ctx!.fillStyle = lit ? p.lit : p.markWin; if (lit) ctx!.globalAlpha = 0.5 + n * 0.5;
            ctx!.fillRect(wx, G - 27 + row * 8, 3, 4); ctx!.globalAlpha = 1;
          }
          ctx!.fillStyle = p.signBg; ctx!.fillRect(bx + 31, G - 21, 25, 9);
          pixelText(ctx!, "BAÜN", bx + 36, G - 19, n > 0.3 ? "#fde68a" : "#f8fafc");
        }
        const sx2 = Math.floor(k * LM + 400 - lo);
        if (sx2 < W && sx2 + 60 > 0) {
          if (n > 0.05) { ctx!.globalAlpha = 0.16 * n; ctx!.fillStyle = accent; ctx!.fillRect(sx2 - 4, G - 47, 60, 24); ctx!.globalAlpha = 1; }
          ctx!.fillStyle = p.markDark; ctx!.fillRect(sx2 + 8, G - 30, 2, 30); ctx!.fillRect(sx2 + 42, G - 30, 2, 30);
          ctx!.fillStyle = p.signBg; ctx!.fillRect(sx2, G - 44, 52, 15);
          ctx!.fillStyle = accent; ctx!.globalAlpha = 0.5; ctx!.fillRect(sx2, G - 44, 52, 1); ctx!.fillRect(sx2, G - 30, 52, 1); ctx!.globalAlpha = 1;
          ctx!.save(); ctx!.beginPath(); ctx!.rect(sx2 + 2, G - 41, 48, 9); ctx!.clip();
          const off = Math.floor((t * 16) % msgW);
          pixelText(ctx!, msg, sx2 + 2 - off, G - 39, accent); pixelText(ctx!, msg, sx2 + 2 - off + msgW, G - 39, accent);
          ctx!.restore();
        }
      }

      // yakın katman: ağaç, fener, bank
      const no = par(0.78);
      const cones: number[] = [];
      for (let k = Math.floor(no / NEAR_L); k <= Math.floor((no + W) / NEAR_L); k++) for (const it of near) {
        const x = Math.floor(k * NEAR_L + it.x - no);
        if (x < -20 || x > W + 20) continue;
        if (it.type === 0 || it.type === 3) {
          const r = 5 + it.s;
          ctx!.fillStyle = p.trunk; ctx!.fillRect(x, G - 7, 2, 7);
          ctx!.fillStyle = p.canopy; disc(x + 1, G - 9 - r, r);
          ctx!.fillStyle = p.canopyHi; disc(x - 1, G - 11 - r, Math.max(1, r - 4));
        } else if (it.type === 1) {
          ctx!.fillStyle = p.trunk; ctx!.fillRect(x, G - 5, 1, 5);
          ctx!.fillStyle = p.canopy; for (let j = 0; j < 12 + it.s * 2; j++) { const w = Math.floor(j / 2); ctx!.fillRect(x - w, G - 17 - it.s * 2 + j, w * 2 + 1, 1); }
        } else {
          ctx!.fillStyle = p.trunk; ctx!.fillRect(x, G - 22, 1, 22); ctx!.fillRect(x - 1, G - 23, 3, 1);
          ctx!.fillStyle = n > 0.2 ? p.lit : p.markWin; ctx!.fillRect(x - 1, G - 22, 3, 1);
          cones.push(x);
          ctx!.fillStyle = p.trunk; ctx!.fillRect(x + 6, G - 4, 10, 1); ctx!.fillRect(x + 7, G - 3, 1, 3); ctx!.fillRect(x + 14, G - 3, 1, 3);
        }
      }
      if (n > 0.05) {
        ctx!.globalAlpha = 0.1 * n; ctx!.fillStyle = "#fde68a";
        for (const x of cones) { ctx!.beginPath(); ctx!.moveTo(x - 1, G - 21); ctx!.lineTo(x + 2, G - 21); ctx!.lineTo(x + 9, G); ctx!.lineTo(x - 8, G); ctx!.fill(); }
        ctx!.globalAlpha = 1;
      }

      // zemin
      const go = par(1);
      ctx!.fillStyle = p.ground; ctx!.fillRect(0, G, W, H - G);
      ctx!.fillStyle = p.groundTop; ctx!.fillRect(0, G, W, 2);
      ctx!.fillStyle = p.groundDark;
      const gs = Math.floor(go) % 16;
      for (let x = -gs; x < W; x += 16) ctx!.fillRect(x, G + 2, 1, H - G);
      ctx!.fillStyle = p.groundDot;
      const ds = Math.floor(go) % 8;
      for (let x = -ds; x < W; x += 8) ctx!.fillRect(x + 4, G + 5 + (((x + Math.floor(go)) >> 3) & 1) * 3, 1, 1);

      // jetonlar
      const cpal = { o: "#b45309", y: "#fbbf24", w: "#fff7cc" };
      for (const c of coins.values()) {
        const x = Math.floor(c.x - go) - 2;
        if (x < -6 || x > W) continue;
        const f = Math.floor((t * 7 + c.x * 0.13) % 4);
        drawSprite(ctx!, COIN[f], x, Math.floor(G + c.dy - 2 + Math.sin(t * 3 + c.x) * 0.8), cpal);
      }
      // böcekler
      const bpal = { r: "#ef4444", k: "#7f1d1d", d: p.legs };
      for (const b of bugs.values()) {
        const x = Math.floor(b.x - go) - 3;
        if (x < -8 || x > W) continue;
        if (b.dead) { ctx!.globalAlpha = Math.max(0, 1 - b.dead); drawSprite(ctx!, BUG_SQUASHED, x, G - 5, bpal); ctx!.globalAlpha = 1; }
        else drawSprite(ctx!, BUG[Math.floor(b.anim * 8) % 2], x, G - 5, bpal, b.dir < 0);
      }

      // Bit
      const px = Math.floor(P.x - go);
      const lift = Math.max(0, G - P.y);
      ctx!.globalAlpha = Math.max(0.08, 0.22 - lift * 0.005); ctx!.fillStyle = "#0b1120";
      const sw = Math.max(3, 8 - Math.floor(lift / 6)); ctx!.fillRect(px - (sw >> 1), G, sw, 1); ctx!.globalAlpha = 1;
      const frame = !P.on ? BIT.jump : Math.abs(P.vx) > 6 ? (Math.floor(P.run / 5) % 2 ? BIT.runA : BIT.runB) : BIT.idle;
      const blink = t % 3.4 < 0.12;
      const body = mix(primary, "#c7d2fe", n * 0.5);
      drawSprite(ctx!, frame, px - 5, Math.floor(P.y) - 12, { "1": body, "2": "#0b1120", "3": accent, "4": blink ? "#0b1120" : "#67e8f9", "5": accent, "6": p.feet }, P.face < 0);

      for (const q of parts) { ctx!.globalAlpha = Math.max(0, 1 - q.life / q.max); ctx!.fillStyle = q.c; ctx!.fillRect(Math.floor(q.x - go), Math.floor(q.y), 1, 1); }
      for (const q of pops) { ctx!.globalAlpha = Math.max(0, 1 - q.life / 0.8); pixelText(ctx!, q.text, Math.floor(q.x - go) - 4, Math.floor(q.y), q.c); }
      ctx!.globalAlpha = 1;
    }

    // ── Döngü ──
    let running = false, raf = 0, last = 0, visible = true;
    const frame = (ts: number) => {
      const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
      last = ts;
      step(dt); draw();
      if (running) raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      const should = visible && !document.hidden && (!reduce || mode === "play");
      if (should && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
      else if (!should && running) { running = false; cancelAnimationFrame(raf); }
    };

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (!visible && mode === "play") api.current?.stop(); sync(); }, { threshold: 0.05 });
    io.observe(wrap);
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const mo = new MutationObserver(() => { S.target = isDark() ? 1 : 0; if (reduce || !running) { S.night = S.target; draw(); } });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const onVis = () => sync();
    document.addEventListener("visibilitychange", onVis);
    const onMove = (e: PointerEvent) => { const r = wrap.getBoundingClientRect(); S.mxT = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)); };
    window.addEventListener("pointermove", onMove, { passive: true });

    const KEYMAP: Record<string, "l" | "r" | "j"> = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "j", KeyW: "j", Space: "j" };
    const onKey = (e: KeyboardEvent) => {
      if (mode !== "play") return;
      if (e.code === "Escape") { api.current?.stop(); return; }
      const k = KEYMAP[e.code];
      if (!k) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      api.current?.key(k, e.type === "keydown");
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);

    api.current = {
      play() {
        mode = "play"; setMode("play"); idle = 0; dist = 0; score = 0; nCoins = 0; nBugs = 0; pushHud();
        if (reduce) { S.night = S.target; }
        sync();
      },
      stop() { mode = "auto"; setMode("auto"); keys.l = keys.r = keys.j = false; sync(); },
      key(k, down) {
        if (k === "j") { if (down && !keys.j) keys.jp = true; keys.j = down; } else keys[k] = down;
        idle = 0;
      },
    };

    resize();
    if (reduce) { P.y = G; P.on = true; S.cam = P.x - W * 0.3; draw(); }
    sync();
    return () => {
      running = false; cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect(); mo.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey);
      ac?.close().catch(() => {});
    };
  }, [primary, accent, sign]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const toggleSound = () => {
    const v = !sound; setSound(v); soundOn.current = v;
    try { localStorage.setItem("gj-sound", v ? "1" : "0"); } catch { /* yok */ }
  };
  const hold = (k: "l" | "r" | "j") => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); api.current?.key(k, true); },
    onPointerUp: () => api.current?.key(k, false),
    onPointerLeave: () => api.current?.key(k, false),
    onPointerCancel: () => api.current?.key(k, false),
  });
  const pad = (v: number, n: number) => String(v).padStart(n, "0");

  return (
    <div ref={box} className="hero-world absolute inset-0" role="region" aria-label="Oynanabilir mini oyun: maskot Bit ile kampüste koş, jeton topla, hataları ez">
      <div className="hero-sky" aria-hidden><span className="sky-day" /><span className="sky-night" /></div>
      <canvas ref={cv} className="hero-canvas" aria-hidden onPointerDown={() => { if (mode === "play") { api.current?.key("j", true); setTimeout(() => api.current?.key("j", false), 140); } }} />

      <div className="absolute inset-x-0 bottom-0 z-20" style={{ height: "var(--ground, 56px)" }}>
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className={`hud-chip ${mode === "play" ? "" : "opacity-80"}`} aria-live="polite">
            <span className="hud-coin" aria-hidden />
            <span className="font-pixel tabular-nums"><span className="sr-only">Jeton </span>{pad(hud.coins, 2)}</span>
            <span className="hud-bug" aria-hidden />
            <span className="font-pixel tabular-nums"><span className="sr-only">Ezilen hata </span>{pad(hud.bugs, 2)}</span>
            <span className="hidden font-pixel tabular-nums sm:inline"><span className="opacity-60">SKOR</span> {pad(hud.score, 4)}</span>
            {mode === "auto" && <span className="hidden font-pixel text-[10px] opacity-60 md:inline">DEMO</span>}
          </div>

          {mode === "auto" ? (
            <button type="button" onClick={() => api.current?.play()} className="hud-play">
              <Gamepad2 className="h-4 w-4" aria-hidden /> <span>Oyna</span><span className="hidden text-[11px] opacity-60 sm:inline">· Bit&apos;i sen yönet</span>
            </button>
          ) : (
            <p className="hud-chip hidden text-[12px] md:flex" role="status">
              <kbd>←</kbd><kbd>→</kbd> koş <span className="opacity-40">·</span> <kbd>Boşluk</kbd> zıpla <span className="opacity-40">·</span> <kbd>Esc</kbd> çık
            </p>
          )}

          <div className="flex items-center gap-1.5">
            <button type="button" onClick={toggleSound} className="hud-icon" aria-pressed={sound} aria-label={sound ? "8-bit sesleri kapat" : "8-bit sesleri aç"}>
              {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            {mode === "play" && <button type="button" onClick={() => api.current?.stop()} className="hud-icon" aria-label="Oyundan çık"><X className="h-4 w-4" /></button>}
          </div>
        </div>
      </div>

      {mode === "play" && coarse && (
        <div className="absolute inset-x-0 z-20 flex justify-between px-4" style={{ bottom: "calc(var(--ground, 56px) + 12px)" }}>
          <div className="flex gap-2">
            <button type="button" className="hud-pad" aria-label="Sola koş" {...hold("l")}><ChevronLeft className="h-6 w-6" /></button>
            <button type="button" className="hud-pad" aria-label="Sağa koş" {...hold("r")}><ChevronRight className="h-6 w-6" /></button>
          </div>
          <button type="button" className="hud-pad" aria-label="Zıpla" {...hold("j")}><ChevronsUp className="h-6 w-6" /></button>
        </div>
      )}

      {toast && (
        <div key={toast.id} className="ach-toast" role="status" style={{ bottom: "calc(var(--ground, 56px) + 16px)" }}>
          <span className="ach-medal" aria-hidden>★</span>
          <span><span className="block font-pixel text-[10px] uppercase tracking-[0.14em] opacity-70">Başarım açıldı</span><span className="font-medium">{toast.text}</span></span>
        </div>
      )}
    </div>
  );
}
