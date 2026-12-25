import { COLS, ROWS, TILE, cell, find, jumpArc, lightsOf, type State, type Tuning } from "./jam-game";
import { drawGirl } from "./jam-girl";

export type StageKey = "eskiz" | "prototip" | "oyun";
export type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string };
export type Scene = { lv: string[]; s: State; tn: Tuning; tick: number; cursor: { c: number; r: number } | null; sparks: Spark[]; calm: boolean; upto: number };
type G = CanvasRenderingContext2D;
export const W = COLS * TILE, H = ROWS * TILE;
const rnd = (n: number) => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
let PX = 4; // bir oyun biriminin ekran pikseli; kenarlar tam piksele oturur, bulanıklaşmaz
const snap = (v: number) => Math.round(v * PX) / PX;
const box = (g: G, x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(snap(x), snap(y), snap(x + w) - snap(x), snap(y + h) - snap(y)); };
const each = (lv: string[], upto: number, f: (c: number, r: number) => void) => { for (let c = 0; c < Math.min(COLS, upto); c++) for (let r = 0; r < ROWS; r++) if (lv[r]![c] === "#") f(c, r); };

/** Eskiz: kareli kâğıt, kurşun kalem. */
function sketch(g: G, { lv, s, cursor, upto }: Scene) {
  box(g, 0, 0, W, H, "#fdfefe");
  g.lineWidth = 0.18; g.strokeStyle = "#bcd3e8"; g.beginPath();
  for (let c = 0; c <= COLS; c++) { g.moveTo(c * TILE, 0); g.lineTo(c * TILE, H); }
  for (let r = 0; r <= ROWS; r++) { g.moveTo(0, r * TILE); g.lineTo(W, r * TILE); }
  g.stroke();
  g.strokeStyle = "#2b3468"; g.lineCap = "round";
  const line = (x1: number, y1: number, x2: number, y2: number, k: number, w = 0.55) => { // elle çizilmiş gibi hafif titrek
    const j = (n: number) => (rnd(k + n) - 0.5) * 0.9;
    g.lineWidth = w; g.beginPath(); g.moveTo(x1 + j(1), y1 + j(2)); g.quadraticCurveTo((x1 + x2) / 2 + j(3), (y1 + y2) / 2 + j(4), x2 + j(5), y2 + j(6)); g.stroke();
  };
  each(lv, upto, (c, r) => {
    const x = c * TILE, y = r * TILE, k = c * 31 + r * 7;
    for (let i = 1; i < 4; i++) line(x + i * 2.4, y + 0.6, x + i * 2.4 - 2, y + TILE - 0.6, k + i * 5, 0.22);
    if (cell(lv, c, r - 1) !== "#") { line(x, y, x + TILE, y, k + 40); line(x, y, x + TILE, y, k + 46, 0.3); }
    if (cell(lv, c, r + 1) !== "#") line(x, y + TILE, x + TILE, y + TILE, k + 50);
    if (cell(lv, c - 1, r) !== "#") line(x, y, x, y + TILE, k + 60);
    if (cell(lv, c + 1, r) !== "#") line(x + TILE, y, x + TILE, y + TILE, k + 70);
  });
  for (const l of lightsOf(lv)) {
    if (l.c >= upto) continue;
    const x = l.c * TILE + 4, y = l.r * TILE + 4, k = l.c * 13 + l.r;
    g.fillStyle = "#ffe08a"; g.beginPath(); g.arc(x + 0.3, y + 0.2, 1.9, 0, 7); g.fill();
    g.lineWidth = 0.5; g.beginPath(); g.arc(x, y, 2, 0.2, 6.6); g.stroke();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; line(x + Math.cos(a) * 2.9, y + Math.sin(a) * 2.9, x + Math.cos(a) * 3.7, y + Math.sin(a) * 3.7, k + i, 0.35); }
  }
  const d = find(lv, "D")[0];
  if (d && d.c < upto) { const x = d.c * TILE, y = d.r * TILE; line(x + 1.3, y + 8, x + 1.3, y - 2, 5); line(x + 1.3, y - 2, x + 6.8, y - 2, 6); line(x + 6.8, y - 2, x + 6.8, y + 8, 7); line(x + 5.4, y + 3, x + 5.6, y + 3.2, 8, 1); }
  const x = s.x + 2.5, y = s.y; // kahramanın eskizi
  g.lineWidth = 0.55; g.beginPath(); g.arc(x, y + 0.6, 1.5, 0, 6.6); g.stroke();
  line(x, y + 2.1, x, y + 4.8, 1); line(x, y + 3, x - 1.8, y + 4.2, 2); line(x, y + 3, x + 1.8, y + 2.2, 3); line(x, y + 4.8, x - 1.4, y + 7, 4); line(x, y + 4.8, x + 1.5, y + 7, 9);
  line(x - 1.2, y, x - 3, y + 2.4, 11, 0.7); line(x - 0.2, y + 3.6, x - 1.7, y + 5.4, 12); line(x + 0.2, y + 3.6, x + 1.7, y + 5.4, 13); line(x - 1.7, y + 5.4, x + 1.7, y + 5.4, 14);
  if (cursor) { g.fillStyle = "rgba(255,205,80,0.45)"; g.fillRect(cursor.c * TILE, cursor.r * TILE, TILE, TILE); g.lineWidth = 0.6; g.strokeStyle = "#3a49a8"; g.strokeRect(cursor.c * TILE + 0.3, cursor.r * TILE + 0.3, TILE - 0.6, TILE - 0.6); }
}

