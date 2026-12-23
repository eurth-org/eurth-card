// How a wrapper rips: one ragged line from the top edge to the bottom edge, upright or on a
// slant, different every time. It gives the two halves as clip paths (in percent of the wrapper's
// box), the strip of bare inside that shows along each torn edge, the corner the halves hinge on,
// and a few scraps that come away.

export interface Scrap {
  /** Where it starts, in percent of the box. */
  x: number;
  y: number;
  /** How far it flies, in percent of its own size, and how far it turns, in degrees. */
  dx: number;
  dy: number;
  turn: number;
  /** Its width, in percent of the box, and its three corners as a clip path. */
  size: number;
  shape: string;
}

export interface Tear {
  /** Each half: the wrapper's face, and under it the bare inside, a little wider along the tear. */
  left: { face: string; inside: string };
  right: { face: string; inside: string };
  /** The end of the tear the halves hinge on, in percent: the rip starts at the other end. */
  hinge: { x: number; y: number };
  /** True when the rip starts at the top edge. */
  fromTop: boolean;
  /** How far the line leans: its top end minus its bottom end, in percent of the width. */
  lean: number;
  scraps: Scrap[];
}

const r = (value: number): string => String(Math.round(value * 100) / 100);
const polygon = (points: readonly (readonly [number, number])[]): string => `polygon(${points.map(([x, y]) => `${r(x)}% ${r(y)}%`).join(', ')})`;

/** A tear, from a source of random numbers between 0 and 1. */
export function tearOf(random: () => number = Math.random): Tear {
  const between = (low: number, high: number): number => low + (high - low) * random();
  // One time in three the rip runs nearly straight down; otherwise it slants, either way.
  const upright = random() < 0.34;
  const lean = (upright ? between(-14, 14) : between(34, 78) * (random() < 0.5 ? -1 : 1));
  const middle = between(50 - (50 - Math.abs(lean) / 2 - 9), 50 + (50 - Math.abs(lean) / 2 - 9));
  const top = middle + lean / 2;
  const bottom = middle - lean / 2;
  // The ragged line: mostly a zigzag, with the odd longer tooth.
  const teeth = 17;
  const line: [number, number][] = [[top, -1]];
  for (let tooth = 1; tooth < teeth; tooth++) {
    const part = tooth / teeth;
    const out = (tooth % 2 ? 1 : -1) * between(0.6, random() < 0.2 ? 4.2 : 2.4);
    line.push([top + (bottom - top) * part + out, part * 100 + between(-1.4, 1.4)]);
  }
  line.push([bottom, 101]);
  // The face stops short of the line, unevenly, so the inside shows as a torn rim.
  const short = (side: -1 | 1): [number, number][] => line.map(([x, y], index) => [x + side * (index === 0 || index === line.length - 1 ? 1.2 : between(0.7, 2.3)), y]);
  const half = (side: -1 | 1, edge: readonly (readonly [number, number])[]): string => polygon([[side < 0 ? -1 : 101, -1], ...edge, [side < 0 ? -1 : 101, 101]]);
  const fromTop = random() < 0.6;
  const scraps = Array.from({ length: 9 }, (): Scrap => {
    const [x, y] = line[1 + Math.floor(random() * (line.length - 2))] ?? [50, 50];
    const side = random() < 0.5 ? -1 : 1;
    return {
      x,
      y,
      dx: side * between(300, 900),
      dy: between(-500, 700),
      turn: between(-540, 540),
      size: between(2.4, 5.2),
      shape: polygon([
        [between(0, 40), between(0, 30)],
        [between(70, 100), between(10, 60)],
        [between(10, 60), between(70, 100)],
      ]),
    };
  });
  return {
    left: { face: half(-1, short(-1)), inside: half(-1, line) },
    right: { face: half(1, short(1)), inside: half(1, line) },
    hinge: fromTop ? { x: bottom, y: 100 } : { x: top, y: 0 },
    fromTop,
    lean,
    scraps,
  };
}
