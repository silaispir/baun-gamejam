/**
 * Jam masasındaki küçük oyunun kuralları: bölüm, fizik ve test oyuncusu. Saf işlevler; ekrandan ve React'ten bağımsız.
 * Bölüm 20×11 karedir. `#` blok, `o` ışık, `S` başlangıç, `D` kapı. Uzunluk birimi piksel, bir kare 8 pikseldir.
 */
export const COLS = 20, ROWS = 11, TILE = 8, STEP = 1 / 60;
const PW = 5, PH = 7, GRAVITY = 420, COYOTE = 0.08, BUFFER = 0.1;

export const DEFAULT_LEVEL = [
  "....................",
  "....................",
  "....................",
  "..............o.....",
  ".........o...###....",
  "........###.........",
  ".....o..............",
  "....###.............",
  "............o.......",
  "S..................D",
  "######..#####..#####",
];

export type Tuning = { jump: number; speed: number }; // sıçrama yüksekliği (kare), koşu hızı (kare/sn)
export const DEFAULT_TUNING: Tuning = { jump: 3.4, speed: 7 };
export type Input = { x: -1 | 0 | 1; jump: boolean };
export type State = { x: number; y: number; vy: number; ground: boolean; air: number; want: number; dir: 1 | -1; walk: number; got: number; t: number; falls: number; won: boolean };

export const cell = (lv: string[], c: number, r: number) => (r < 0 || r >= ROWS || c < 0 || c >= COLS ? "." : lv[r]![c]!);
export function find(lv: string[], ch: string) {
  const out: { c: number; r: number }[] = [];
  lv.forEach((row, r) => [...row].forEach((x, c) => { if (x === ch) out.push({ c, r }); }));
  return out;
}
/** Kareyi değiştirir; başlangıç ve kapı yerinde kalır. */
export function setCell(lv: string[], c: number, r: number, ch: "#" | "o" | ".") {
  const old = cell(lv, c, r);
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS || old === "S" || old === "D" || old === ch) return lv;
  return lv.map((row, i) => (i === r ? row.slice(0, c) + ch + row.slice(c + 1) : row));
}

export function start(lv: string[]): State {
  const s = find(lv, "S")[0] ?? { c: 0, r: 0 };
  return { x: s.c * TILE + 1.5, y: s.r * TILE + TILE - PH, vy: 0, ground: false, air: 0, want: 0, dir: 1, walk: 0, got: 0, t: 0, falls: 0, won: false };
}
export const lightsOf = (lv: string[]) => find(lv, "o");
const all = (n: number) => (1 << n) - 1;

function hits(lv: string[], x: number, y: number) {
  if (x < 0 || x + PW > COLS * TILE) return true;
  const c1 = Math.floor((x + PW - 0.001) / TILE), r1 = Math.floor((y + PH - 0.001) / TILE);
  for (let r = Math.floor(y / TILE); r <= r1; r++) for (let c = Math.floor(x / TILE); c <= c1; c++) if (cell(lv, c, r) === "#") return true;
  return false;
}