/** Prototip: gri kutular, çarpışma çizgileri ve sıçrama yayı. */
function proto(g: G, { lv, s, tn, upto }: Scene) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) box(g, c * TILE, r * TILE, TILE, TILE, (c + r) % 2 ? "#dde3ee" : "#e5eaf3");
  each(lv, upto, (c, r) => { const x = c * TILE, y = r * TILE; box(g, x, y, TILE, TILE, "#8f99b3"); box(g, x, y, TILE, 1, "#b3bbd0"); box(g, x + TILE - 0.35, y, 0.35, TILE, "#7a849f"); });
  const lights = lightsOf(lv), got = lights.filter((_, i) => s.got & (1 << i)).length;
  lights.forEach((l, i) => { if (!(s.got & (1 << i))) { box(g, l.c * TILE + 2, l.r * TILE + 2, 4, 4, "#f0b429"); g.lineWidth = 0.35; g.strokeStyle = "#8a6206"; g.strokeRect(l.c * TILE + 1, l.r * TILE + 1, 6, 6); } });
  const d = find(lv, "D")[0];
  if (d) box(g, d.c * TILE + 1, d.r * TILE - 2, 6, 10, got === lights.length ? "#3d9a6b" : "#c25a4b");
  if (!s.won) jumpArc(s, tn).forEach(([x, y], i) => { if (x > 0 && x < W) box(g, x - 0.6, y - 0.6, 1.2, 1.2, i === 7 ? "#c2452d" : "#3a49a8"); });
  box(g, s.x, s.y, 5, 7, "#3a49a8"); box(g, s.x + (s.dir > 0 ? 3 : 1), s.y + 1.5, 1, 1.5, "#fff");
  g.lineWidth = 0.35; g.strokeStyle = "#10163f"; g.strokeRect(s.x, s.y, 5, 7);
}

