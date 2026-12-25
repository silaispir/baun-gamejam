/*
 * Piksel kampüs: Çağış Yerleşkesi'nin düşük çözünürlüklü canvas sahnesi.
 * Tek girdi günün saatidir (0–24); gökyüzü, güneş/ay, pencereler ve yürüyen öğrenciler buna göre değişir.
 * Bağımlılıksız ve saf: aynı girdiler aynı kareyi çizer.
 */

type RGB = [number, number, number];

/** Gökyüzü anahtar kareleri: [saat, tepe rengi, ufuk rengi] */
const SKY: [number, string, string][] = [
  [0, "#0d1238", "#27346e"], [4.5, "#141a4a", "#3d4a86"], [6.5, "#5a5fa8", "#ffb48a"], [8.5, "#7cc6e8", "#e4f3ee"],
  [16, "#6cbce4", "#dff1ec"], [18.3, "#5b58a6", "#ff9d6e"], [20, "#2a2a66", "#9a5a86"], [22, "#0f1540", "#2c3872"], [24, "#0d1238", "#27346e"],
];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BANDS = 9;

const hex = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i]! - v) * t) as RGB;
const css = (c: RGB) => `rgb(${c.map(Math.round).join(",")})`;
const rnd = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

export function skyAt(hour: number): [RGB, RGB] {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < SKY.length; i++) {
    const p = SKY[i - 1]!, q = SKY[i]!;
    if (h <= q[0]) { const t = (h - p[0]) / (q[0] - p[0]); return [mix(hex(p[1]), hex(q[1]), t), mix(hex(p[2]), hex(q[2]), t)]; }
  }
  return [hex(SKY[0]![1]), hex(SKY[0]![2])];
}

/** Gün ışığı 0 (gece) – 1 (öğle) */
export const daylight = (hour: number) => Math.max(0, Math.min(1, (Math.cos(((hour - 13) / 24) * 2 * Math.PI) + 0.35) / 1.1));
/** Sahnenin üstündeki yazının rengi: gündüz lacivert, akşam ve gece beyaz */
export const inkFor = (hour: number) => (daylight(hour) > 0.62 ? "#1d2347" : "#ffffff");
/** JS gelmeden önce tuvalin yerini tutan gökyüzü */
export const skyCss = (hour: number) => { const [a, b] = skyAt(hour); return `linear-gradient(${css(a)}, ${css(b)} 80%)`; };

/** Bir anın İstanbul saatindeki ondalık karşılığı (13.30 → 13,5) */
export function istanbulHour(d: Date) {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d).split(":").map(Number);
  return h! + m! / 60;
}

export type DrawOptions = { hour: number; px: number; tick: number; roof?: string; drift?: number; party?: boolean };
type SkyCache = { key: string; img: ImageData };
const skyCache = new WeakMap<HTMLCanvasElement, SkyCache>();