/** Oyunu bir adım (1/60 sn) ilerletir. Aynı girdiler her zaman aynı sonucu verir; test oyuncusu buna dayanır. */
export function step(s: State, inp: Input, lv: string[], tn: Tuning, lights = lightsOf(lv), door = find(lv, "D")[0]): State {
  if (s.won) return s;
  const n: State = { ...s, t: s.t + STEP };
  if (inp.x) { n.dir = inp.x; n.walk += tn.speed * STEP; }
  const dx = inp.x * tn.speed * TILE * STEP;
  if (dx) {
    if (!hits(lv, n.x + dx, n.y)) n.x += dx;
    else n.x = dx > 0 ? Math.floor((n.x + PW - 0.001) / TILE + 1) * TILE - PW : Math.ceil(n.x / TILE - 1 + 0.001) * TILE;
  }
  n.want = inp.jump ? BUFFER : Math.max(0, s.want - STEP);
  n.air = s.ground ? 0 : s.air + STEP;
  if (n.want > 0 && n.air <= COYOTE && s.vy >= 0) { n.vy = -Math.sqrt(2 * GRAVITY * tn.jump * TILE); n.want = 0; n.air = COYOTE + 1; }
  n.vy = Math.min(n.vy + GRAVITY * STEP, 220);
  const dy = n.vy * STEP;
  n.ground = false;
  if (!hits(lv, n.x, n.y + dy)) n.y += dy;
  else if (dy > 0) { n.y = Math.floor((n.y + PH + dy - 0.001) / TILE) * TILE - PH; n.vy = 0; n.ground = true; }
  else { n.y = Math.ceil((n.y + dy) / TILE) * TILE; n.vy = 0; }
  lights.forEach((l, i) => {
    if (!(n.got & (1 << i)) && n.x < l.c * TILE + 7 && n.x + PW > l.c * TILE + 1 && n.y < l.r * TILE + 7 && n.y + PH > l.r * TILE + 1) n.got |= 1 << i;
  });
  if (n.y > ROWS * TILE + 6) { // boşluğa düştü: başa döner, topladığı ışıklar kalır
    const b = start(lv);
    return { ...n, x: b.x, y: b.y, vy: 0, dir: 1, ground: false, air: 0, want: 0, falls: n.falls + 1 };
  }
  if (door && n.got === all(lights.length) && n.x < (door.c + 1) * TILE - 1 && n.x + PW > door.c * TILE + 1 && n.y < (door.r + 1) * TILE && n.y + PH > door.r * TILE) n.won = true;
  return n;
}

/** Sıçrama yayı: prototipteki noktalı çizgi. Ayaktan başlar, aynı yüksekliğe inene kadar sürer. */
export function jumpArc(s: State, tn: Tuning) {
  const v = Math.sqrt(2 * GRAVITY * tn.jump * TILE), T = (2 * v) / GRAVITY, pts: [number, number][] = [];
  for (let i = 1; i <= 16; i++) { const t = (T * i) / 16; pts.push([s.x + PW / 2 + s.dir * tn.speed * TILE * t, s.y + PH - v * t + 0.5 * GRAVITY * t * t]); }
  return pts;
}

/**
 * Test oyuncusu: bölümü bitiren girdi dizisini arar. Önce en yakın ışığa giderek hızlı dener, olmazsa bütün ışık
 * bileşimlerini gezer. Bulamazsa null döner (arama sınırlıdır; "kesin bitmez" demek değildir).
 */
const HOLD = 5;
const MOVES: Input[] = [{ x: 1, jump: false }, { x: -1, jump: false }, { x: 1, jump: true }, { x: -1, jump: true }, { x: 0, jump: false }, { x: 0, jump: true }];
export function solve(lv: string[], tn: Tuning, budget = 60000): Input[] | null {
  const lights = lightsOf(lv), door = find(lv, "D")[0];
  if (!door) return null;
  type Node = { s: State; up: Node | null; m: Input };
  let left = budget;
  const search = (root: State, done: (s: State) => boolean): Node | null => {
    const seen = new Set<number>(), q: Node[] = [{ s: root, up: null, m: MOVES[4]! }];
    for (let i = 0; i < q.length && left > 0; i++) {
      const node = q[i]!;
      for (const m of MOVES) {
        if (m.jump && !node.s.ground) continue;
        let s = node.s;
        for (let k = 0; k < HOLD && !s.won; k++) s = step(s, { x: m.x, jump: m.jump && k === 0 }, lv, tn, lights, door);
        if (s.falls > root.falls) continue;
        const key = ((s.got * 128 + Math.round(s.x / 2)) * 128 + Math.round(s.y / 2) + 8) * 64 + Math.round(s.vy / 16) + 20;
        if (seen.has(key)) continue;
        seen.add(key); left--;
        const next = { s, up: node, m };
        if (done(s)) return next;
        q.push(next);
      }
    }
    return null;
  };
  const path = (n: Node) => { const out: Input[] = []; for (let k: Node | null = n; k?.up; k = k.up) for (let i = HOLD - 1; i >= 0; i--) out.push({ x: k.m.x, jump: k.m.jump && i === 0 }); return out.reverse(); };
  let s = start(lv), inputs: Input[] = [];
  while (!s.won) {
    const from = s.got, hit = search(s, (x) => x.won || x.got !== from);
    if (!hit) break;
    inputs = inputs.concat(path(hit)); s = hit.s;
  }
  if (s.won) return inputs;
  left = budget;
  const full = search(start(lv), (x) => x.won);
  return full && path(full);
}