/** Oyun: gece kampüsü. Toplanan her ışıkla binanın pencereleri yanar. */
function game(g: G, { lv, s, tick, sparks, calm, upto }: Scene) {
  const lights = lightsOf(lv), got = lights.filter((_, i) => s.got & (1 << i)).length, lit = lights.length ? got / lights.length : 1, t = calm ? 0 : tick;
  ["#0f1336", "#141a44", "#1a2153", "#212a62", "#2a3570", "#36427f"].forEach((c, i) => box(g, 0, i * 15, W, 16, c));
  for (let i = 0; i < 34; i++) if (Math.sin(t / 600 + i * 5) > -0.5) box(g, Math.floor(rnd(i) * W), Math.floor(rnd(i + 50) * 44), 1, 1, "#cfd8f5");
  box(g, 137, 8, 9, 9, "#f3efd8"); box(g, 136, 10, 11, 5, "#f3efd8"); box(g, 139, 7, 5, 11, "#f3efd8"); box(g, 141, 9, 3, 2, "#dcd6b8"); box(g, 138, 13, 2, 2, "#dcd6b8");
  // arkadaki bina
  box(g, 14, 32, 132, 56, "#262e63"); box(g, 12, 29, 136, 3, "#4a3358"); box(g, 68, 20, 24, 68, "#2b3470"); box(g, 66, 17, 28, 3, "#4a3358");
  for (let r = 0, n = 0; r < 4; r++) for (let c = 0; c < 13; c++, n++) {
    const x = 18 + c * 10, y = 36 + r * 11, on = (n * 7) % 52 < lit * 52;
    if (c === 5 || c === 6) continue;
    box(g, x, y, 5, 6, on ? (n % 5 === 0 ? "#6cc4ea" : "#d9b661") : "#1a2150");
    if (on && n % 4 === 1) box(g, x + 1 + (Math.sin(t / 900 + n) > 0 ? 1 : 0), y + 3, 2, 3, "#4b3a55");
  }
  box(g, 0, 0, W, H, `rgba(10,13,40,${0.34 * (1 - lit)})`);
  each(lv, upto, (c, r) => {
    const x = c * TILE, y = r * TILE, top = cell(lv, c, r - 1) !== "#", k = c * 17 + r * 5;
    if (r === ROWS - 1) {
      box(g, x, y, TILE, TILE, "#3a3047"); box(g, x + Math.floor(rnd(k) * 6), y + 4, 2, 1, "#54445f"); box(g, x + Math.floor(rnd(k + 3) * 6), y + 6, 1, 1, "#54445f");
      if (top) { box(g, x, y, TILE, 2, "#4f9a5a"); box(g, x + Math.floor(rnd(k + 1) * 6), y - 1, 1, 1, "#79c46a"); box(g, x + Math.floor(rnd(k + 2) * 7), y + 2, 2, 1, "#4f9a5a");
        if (rnd(k + 9) > 0.55 && cell(lv, c, r - 1) === ".") { const fx = x + 1 + Math.floor(rnd(k + 4) * 5), fc = ["#ef5d74", "#fff6dc", "#6cc4ea"][k % 3]!; box(g, fx + 0.5, y - 1.5, 0.5, 1.5, "#4f9a5a"); box(g, fx, y - 2.5, 1.5, 0.5, fc); box(g, fx + 0.5, y - 3, 0.5, 1.5, fc); box(g, fx + 0.5, y - 2.5, 0.5, 0.5, "#ffd257"); } }
    } else {
      box(g, x, y, TILE, TILE, "#6b5f8f"); box(g, x, y + 5, TILE, 1, "#554a78"); box(g, x + (r % 2 ? 2 : 5), y + 2, 1, 3, "#554a78"); box(g, x, y + 7, TILE, 1, "#3f365e");
      if (top) { box(g, x, y, TILE, 2, "#dd6a4e"); box(g, x, y + 2, TILE, 1, "#a8432f"); }
    }
  });
  const glow = (x: number, y: number, k: number) => { for (const [q, a] of [[11, 0.07], [8, 0.1], [5, 0.16]] as const) { const z = Math.round(q * k); g.fillStyle = `rgba(255,224,138,${a})`; g.fillRect(x - z, y - z + 2, z * 2, z * 2 - 4); g.fillRect(x - z + 2, y - z, z * 2 - 4, z * 2); } };
  const d = find(lv, "D")[0];
  if (d) {
    const x = d.c * TILE, y = d.r * TILE, open = lit === 1;
    if (open) glow(x + 4, y + 2, 1.1);
    box(g, x, y - 9, 8, 17, "#4a3358"); box(g, x + 1, y - 8, 6, 16, open ? "#ffe08a" : "#2b2548"); if (open) box(g, x + 1, y + 6, 6, 2, "#fff3c4"); else box(g, x + 5, y + 2, 1, 1, "#d9b661");
  }
  lights.forEach((l, i) => {
    if (s.got & (1 << i)) return;
    const x = l.c * TILE + 4, y = l.r * TILE + 4 + Math.round(Math.sin(t / 320 + i * 2));
    glow(x, y, 1 + 0.08 * Math.sin(t / 260 + i)); box(g, x - 1, y - 4, 2, 5, "#ffe08a"); box(g, x - 1.5, y - 3.5, 3, 4, "#ffe08a"); box(g, x - 2, y - 3, 4, 2.5, "#ffe08a"); box(g, x - 1.5, y - 3, 1, 1.5, "#fff"); box(g, x - 0.5, y - 1, 0.5, 2, "#e2a83c"); box(g, x + 0.5, y - 1, 0.5, 2, "#e2a83c"); box(g, x - 1, y + 1, 2, 0.5, "#cfd8f5"); box(g, x - 1, y + 1.5, 2, 0.5, "#7a86bd"); box(g, x - 1, y + 2, 2, 0.5, "#cfd8f5"); box(g, x - 0.5, y + 2.5, 1, 0.5, "#7a86bd");
  });
  glow(Math.round(s.x) + 2, Math.round(s.y) + 1, 1);
  drawGirl(g, s, tick, calm, PX);
  for (const p of sparks) box(g, Math.round(p.x), Math.round(p.y), 1, 1, p.color);
}

const DRAW = { eskiz: sketch, prototip: proto, oyun: game };
/** Aşamayı çizer. `from` verilirse eski görünüm sağa doğru yenisine dönüşür (`mix` 0–1). */
export function drawStage(cv: HTMLCanvasElement, stage: StageKey, scene: Scene, from?: StageKey, mix = 1) {
  const w = cv.clientWidth;
  if (!w) return;
  const S = Math.max(2, Math.round((w * Math.min(2, window.devicePixelRatio || 1)) / W));
  if (cv.width !== W * S) { cv.width = W * S; cv.height = H * S; }
  PX = S;
  const g = cv.getContext("2d");
  if (!g) return;
  g.setTransform(S, 0, 0, S, 0, 0);
  if (from && mix < 1) {
    DRAW[from](g, scene);
    g.save(); g.beginPath();
    for (let r = 0; r < ROWS; r++) g.rect(0, r * TILE, Math.max(0, Math.floor(mix * (COLS + 4) - rnd(r + 3) * 4) * TILE), TILE); // kare kare ilerleyen kenar
    g.clip(); DRAW[stage](g, scene); g.restore();
  } else DRAW[stage](g, scene);
}
