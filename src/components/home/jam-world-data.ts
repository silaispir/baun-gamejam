/*
 * Jam dünyası: voksel adanın verisi. Saf fonksiyon, three.js'e bağlı değil.
 * Her voksel: konum, boyut, son (oyun) rengi ve davranış türü.
 */
export const KIND = { STATIC: 0, WATER: 1, LEAF: 2, CLOUD: 3, HERO: 4, FLOAT: 5, GLOW: 6 } as const;
export type Voxel = { p: [number, number, number]; s: [number, number, number]; c: number; k: number };

const hash = (x: number, z: number, s = 0) => {
  const v = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
const pick = <T,>(list: T[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

const C = {
  grass: [0x9ccb6b, 0x8fc25f, 0xa8d47a], hill: [0xb9b2a8, 0xa8a097], dirt: 0x9a6a48,
  rock: [0x4a3d37, 0x3d322d, 0x574842], sand: 0xf0dca8, water: [0x5fb4ee, 0x4aa6e6],
  trunk: 0x7a4e2d, leaf: [0x4f9f5a, 0x418f4f, 0x5cab63], wall: 0xfff4e2, roof: [0xec624a, 0xd9553e],
  door: 0x2a2530, amber: 0xf6b93b, coral: 0xec624a, cloud: 0xffffff, cabinet: 0x2f2a36, skin: 0xffe2c4,
};

const R = 6.3;
const height = (x: number, z: number) => 1 + Math.round(3.2 * Math.exp(-((x + 2.6) ** 2 + (z + 2.2) ** 2) / 7));
const dist = (x: number, z: number) => Math.hypot(x, z) + (hash(x, z) - 0.5) * 0.9;
const isRiver = (x: number, z: number) => Math.abs(z - (0.35 * x + 2.2)) < 0.75 && height(x, z) === 1;

export function buildWorld(): Voxel[] {
  const grid = new Map<string, { c: number; k: number }>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const put = (x: number, y: number, z: number, c: number, k: number = KIND.STATIC) => grid.set(key(x, y, z), { c, k });
  const out: Voxel[] = [];
  const box = (p: Voxel["p"], s: Voxel["s"], c: number, k: number = KIND.STATIC) => out.push({ p, s, c, k });

  // Ada: üstte çim/tepe, altta sivrilen kaya
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
    const d = dist(x, z);
    if (d >= R) continue;
    const h = height(x, z);
    const river = isRiver(x, z);
    for (let y = 1; y <= h; y++) {
      const top = y === h;
      if (top && river) put(x, y, z, pick(C.water, hash(x, z, 1)), KIND.WATER);
      else if (top) put(x, y, z, h >= 4 ? pick(C.hill, hash(x, z, 2)) : pick(C.grass, hash(x, z, 3)));
      else put(x, y, z, h >= 3 ? pick(C.hill, hash(x, z, 4)) : C.dirt);
    }
    const depth = Math.max(1, Math.round((R - d) * 1.15 + hash(x, z, 5) * 1.4));
    for (let y = 0; y >= -depth; y--) {
      const tip = y === -depth && hash(x, z, 6) > 0.86;
      put(x, y, z, y === 0 ? C.dirt : tip ? (hash(x, z, 7) > 0.5 ? C.coral : C.amber) : pick(C.rock, hash(x, y, z)));
    }
  }
  // Kumlu patika
  for (let x = 0; x <= 4; x++) put(x, 1, 1, C.sand);

  const ground = (x: number, z: number) => height(x, z);
  // Ağaçlar
  for (const [x, z, t] of [[0, -4, 2], [5, 0, 3], [-5, 0, 2], [2, 5, 2], [-1, 5, 3]] as const) {
    const g = ground(x, z);
    for (let y = 1; y <= t; y++) put(x, g + y, z, C.trunk);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 1; dy++) {
      if (dy === 1 && Math.abs(dx) + Math.abs(dz) === 2) continue;
      put(x + dx, g + t + 1 + dy, z + dz, pick(C.leaf, hash(x + dx, z + dz, dy + 8)), KIND.LEAF);
    }
    put(x, g + t + 3, z, pick(C.leaf, hash(x, z, 9)), KIND.LEAF);
  }
  // Evler
  const house = (x0: number, z0: number, w: number, d: number) => {
    const g = 1;
    for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) {
      for (let y = 1; y <= 2; y++) put(x, g + y, z, C.wall);
      put(x, g + 3, z, pick(C.roof, hash(x, z, 10)));
    }
    if (w >= 3 && d >= 3) for (let x = x0 + 1; x < x0 + w - 1; x++) for (let z = z0 + 1; z < z0 + d - 1; z++) put(x, g + 4, z, C.roof[0]);
    put(x0 + Math.floor(w / 2), g + 1, z0 + d - 1, C.door);
    put(x0 + w - 1, g + 2, z0 + Math.floor(d / 2), C.amber, KIND.GLOW);
    put(x0, g + 2, z0 + d - 1, C.amber, KIND.GLOW);
  };
  house(2, -4, 3, 3);
  house(-4, 3, 2, 2);
  // Çiçekler ve taşlar
  for (const [x, z, c] of [[3, 3, C.coral], [-2, 2, C.amber], [4, -1, C.coral], [-1, -5, C.amber], [1, 3, 0xffffff], [5, 2, C.amber]] as const) {
    if (dist(x, z) < R - 0.6 && !isRiver(x, z)) box([x + 0.15, ground(x, z) + 0.68, z - 0.1], [0.3, 0.36, 0.3], c);
  }

  // Görünen voksellerle sınırla (içte kalanlar çizilmez)
  for (const [k, v] of grid) {
    const [x, y, z] = k.split(",").map(Number);
    const open = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => !grid.has(key(x + a, y + b, z + c)));
    if (!open) continue;
    if (v.k === KIND.WATER) box([x, y - 0.12, z], [1, 0.76, 1], v.c, v.k);
    else box([x, y, z], [1, 1, 1], v.c, v.k);
  }
  // Şelale: derenin adadan döküldüğü yer
  for (let y = 0; y >= -5; y--) box([7 - (y < -2 ? 0.1 : 0), y - 0.1, 4 + (y % 2 ? 0.08 : 0)], [0.7, 1, 0.7], pick(C.water, hash(y, 3)), KIND.WATER);

  // Tepedeki oyun makinesi
  const ax = -2.5, az = -2.5, ay = 4.5;
  box([ax, ay + 1.7, az], [2, 3.4, 1.7], C.cabinet);
  box([ax, ay + 3.75, az + 0.1], [2.2, 0.7, 1.9], C.coral);
  box([ax, ay + 2.45, az + 0.88], [1.5, 1.05, 0.1], C.amber, KIND.GLOW);
  box([ax, ay + 1.45, az + 1.05], [2, 0.28, 0.6], C.coral);
  box([ax - 0.45, ay + 1.78, az + 1.1], [0.16, 0.4, 0.16], 0xffffff);
  box([ax + 0.4, ay + 1.64, az + 1.12], [0.24, 0.12, 0.24], C.amber, KIND.GLOW);

  // Zıplayan gezgin
  box([0, 1.86, 1], [0.6, 0.7, 0.6], C.coral, KIND.HERO);
  box([0, 2.45, 1], [0.48, 0.48, 0.48], C.skin, KIND.HERO);

  // Havada süzülen "48"
  const glyph = { "4": ["101", "101", "111", "001", "001"], "8": ["111", "101", "111", "101", "111"] };
  const u = 0.78;
  [..."48"].forEach((ch, gi) => glyph[ch as "4" | "8"].forEach((row, ry) => [...row].forEach((on, rx) => {
    if (on === "1") box([(gi * 4 + rx - 3) * u + 0.6, 10.4 - ry * u, 0.4], [u * 0.94, u * 0.94, u * 0.94], C.coral, KIND.FLOAT);
  })));

  // Bulutlar
  for (const [x, y, z] of [[-6.5, 8.6, -2], [6, 7.4, -4.5], [3.5, 9.4, 5.5]] as const) {
    box([x, y, z], [3, 0.8, 1.8], C.cloud, KIND.CLOUD);
    box([x + 0.8, y + 0.7, z - 0.1], [1.6, 0.7, 1.2], C.cloud, KIND.CLOUD);
    box([x - 1.6, y - 0.1, z + 0.3], [1.2, 0.6, 1.1], C.cloud, KIND.CLOUD);
  }
  return out;
}
