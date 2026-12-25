/*
 * Piksel figürler: her satır bir piksel sırası, her harf paletteki bir renk ("." boş).
 * Saf SVG olarak basılır; sunucu bileşenlerinde de kullanılır, her ölçekte keskin kalır.
 */
const PAL: Record<string, string> = {
  n: "#1d2347", y: "#ffe08a", o: "#e2a83c", w: "#ffffff", r: "#dd6a4e", d: "#a8432f", g: "#4f9a72", l: "#8cc9a1",
  b: "#5b7bd6", s: "#9fc6ea", p: "#e9b48c", t: "#c9996b", k: "#7a5637", c: "#f1dfc4", m: "#8a93b8", v: "#8a5cc0",
};

const SPRITES = {
  mail: [
    "................", "................", ".nnnnnnnnnnnnnn.", ".nwwwwwwwwwwwwn.", ".nswwwwwwwwwwsn.", ".nwswwwwwwwwswn.", ".nwwswwwwwwswwn.", ".nwwwswwwwswwwn.",
    ".nwwwwsrrswwwwn.", ".nwwwswrrwswwwn.", ".nwwswwwwwwswwn.", ".nwswwwwwwwwswn.", ".nnnnnnnnnnnnnn.", "................", "................", "................",
  ],
  list: [
    "................", ".....nnnnnn.....", "..nnnnyyyynnnn..", "..nccnnnnnnccn..", "..nccccccccccn..", "..ngccmmmmmmcn..", "..nccccccccccn..", "..ngccmmmmmmcn..",
    "..nccccccccccn..", "..ngccmmmmcccn..", "..nccccccccccn..", "..nrccmmmmmccn..", "..nccccccccccn..", "..nnnnnnnnnnnn..", "................", "................",
  ],
  board: [
    "................", "nnnnnnnnnnnnnnnn", "nggggggggggggggn", "nggwwwggggggyggn", "nggggggggggyyygn", "nggwwwwwggggyggn", "nggggggggggggggn", "nggwwwggwwwggggn",
    "nggggggggggggggn", "nnnnnnnnnnnnnnnn", "...k........k...", "...k...nn...k...", "...k..nppn..k...", "..kk..nppn..kk..", ".....nbbbbn.....", ".....nbbbbn.....",
  ],
  arcade: [
    "...nnnnnnnnnn...", "...nrrrrrrrrn...", "...nryyyyyyrn...", "...nnnnnnnnnn...", "...nbssssssbn...", "...nbsswssgbn...", "...nbswwwsgbn...", "...nbssssssbn...",
    "...nnnnnnnnnn...", "..nnmmmmmmmmnn..", "..nmrmmmmymgmn..", "..nnnnnnnnnnnn..", "...nbbbbbbbbn...", "...nbbbnnbbbn...", "...nbbbbbbbbn...", "...nnnnnnnnnn...",
  ],
  cup: [
    "................", "...nnnnnnnnnn...", ".nnnyyyyyyyonnn.", ".n.nyywyyyyon.n.", ".n.nyywyyyyon.n.", ".n.nyywyyyyon.n.", "..nnyyyyyyyonn..", "....nyyyyyon....",
    ".....nyyyon.....", "......nyon......", "......nyon......", ".....nyyyon.....", "....nnnnnnnn....", "....nrrrrrrn....", "....nnnnnnnn....", "................",
  ],
  walkA: [
    "...kkkk...", "..kkkkkk..", "..kppppk..", "..ppnpnp..", "..pppppp..", "...pppp...", "..rrrrrr..", ".vrrrrrrp.", ".vrrrrrrp.", ".vrrrrrr..", "..bbbbbb..", "..bb..bb..", ".bb....bb.", ".nn....nn.",
  ],
  walkB: [
    "...kkkk...", "..kkkkkk..", "..kppppk..", "..ppnpnp..", "..pppppp..", "...pppp...", "..rrrrrr..", ".vrrrrrr..", ".vrrprrr..", ".vrrrrrr..", "..bbbbbb..", "...bbbb...", "...bbbb...", "...nnnn...",
  ],
} satisfies Record<string, string[]>;
export type SpriteName = keyof typeof SPRITES;

