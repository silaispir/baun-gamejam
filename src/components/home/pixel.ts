/**
 * Ana sayfa piksel dünyasının ortak varlıkları: maskot "Bit", jeton, böcek (bug) çizimleri ve 3x5 piksel yazı tipi.
 * Hepsi özgün; tuvale (canvas) veya SVG'ye 1 piksel = 1 birim olarak çizilir.
 */

// Maskot "Bit": anten + ekran yüzlü robot. 1 gövde, 2 ekran, 3 anten ucu, 4 göz, 5 göğüs paneli, 6 ayak
export const BIT = {
  idle: [
    "....33....",
    "....1.....",
    ".11111111.",
    "1122222211",
    "1124224211",
    "1122222211",
    ".11111111.",
    "..155551..",
    ".11111111.",
    "..111111..",
    "..11..11..",
    "..66..66..",
  ],
  runA: [
    "....33....",
    "....1.....",
    ".11111111.",
    "1122222211",
    "1124224211",
    "1122222211",
    ".11111111.",
    "..155551..",
    ".11111111.",
    "..111111..",
    ".11....11.",
    ".66....66.",
  ],
  runB: [
    "....33....",
    "....1.....",
    ".11111111.",
    "1122222211",
    "1124224211",
    "1122222211",
    ".11111111.",
    "..155551..",
    ".11111111.",
    "..111111..",
    "...1111...",
    "...66.66..",
  ],
  jump: [
    "....33....",
    "....1.....",
    ".11111111.",
    "1122222211",
    "1124224211",
    "1122222211",
    ".11111111.",
    "1.155551.1",
    "1111111111",
    "..111111..",
    ".11....11.",
    "..........",
  ],
};

export const COIN = [
  [".ooo.", "oywyo", "oyyyo", "oyyyo", ".ooo."],
  ["..o..", ".oyo.", ".owo.", ".oyo.", "..o.."],
  ["..o..", "..o..", "..y..", "..o..", "..o.."],
  ["..o..", ".oyo.", ".owo.", ".oyo.", "..o.."],
];

export const BUG = [
  ["..d.d..", ".rrrrr.", "rrkrkrr", "rrrrrrr", ".d.d.d."],
  ["..d.d..", ".rrrrr.", "rrkrkrr", "rrrrrrr", "d.d.d.d"],
];
export const BUG_SQUASHED = [".......", ".......", ".......", "rrkrkrr", "drrrrrd"];

/** 3x5 piksel yazı tipi (büyük harf + rakam). Türkçe harfler işaretle çizilir. */
export const FONT: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "111"], "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"], "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"], "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"], "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"], "9": ["111", "101", "111", "001", "111"],
  A: ["010", "101", "111", "101", "101"], B: ["110", "101", "110", "101", "110"],
  C: ["011", "100", "100", "100", "011"], D: ["110", "101", "101", "101", "110"],
  E: ["111", "100", "110", "100", "111"], F: ["111", "100", "110", "100", "100"],
  G: ["011", "100", "101", "101", "011"], H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"], J: ["001", "001", "001", "101", "010"],
  K: ["101", "101", "110", "101", "101"], L: ["100", "100", "100", "100", "111"],
  M: ["101", "111", "111", "101", "101"], N: ["110", "101", "101", "101", "101"],
  O: ["010", "101", "101", "101", "010"], P: ["110", "101", "110", "100", "100"],
  R: ["110", "101", "110", "101", "101"], S: ["011", "100", "010", "001", "110"],
  T: ["111", "010", "010", "010", "010"], U: ["101", "101", "101", "101", "111"],
  V: ["101", "101", "101", "101", "010"], Y: ["101", "101", "010", "010", "010"],
  Z: ["111", "001", "010", "100", "111"], "+": ["000", "010", "111", "010", "000"],
  "!": ["010", "010", "010", "000", "010"], ":": ["000", "010", "000", "010", "000"],
  ".": ["000", "000", "000", "000", "010"], "-": ["000", "000", "111", "000", "000"],
  "•": ["000", "000", "010", "000", "000"], " ": ["000", "000", "000", "000", "000"],
  "/": ["001", "001", "010", "100", "100"],
};
const MARKS: Record<string, { base: string; above?: string; below?: string }> = {
  "Ş": { base: "S", below: "010" }, "Ç": { base: "C", below: "010" }, "Ü": { base: "U", above: "101" },
  "Ö": { base: "O", above: "101" }, "Ğ": { base: "G", above: "111" }, "İ": { base: "I", above: "010" },
};

/** Piksel yazıyı (x,y) sol-üstten çizer; genişliği döndürür. */
export function pixelText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  let cx = x;
  for (const ch of text) {
    const mark = MARKS[ch];
    const g = FONT[mark ? mark.base : ch] ?? FONT[" "];
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j][i] === "1") ctx.fillRect(cx + i, y + j, 1, 1);
    if (mark?.above) for (let i = 0; i < 3; i++) if (mark.above[i] === "1") ctx.fillRect(cx + i, y - 2, 1, 1);
    if (mark?.below) for (let i = 0; i < 3; i++) if (mark.below[i] === "1") ctx.fillRect(cx + i, y + 6, 1, 1);
    cx += 4;
  }
  return cx - x;
}
export const textWidth = (t: string) => [...t].length * 4;

/** Karakter dizisi çizimi: harf → renk eşlemesiyle, isteğe bağlı yatay çevirme. */
export function drawSprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, pal: Record<string, string>, flip = false) {
  for (let j = 0; j < rows.length; j++) {
    const r = rows[j];
    for (let i = 0; i < r.length; i++) {
      const ch = r[flip ? r.length - 1 - i : i];
      if (ch === ".") continue;
      const c = pal[ch];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(h: string): [number, number, number] {
  const s = h.replace("#", "");
  const n = parseInt(s.length === 3 ? s.split("").map((c) => c + c).join("") : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(a: string, b: string, t: number) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const c = (i: number) => Math.round(A[i] + (B[i] - A[i]) * t);
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}

/** SVG için: her renk tek bir <path> (yüzlerce <rect> yerine) — HTML boyutunu küçük tutar. */
export function spritePaths(rows: string[], pal: Record<string, string>) {
  const by: Record<string, string> = {};
  rows.forEach((row, y) => [...row].forEach((ch, x) => { const f = pal[ch]; if (ch !== "." && f) by[f] = (by[f] ?? "") + `M${x} ${y}h1v1h-1z`; }));
  return Object.entries(by).map(([fill, d]) => ({ d, fill }));
}