export function drawCampus(cv: HTMLCanvasElement, { hour, px, tick, roof = "#dd6a4e", drift = 0, party = false }: DrawOptions) {
  const box = cv.getBoundingClientRect();
  const W = Math.max(1, Math.ceil(box.width / px)), H = Math.max(1, Math.ceil(box.height / px));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext("2d");
  if (!g || box.width === 0) return;
  const h = ((hour % 24) + 24) % 24, [a, b] = skyAt(h), lum = daylight(h), hz = H * 0.8;

  // Gökyüzü: 9 bantlı degrade, Bayer matrisiyle noktalanır (saat değişmedikçe yeniden hesaplanmaz)
  const key = `${W}x${H}@${h.toFixed(2)}`;
  let sky = skyCache.get(cv);
  if (sky?.key !== key) {
    const img = g.createImageData(W, H), bands = Array.from({ length: BANDS + 2 }, (_, i) => mix(a, b, Math.min(1, i / BANDS)));
    for (let y = 0; y < H; y++) {
      const f = Math.min(1, y / hz) * BANDS, l = Math.floor(f), frac = f - l;
      for (let x = 0; x < W; x++) {
        const c = bands[frac > (BAYER[(y % 4) * 4 + (x % 4)]! + 0.5) / 16 ? l + 1 : l]!, i = (y * W + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
      }
    }
    sky = { key, img };
    skyCache.set(cv, sky);
  }
  g.putImageData(sky.img, 0, 0);

  const R = (x: number, y: number, w: number, q: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(q)); };
  const tint = (c: string) => css(mix(mix(hex(c), a, 0.62 * (1 - lum)), b, 0.12));

  if (lum < 0.35) {
    for (let i = 0; i < 90; i++) if (Math.sin(tick / 500 + i * 9) > -0.6) R(rnd(i) * W, rnd(i + 99) * H * 0.6, 1, 1, `rgba(255,255,235,${Math.min(1, (0.35 - lum) * 2.4)})`);
    const s = (tick / 1000) % 11; // on bir saniyede bir kayan yıldız
    if (s < 0.7) for (let k = 0; k < 7; k++) R(W * 0.9 - s * W * 0.35 + k * 2, H * 0.1 + s * H * 0.2 - k, 1, 1, `rgba(255,255,235,${1 - k / 7})`);
  }
  const disc = (cx: number, cy: number, q: number, c: string) => {
    g.fillStyle = c;
    for (let y = -q; y <= q; y++) { const w = Math.floor(Math.sqrt(q * q - y * y)); g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); }
  };
  const small = H < 90, arc = (p: number): [number, number] => [W < 150 ? W * (0.72 + p * 0.2) : W * (0.42 + p * 0.54), H * (0.72 - Math.sin(p * Math.PI) * 0.52)];
  if (h > 5.5 && h < 19) { const [x, y] = arc((h - 5.5) / 13.5), r = small ? 7 : 12; disc(x, y, r, "#ffd76a"); disc(x, y, r - 3, "#fff0b0"); }
  const mp = ((h + 24 - 18.5) % 24) / 12;
  if (mp < 1) { const [x, y] = arc(mp), r = small ? 5 : 8; disc(x, y, r, "#f3efd8"); disc(x + r / 2, y - 2, r - 1, css(mix(a, b, Math.max(0, y / hz)))); }

  // Bulutlar yazının olmadığı sağ yarıda gezer
  const cs = small ? 0.6 : 1, cloud = css(mix(b, [255, 255, 255], 0.25 + 0.4 * lum));
  if (W >= 150) for (let i = 0; i < 5; i++) { // telefonda yazı tüm genişliği kaplar, bulut çizilmez
    const x = W * 0.44 + ((rnd(i + 5) * W * 0.8 + drift * (4 + i * 2) + (tick / 1000) * 0.6) % (W * 0.75)), y = H * (0.12 + rnd(i + 40) * 0.3);
    R(x, y, 34 * cs, 4 * cs, cloud); R(x + 7 * cs, y - 4 * cs, 18 * cs, 4 * cs, cloud); R(x + 13 * cs, y - 7 * cs, 8 * cs, 3 * cs, cloud);
  }
  if (lum > 0.5 && W >= 150) for (let i = 0; i < 4; i++) { // gündüz kuşlar (yazının sağında)
    const x = W * 0.46 + (((tick / 1000) * 5 + i * 9 + (i % 2) * 5) % (W * 0.6)), y = H * 0.3 + (i % 2) * 4 + Math.sin(tick / 900 + i) * 2, up = Math.floor(tick / 220 + i) % 2;
    R(x, y, 1, 1, "#33406f"); R(x - 1, y - (up ? 1 : 0), 1, 1, "#33406f"); R(x + 1, y - (up ? 1 : 0), 1, 1, "#33406f");
  }

  const ridge = (base: number, amp: number, s: number, c: string) => {
    for (let x = 0; x < W; x++) R(x, base - amp * (0.5 + 0.5 * Math.sin(x * s + base)) - amp * 0.45 * Math.sin(x * s * 2.7 + 1) - Math.floor(rnd(Math.floor(x / 3) + base) * 3), 1, H, c);
  };
  ridge(H * 0.68, H * 0.1, 0.017, css(mix(b, hex("#3d5a80"), 0.45)));
  ridge(H * 0.74, H * 0.06, 0.03, tint("#3f7a78"));

  const G = H * 0.82;
  R(0, G, W, H, tint("#5f9d5c"));
  for (let i = 0; i < W / 3; i++) R(rnd(i) * W, G + 2 + rnd(i + 7) * H * 0.18, 2, 1, tint("#79b765"));
  const pine = (x: number, y: number, s: number) => {
    R(x - 1, y - 3, 2, 4, tint("#6b4a3a"));
    for (let k = 0; k < 4; k++) { const w = s * (1 - k * 0.22); R(x - w / 2, y - 4 - k * s * 0.36 - s * 0.3, w, s * 0.36, tint(k % 2 ? "#2c6a58" : "#235a4c")); }
  };
  const ps = small ? 0.7 : 1;
  for (let i = 0; i < W / 13; i++) pine(i * 13 + rnd(i) * 9, G + 1, (9 + rnd(i + 3) * 8) * ps);

  // Mühendislik binası
  const bw = Math.min(W * 0.56, small ? 130 : 210), bh = Math.min(H * (small ? 0.42 : 0.3), 58, W < 340 && H < 200 ? 28 : 58), bx = W - bw - W * 0.04, by = G - bh + 4, tw = small ? 24 : 34, mid = bx + bw * 0.5;
  const floors = bh < 34 ? 2 : 3, fh = (bh - 4) / floors, wh = Math.max(4, Math.min(9, fh - 6));
  R(bx, by, bw, bh, tint("#f1dfc4")); R(bx, by, bw, 3, tint(roof)); R(bx - 2, by - 3, bw + 4, 3, tint(roof));
  R(mid - tw / 2, by - 15, tw, bh + 15, tint("#e6cba6")); R(mid - tw / 2 - 2, by - 18, tw + 4, 4, tint(roof));
  R(mid - 5, by + bh - 13, 10, 13, tint("#3d3a5a"));
  // kuledeki bayrak (alçak şeritlerde direk kısalır)
  const fy = Math.max(1, Math.round(by - 30));
  R(mid, fy, 1, by - 18 - fy, tint("#8a93b8"));
  for (let k = 0; k < 9; k++) R(mid + 1 + k, fy + Math.round(Math.sin(tick / 260 - k * 0.7)), 1, 5, tint(roof));

  let n = 0;
  for (let f = 0; f < floors; f++) for (let x = 6; x < bw - 9; x += 12) {
    n++;
    if (Math.abs(x + 4 - bw / 2) < tw / 2 + 3) continue;
    const q = rnd(n * 3), on = lum < 0.62 && q > 0.12 + (h > 1 && h < 6 ? 0.25 : 0), screen = q > 0.82, y = by + 6 + f * fh;
    R(bx + x - 1, y - 1, 9, wh + 2, tint("#b99c7a"));
    R(bx + x, y, 7, wh, on ? (screen ? (Math.sin(tick / 160 + n) > 0.2 ? "#9fe6ff" : "#6cc4ea") : "#ffe08a") : tint("#7fa9c4"));
    if (on && q > 0.45 && q < 0.7) R(bx + x + 2 + (Math.sin(tick / 2400 + n) > 0.5 ? 1 : 0), y + wh - 5, 3, 5, "#6b4a5a");
  }
  R(mid - 5, by - 10, 10, 1, lum < 0.5 ? "#ffe08a" : tint("#7fa9c4"));

  // Yolda yürüyen öğrenciler
  for (let i = 0; i < 7; i++) {
    if (lum < 0.12 && i > 1) continue;
    const sp = (i % 2 ? 1 : -1) * (3 + rnd(i) * 4), x = (((rnd(i + 20) * W + (tick / 1000) * sp) % W) + W) % W, y = G + 6 + rnd(i + 30) * H * 0.05, step = Math.floor(tick / 180 + i) % 2;
    R(x, y - 6, 3, 3, tint("#e9b48c")); R(x - (i % 2), y - 3, 4, 4, tint(["#d9574a", "#4a6fd0", "#f0b43c", "#8a5cc0"][i % 4]!));
    R(x + step, y + 1, 1, 2, tint("#2b2f4f")); R(x + 2, y + 1, 1, 2, tint("#2b2f4f"));
  }
  pine(bx - 8, G + 9, 19 * ps); pine(W - 7, G + 12, 23 * ps);

  if (party) for (let i = 0; i < 70; i++) { // teslim kapandı: konfeti
    const fall = (rnd(i + 200) * H + (tick / 1000) * (14 + rnd(i) * 16)) % (H * 0.86);
    R(rnd(i + 60) * W + Math.sin(tick / 400 + i) * 3, fall, 2, 1 + (Math.floor(tick / 200 + i) % 2), ["#ffe08a", "#dd6a4e", "#9fe6ff", "#79b765", "#ffffff"][i % 5]!);
  }
}