export function Sprite({ name, className = "", title }: { name: SpriteName; className?: string; title?: string }) {
  const rows = SPRITES[name], w = rows[0]!.length;
  return (
    <svg viewBox={`0 0 ${w} ${rows.length}`} className={className} shapeRendering="crispEdges" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {rows.flatMap((row, y) => {
        // yan yana aynı renkler tek dikdörtgen olur
        const out = [];
        for (let x = 0; x < row.length;) {
          const c = row[x]!; let e = x + 1;
          while (row[e] === c) e++;
          if (c !== ".") out.push(<rect key={`${x}-${y}`} x={x} y={y} width={e - x} height={1} fill={PAL[c]} />);
          x = e;
        }
        return out;
      })}
    </svg>
  );
}

/** [x, y, genişlik, yükseklik, renk, canlandırma sınıfı?] */
type Px = [number, number, number, number, string, string?];
const person = (x: number, y: number, shirt: string, hair = "#7a5637", cls = "px-bob"): Px[] => [
  [x, y, 5, 2, hair, cls], [x, y + 2, 5, 4, "#e9b48c", cls], [x + 1, y + 3, 1, 1, "#1d2347", cls], [x + 3, y + 3, 1, 1, "#1d2347", cls], [x - 1, y + 6, 7, 6, shirt, cls],
];
const desk = (x: number, y: number, w: number): Px[] => [[x, y, w, 2, "#a8703f"], [x + 1, y + 2, 2, 6, "#7a5637"], [x + w - 3, y + 2, 2, 6, "#7a5637"]];
const monitor = (x: number, y: number, c = "#6cc4ea"): Px[] => [[x, y, 11, 8, "#1d2347"], [x + 1, y + 1, 9, 6, c, "px-flick"], [x + 4, y + 8, 3, 2, "#1d2347"]];

