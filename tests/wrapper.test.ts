import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTINENTS, STYLES } from '../src/card/deck.ts';
import { EURTH_BLUE, WRAPPER_HEIGHT, WRAPPER_WIDTH, wrapperArt } from '../src/card/wrapper.ts';
import { tearOf } from '../src/tool/tear.ts';

// The suite's own yurt, as the tool hands it in.
const yurt = readFileSync(new URL('../node_modules/@eurth/style/src/assets/eurth-yurt.svg', import.meta.url), 'utf8');

/** The same numbers every time, between 0 and 1, and well mixed from one seed to the next. */
function dice(seed: number): () => number {
  let state = seed * 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

describe('the wrapper a game card arrives in', () => {
  it('draws one for each style and each continent, the size of the card', () => {
    for (const style of STYLES) {
      for (const continent of [undefined, ...CONTINENTS.map((entry) => entry.id)]) {
        const art = wrapperArt({ style: style.id, continent, name: 'Republic of Teland', yurt });
        expect(art.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WRAPPER_WIDTH} ${WRAPPER_HEIGHT}"`)).toBe(true);
        expect(art.endsWith('</svg>')).toBe(true);
        expect(art).not.toContain('NaN');
        expect(art).not.toContain('undefined');
        expect(art).toContain('REPUBLIC OF TELAND');
      }
    }
  });

  it('carries the Eurth yurt as it is, in white on eurth-blue', () => {
    const art = wrapperArt({ style: 'holo', name: 'Teland', yurt });
    // The suite's file, whole and unchanged, placed in a box of its own.
    expect(art).toContain(yurt);
    expect(art).toContain(`color="#ffffff"`);
    expect(art).toContain(EURTH_BLUE);
  });

  it("takes the continent's colour, and Eurth's blue when there is none", () => {
    const plain = wrapperArt({ style: 'trumps', name: 'Teland', yurt });
    const red = wrapperArt({ style: 'trumps', continent: 'TH', name: 'Teland', yurt });
    expect(plain).not.toBe(red);
    // Each nation's sleeve is wound a little differently, and always the same way for one name.
    expect(wrapperArt({ style: 'holo', name: 'Teland', yurt })).toBe(wrapperArt({ style: 'holo', name: 'Teland', yurt }));
    expect(wrapperArt({ style: 'holo', name: 'Teland', yurt })).not.toBe(wrapperArt({ style: 'holo', name: 'Calderwyn', yurt }).replace('CALDERWYN', 'TELAND'));
  });

  it("marks the nation's own continent on the booster by size and a halo, not by colour alone", () => {
    const none = wrapperArt({ style: 'arcane', name: 'Teland', yurt });
    const own = wrapperArt({ style: 'arcane', continent: 'MA', name: 'Teland', yurt });
    expect(none.match(/fill="url\(#halo\)"/g)).toBeNull();
    expect(own.match(/fill="url\(#halo\)"/g)).toHaveLength(1);
  });

  it('escapes the name, and cuts short only a name no arc could hold', () => {
    const art = wrapperArt({ style: 'holo', name: '<script>alert("x")</script>', yurt });
    expect(art).not.toContain('<script>');
    expect(art).toContain('&lt;SCRIPT&gt;');
    const long = 'The Most Serene and Ancient Commonwealth of the Seven Harbours';
    expect(wrapperArt({ style: 'trumps', name: long, yurt })).toContain(long.toUpperCase());
    expect(wrapperArt({ style: 'trumps', name: long.repeat(3), yurt })).toContain('…');
    expect(wrapperArt({ style: 'trumps', name: '  ', yurt })).toContain('A NATION OF EURTH');
  });
});

describe('how a wrapper rips', () => {
  const points = (polygon: string): [number, number][] => [...polygon.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)].map((match) => [Number(match[1]), Number(match[2])]);

  it('runs from the top edge to the bottom edge, upright or on a slant, and differs each time', () => {
    const leans = new Set<number>();
    let fromTop = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const tear = tearOf(dice(seed));
      leans.add(Math.round(tear.lean));
      fromTop += tear.fromTop ? 1 : 0;
      expect(Math.abs(tear.lean)).toBeLessThanOrEqual(78);
      // The halves hinge on the end of the tear opposite the one where the rip starts.
      expect(tear.hinge.y).toBe(tear.fromTop ? 100 : 0);
      expect(tear.hinge.x).toBeGreaterThan(5);
      expect(tear.hinge.x).toBeLessThan(95);
      for (const half of [tear.left, tear.right]) {
        for (const shape of [half.face, half.inside]) {
          expect(shape.startsWith('polygon(')).toBe(true);
          const all = points(shape);
          expect(all.length).toBeGreaterThan(12);
          // Every corner is inside the box or a hair outside it.
          for (const [x, y] of all) {
            expect(x).toBeGreaterThanOrEqual(-12);
            expect(x).toBeLessThanOrEqual(112);
            expect(y).toBeGreaterThanOrEqual(-3);
            expect(y).toBeLessThanOrEqual(103);
          }
        }
      }
      expect(tear.scraps).toHaveLength(9);
    }
    // Slants both ways and upright ones all turn up, and rips start at either end.
    expect(leans.size).toBeGreaterThan(40);
    expect([...leans].some((lean) => lean > 34)).toBe(true);
    expect([...leans].some((lean) => lean < -34)).toBe(true);
    expect([...leans].some((lean) => Math.abs(lean) <= 14)).toBe(true);
    expect(fromTop).toBeGreaterThan(60);
    expect(fromTop).toBeLessThan(180);
  });

  it("leaves a rim of the wrapper's bare inside along each torn edge", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const tear = tearOf(dice(seed));
      const edge = (shape: string) => points(shape).slice(1, -1);
      const left = edge(tear.left.face);
      const leftInside = edge(tear.left.inside);
      const right = edge(tear.right.face);
      const rightInside = edge(tear.right.inside);
      // The face stops short of the tear on both halves: the inside shows between them.
      left.forEach(([x], index) => expect(x).toBeLessThan(leftInside[index]![0]));
      right.forEach(([x], index) => expect(x).toBeGreaterThan(rightInside[index]![0]));
      // Both halves tear along the same line.
      expect(leftInside).toEqual(rightInside);
    }
  });

  it('gives the same tear for the same numbers', () => {
    expect(tearOf(dice(7))).toEqual(tearOf(dice(7)));
    expect(tearOf(dice(7))).not.toEqual(tearOf(dice(8)));
  });
});
