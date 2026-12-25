import type { State } from "./jam-game";

/**
 * Oyunun kahramanı: turuncu saçlı, sarı kapüşonlu öğrenci. 14×18 pikseldir, sağa bakar; çarpışma kutusundan büyük çizilir ki yüzü seçilsin.
 * Gövde ortaktır; bacaklar, kollar ve at kuyruğu harekete göre değişir.
 */
const COLOR: Record<string, string> = {
  h: "#a34a32", H: "#d0703f", s: "#ffd3ae", S: "#e8a583", e: "#1d2347", b: "#f49a8c", m: "#c4594f",
  y: "#ffd257", Y: "#e0a136", w: "#fff6dc", k: "#5a78e6", K: "#3d55b8", r: "#ef5d74", R: "#b93c58",
};
const HEAD = [
  "....hhhhhh....",
  "...hHHHHhhh...",
  "..hHHHhhhhhh..",
  "..hHhhhshhsh..",
  "..hhhsssssss..",
  "..hhsssesses..",
  "..hhsssesses..",
  "...hsbssssbs..",
  "....ssssmss...",
];
const BLINK = [...HEAD.slice(0, 5), "..hhssssssss..", "..hhsssSssSs..", ...HEAD.slice(7)];
const BODY = [
  "....yywwyy....",
  "...yyyyyyyy...",
  "...yyyYyyyy...",
  "...YyyyyyyY...",
  "...kkkkkkkk...",
  "..kkKkkkKkkk..",
];
const LEGS = {
  dur: ["....ss..ss....", "....ww..ww....", "....rrr.rrr..."],
  kos: [
    ["....sss.sss...", "..wss.....sw..", "..rr......rrr."],
    [".....ssss.....", "....wsss......", "....rr.rrr...."],
    ["....sss.ss....", "...ss....ww...", "..rrw....rrr.."],
    [".....ssss.....", "......ssw.....", ".....rrrrr...."],
  ],
  zipla: ["....sss.sss...", "...wss...sw...", "...rr....rrr.."],
  dus: ["....ss...ss...", "...ww....ww...", "...rrr...rrr.."],
};
/** At kuyruğu: tokadan başlayan parçalar; her sayı çifti bir önceki parçaya göre sol-aşağı kaymadır. */
const TAIL: Record<string, [number, number][]> = {
  dur: [[0, 0], [-1, 1], [-1, 3], [-1, 5], [0, 7]],
  kos: [[0, 0], [-2, 0], [-4, 1], [-6, 1], [-7, 2]],
  zipla: [[0, 0], [-1, 2], [-2, 4], [-2, 6], [-1, 8]],
  dus: [[0, 0], [-2, -1], [-3, -3], [-4, -5], [-4, -6]],
};

export function drawGirl(g: CanvasRenderingContext2D, s: State, tick: number, calm: boolean, scale: number) {
  const run = s.ground && !s.won && s.walk !== last.walk;
  if (s.walk !== last.walk) { last.walk = s.walk; last.at = tick; }
  const moving = run || (s.ground && !s.won && tick - last.at < 60);
  const cheer = s.won, pose = !s.ground && s.vy !== 0 && !cheer ? (s.vy < 0 ? "zipla" : "dus") : moving ? "kos" : "dur";
  const f = Math.floor(s.walk * 1.6) % 4, beat = calm ? 0 : Math.floor(tick / 260) % 2;
  const hop = cheer && !calm ? Math.abs(Math.sin(tick / 130)) * 5 : 0;
  const bob = pose === "kos" ? f % 2 : pose === "dur" && !cheer ? beat : 0; // koşarken ve nefes alırken baş oynar
  const q = Math.max(1, Math.round(scale * 0.75)); // bir karakter pikseli, ekran pikseli cinsinden
  const ox = Math.round((s.x + 2.5) * scale) - 7 * q, oy = Math.round((s.y + 7) * scale) - (18 + Math.round(hop)) * q, flip = s.dir < 0;
  const px = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = COLOR[c]!; g.fillRect((ox + (flip ? 14 - x - w : x) * q) / scale, (oy + y * q) / scale, (w * q) / scale, (h * q) / scale); };
  const rows = (r: string[], y: number) => r.forEach((row, i) => { for (let x = 0; x < 14; x++) { const c = row[x]!; if (c !== ".") px(x, y + i, 1, 1, c); } });

  const flow = pose === "kos";
  const tail = TAIL[pose]!.map(([dx, dy], i) => [dx, 3 + dy + bob + (flow && !calm ? Math.round(Math.sin(tick / 90 - i * 0.9) * Math.min(i, 2) * 0.6) : 0), i === 4 ? 2 : 3] as const);
  for (const [x, y, w] of tail) px(x, y, w, w, "h");
  for (const [x, y, w] of tail) if (flow) px(x, y, w, 1, "H"); else px(x + 1, y, 1, 2, "H");
  // arka kol
  if (pose === "kos") { const a = f < 2 ? -1 : 2; px(3 + a, 10, 2, 3, "Y"); px(3 + a, 13, 2, 1, "s"); }
  rows(pose === "kos" ? LEGS.kos[f]! : LEGS[pose as "dur" | "zipla" | "dus"], 15);
  rows(BODY, 9);
  rows(pose === "dur" && !cheer && !calm && tick % 3400 < 130 ? BLINK : HEAD, bob);
  px(1, 3 + bob, 2, 3, "r"); px(2, 4 + bob, 1, 1, "R"); // toka
  // ön kol
  if (cheer) { px(11, 9, 2, 2, "Y"); px(12, 8, 2, 1, "Y"); px(13, 6, 2, 2, "s"); px(1, 9, 2, 2, "Y"); px(0, 8, 2, 1, "Y"); px(-1, 6, 2, 2, "s"); }
  else if (pose === "zipla") { px(11, 9, 2, 2, "Y"); px(12, 8, 2, 1, "Y"); px(13, 6, 2, 2, "s"); }
  else if (pose === "dus") { px(11, 9, 3, 2, "Y"); px(13, 8, 2, 2, "s"); px(1, 9, 2, 2, "Y"); px(0, 8, 2, 2, "s"); }
  else if (pose === "kos") { const a = f < 2 ? 2 : -2; px(6 + a, 10, 2, 3, "Y"); px(6 + a + (a > 0 ? 1 : -1), 13, 2, 1, "s"); }
  else { px(2, 10, 1, 3, "Y"); px(11, 10, 1, 3, "Y"); px(2, 13, 1, 1, "s"); px(11, 13, 1, 1, "s"); }
}
const last = { walk: 0, at: -1e9 };