export const ROOM_ART = {
  kayit: [
    [0, 0, 64, 40, "#ffe9b8"], [0, 33, 64, 7, "#c98f5a"], [5, 5, 14, 18, "#a8703f"], [6, 6, 12, 4, "#5b7bd6"], [6, 11, 12, 4, "#dd6a4e"], [6, 16, 12, 6, "#4f9a72"],
    ...person(38, 10, "#5b7bd6"), ...desk(24, 24, 34), [27, 16, 8, 8, "#ffffff"], [28, 18, 6, 1, "#8a93b8"], [28, 20, 4, 1, "#8a93b8"], [28, 22, 5, 1, "#8a93b8"], [50, 21, 7, 3, "#8a93b8"], [51, 17, 5, 5, "#ffffff", "px-print"],
  ],
  derslik: [
    [0, 0, 64, 40, "#dff1ec"], [0, 33, 64, 7, "#c98f5a"], [6, 4, 34, 18, "#7a5637"], [7, 5, 32, 16, "#2f6b55"], [10, 8, 12, 1, "#dff1ec"], [10, 11, 8, 1, "#dff1ec"], [10, 14, 10, 1, "#dff1ec"],
    [26, 7, 11, 11, "#ffffff"], [27, 8, 3, 3, "#1d2347"], [33, 8, 3, 3, "#1d2347"], [27, 14, 3, 3, "#1d2347"], [31, 11, 2, 2, "#1d2347"], [33, 14, 2, 2, "#1d2347"], [31, 15, 1, 2, "#1d2347"], [26, 7, 11, 1, "#dd6a4e", "px-scan"],
    ...person(48, 12, "#dd6a4e", "#1d2347"), [47, 24, 7, 9, "#1d2347"], ...person(12, 25, "#ffe08a"), ...person(28, 26, "#8a5cc0", "#1d2347"),
  ],
  lab: [
    [0, 0, 64, 40, "#cfd8f5"], [0, 33, 64, 7, "#53609c"], [4, 4, 16, 10, "#ffffff"], [6, 6, 4, 3, "#ffe08a"], [11, 6, 4, 3, "#dd6a4e"], [6, 10, 4, 3, "#8cc9a1"], [11, 10, 4, 3, "#5b7bd6"],
    ...person(10, 14, "#4f9a72"), ...person(30, 14, "#dd6a4e", "#1d2347"), ...person(50, 14, "#ffe08a"), ...desk(3, 26, 58), ...monitor(17, 16), ...monitor(37, 16, "#ffe08a"),
  ],
  salon: [
    [0, 0, 64, 40, "#3a2f6b"], [0, 33, 64, 7, "#241d4a"], [0, 4, 64, 1, "#dd6a4e"], [0, 6, 64, 1, "#6cc4ea"],
    [6, 9, 14, 25, "#1d2347"], [7, 10, 12, 3, "#ffe08a"], [8, 14, 10, 8, "#6cc4ea", "px-flick"], [7, 24, 12, 2, "#8a93b8"], [9, 23, 1, 2, "#dd6a4e"], [44, 9, 14, 25, "#1d2347"], [45, 10, 12, 3, "#dd6a4e"], [46, 14, 10, 8, "#8cc9a1", "px-flick"], [45, 24, 12, 2, "#8a93b8"],
    [11, 18, 2, 2, "#ffe08a", "px-hop"], [49, 18, 2, 2, "#ffffff", "px-hop"], ...person(24, 16, "#ffe08a"), [23, 28, 7, 6, "#5b7bd6"], ...person(35, 17, "#dd6a4e", "#1d2347"), [34, 29, 7, 5, "#1d2347"],
  ],
  juri: [
    [0, 0, 64, 40, "#f6d9d0"], [0, 33, 64, 7, "#a8432f"], [18, 3, 28, 9, "#1d2347"], [20, 5, 24, 5, "#9fe6ff", "px-flick"], [24, 6, 3, 3, "#dd6a4e"], [34, 7, 6, 2, "#4f9a72"],
    ...person(10, 14, "#1d2347"), ...person(29, 14, "#5b7bd6", "#c9c9d6"), ...person(48, 14, "#4f9a72", "#1d2347"), ...desk(4, 26, 56),
    [8, 20, 8, 6, "#ffffff", "px-card"], [11, 21, 2, 4, "#dd6a4e", "px-card"], [28, 20, 8, 6, "#ffffff"], [31, 21, 2, 4, "#1d2347"], [47, 20, 8, 6, "#ffffff"], [50, 21, 2, 4, "#1d2347"],
  ],
  arsiv: [
    [0, 0, 64, 40, "#e6dcc6"], [0, 33, 64, 7, "#7a5637"], [4, 4, 24, 29, "#a8703f"], [5, 5, 22, 8, "#7a5637"], [5, 14, 22, 8, "#7a5637"], [5, 23, 22, 9, "#7a5637"],
    [6, 7, 3, 6, "#dd6a4e"], [10, 6, 3, 7, "#5b7bd6"], [14, 7, 3, 6, "#ffe08a"], [20, 6, 3, 7, "#4f9a72"], [7, 16, 3, 6, "#8a5cc0"], [12, 15, 3, 7, "#ffffff"], [17, 16, 5, 6, "#dd6a4e"], [6, 25, 3, 7, "#4f9a72"], [11, 25, 6, 7, "#5b7bd6"], [20, 26, 4, 6, "#ffe08a"],
    [34, 6, 24, 16, "#e2a83c"], [35, 7, 22, 14, "#ffffff"], [38, 10, 10, 1, "#1d2347"], [38, 13, 14, 1, "#8a93b8"], [38, 15, 11, 1, "#8a93b8"], [50, 15, 4, 4, "#dd6a4e", "px-print"], ...person(42, 24, "#5b7bd6"),
  ],
} satisfies Record<string, Px[]>;
export type RoomName = keyof typeof ROOM_ART;

export function RoomArt({ name, className = "" }: { name: RoomName; className?: string }) {
  return (
    <svg viewBox="0 0 64 40" preserveAspectRatio="xMidYMid slice" className={className} shapeRendering="crispEdges" aria-hidden>
      {ROOM_ART[name].map(([x, y, w, h, c, cls], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={c} className={cls} />)}
    </svg>
  );
}
