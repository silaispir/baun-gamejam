import { describe, expect, it } from "vitest";
import { COLS, DEFAULT_LEVEL, DEFAULT_TUNING, ROWS, STEP, jumpArc, lightsOf, setCell, solve, start, step, type Input } from "@/components/home/jam-game";

const none: Input = { x: 0, jump: false };
const run = (lv: string[], inputs: Input[], tn = DEFAULT_TUNING) => inputs.reduce((s, i) => step(s, i, lv, tn), start(lv));
const settle = (lv: string[]) => run(lv, Array(20).fill(none));

describe("Jam masası oyunu", () => {
  it("bölüm 20×11 karedir ve dört ışığı vardır", () => {
    expect(DEFAULT_LEVEL).toHaveLength(ROWS);
    expect(DEFAULT_LEVEL.every((r) => r.length === COLS)).toBe(true);
    expect(lightsOf(DEFAULT_LEVEL)).toHaveLength(4);
  });

  it("test oyuncusu hazır bölümü bitirir ve bulduğu girdiler tekrar oynatılınca da kazandırır", () => {
    const path = solve(DEFAULT_LEVEL, DEFAULT_TUNING);
    expect(path).not.toBeNull();
    const end = run(DEFAULT_LEVEL, path!);
    expect(end.won).toBe(true);
    expect(end.falls).toBe(0);
  });

  it("zıplama çok kısılınca bölüm bitmez", () => {
    expect(solve(DEFAULT_LEVEL, { ...DEFAULT_TUNING, jump: 1.2 })).toBeNull();
  });

  it("ışıklar toplanmadan kapı açılmaz", () => {
    const flat = ["....................", ...Array(8).fill("...................."), "S........o.........D", "####################"];
    const skip = setCell(setCell(flat, 9, 9, "."), 9, 2, "o"); // ışık ulaşılmaz yükseklikte
    expect(run(flat, Array(400).fill({ x: 1, jump: false })).won).toBe(true);
    expect(run(skip, Array(400).fill({ x: 1, jump: false })).won).toBe(false);
  });

  it("sıçrama yüksekliği ayarla uyumludur", () => {
    let s = settle(DEFAULT_LEVEL), top = s.y;
    const y0 = s.y;
    for (let i = 0; i < 90; i++) { s = step(s, { x: 0, jump: i === 0 }, DEFAULT_LEVEL, DEFAULT_TUNING); top = Math.min(top, s.y); }
    expect((y0 - top) / 8).toBeGreaterThan(DEFAULT_TUNING.jump - 0.25);
    expect((y0 - top) / 8).toBeLessThanOrEqual(DEFAULT_TUNING.jump);
    expect(s.ground).toBe(true);
    expect(jumpArc(s, DEFAULT_TUNING).at(-1)![1]).toBeCloseTo(s.y + 7, 5);
  });

  it("boşluğa düşen başa döner, topladığı ışık kalır", () => {
    const lv = setCell(DEFAULT_LEVEL, 3, 9, "o");
    const s = run(lv, [...Array(Math.round(1.4 / STEP)).fill({ x: 1, jump: false })]);
    expect(s.falls).toBe(1);
    expect(s.got).not.toBe(0);
  });

  it("başlangıç ve kapı silinemez, sınır dışı kare değişmez", () => {
    expect(setCell(DEFAULT_LEVEL, 0, 9, "#")).toBe(DEFAULT_LEVEL);
    expect(setCell(DEFAULT_LEVEL, 19, 9, ".")).toBe(DEFAULT_LEVEL);
    expect(setCell(DEFAULT_LEVEL, 20, 0, "#")).toBe(DEFAULT_LEVEL);
    expect(setCell(DEFAULT_LEVEL, 2, 2, "#")[2]![2]).toBe("#");
  });
});
