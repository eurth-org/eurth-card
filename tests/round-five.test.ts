// What Stijn asked for after his fourth look (23 December 2026): money in A$ once a nation has a
// continent, the seat count in the hollow of the horseshoe, facts as tiles, a hologram that keeps
// to the words' plate, and a best number that can be read.

import { describe, expect, it } from 'vitest';
import { holoStats, trumpRows } from '../src/card/deck.ts';
import { ICONS, contrast, renderDeck } from '../src/card/deck-render.ts';
import { EXAMPLES } from '../src/card/examples.ts';
import { describe as inWords } from '../src/card/describe.ts';
import { facts } from '../src/card/facts.ts';
import * as format from '../src/card/format.ts';
import type { CardData } from '../src/card/model.ts';
import { readCard } from '../src/card/read.ts';
import { hollow, seatChart } from '../src/card/seats.ts';
import { holoMasks } from '../src/tool/holo.ts';

const examples = EXAMPLES.map((example) => readCard(example.profile as never));
const rich = examples.find((example) => example.seats && example.gdpUsd && example.population) as CardData;

describe('money on Eurth', () => {
  it('is written in A$ for a nation with a continent, and in $ for one without', () => {
    expect(format.money(512e9)).toBe('$512 billion');
    expect(format.money(512e9, format.EURTH_MONEY)).toBe('A$512 billion');
    expect(format.money(41_026, format.EURTH_MONEY)).toBe('A$41,026');
  });

  it('reaches every sum on the card: the facts, the moves, the rows and the words', () => {
    const here = { ...rich, onEurth: true };
    const sums = (data: CardData): string[] => [
      ...facts(data).filter((fact) => fact.id === 'gdp' || fact.id === 'gdpPerPerson').map((fact) => fact.value),
      ...holoStats(data).moves.filter((move) => move.kind === 'gdp').map((move) => move.detail),
      ...holoStats(data).foot.filter((cell) => cell.label === 'Per person').map((cell) => cell.value),
      ...trumpRows(data).filter((row) => row.label.startsWith('GDP')).map((row) => row.value),
    ];
    expect(sums(here).length).toBeGreaterThanOrEqual(5);
    for (const sum of sums(here)) expect(sum).toContain('A$');
    for (const sum of sums(rich)) expect(sum).not.toContain('A$');
    expect(inWords(here)).toContain('A$');
    expect(inWords(rich)).not.toContain('A$');
  });

  it('is A$ on a game card as soon as it has a continent', () => {
    for (const style of ['holo', 'arcane', 'trumps'] as const) {
      for (const side of ['front', 'back'] as const) {
        const with_ = renderDeck(rich, { style, side, continent: 'EU' }).svg;
        const without = renderDeck(rich, { style, side }).svg;
        // No sum is left in plain dollars. (The sign for money on a row is A$ either way.)
        expect(with_).not.toMatch(/[> ]\$\d/);
        expect(without).not.toMatch(/A\$\d/);
      }
    }
    expect(renderDeck(rich, { style: 'trumps', side: 'front', continent: 'EU' }).svg).toMatch(/A\$\d/);
  });
});

describe('the signs', () => {
  it('draws money as A$, and has a sign for every kind of move and row', () => {
    expect(ICONS.coin).toContain('>A$<');
    for (const name of ['swords', 'shield', 'people', 'coin', 'land', 'growth', 'heart'] as const) expect(ICONS[name].length).toBeGreaterThan(20);
    // Two swords, each with its own pommel.
    expect(ICONS.swords.match(/<circle/g)).toHaveLength(2);
    // The shield is in two halves: its second half is cut out of the first.
    expect(ICONS.shield).toContain('fill-rule="evenodd"');
  });
});

describe('the back of the foil and the spell cards', () => {
  it('names the chamber once and stands the seat count in the hollow of the horseshoe', () => {
    for (const style of ['holo', 'arcane'] as const) {
      const svg = renderDeck(rich, { style, side: 'back', continent: 'MA' }).svg;
      const chamber = (rich.seats?.chamber ?? 'Seats').toUpperCase();
      expect(svg.split(`>${chamber}<`).length - 1).toBe(1);
      expect(svg).not.toContain(`${rich.seats?.chamber} · `);
      expect(svg).toContain(`>${format.group(seatChart(rich.seats!).total)}<`);
      expect(svg).toContain('>SEATS<');
    }
  });

  it('leaves a hollow no dot enters, for any size of chamber', () => {
    for (const total of [1, 5, 8, 37, 120, 151, 360, 650, 2980]) {
      const chart = seatChart({ total, parties: [{ name: 'All', seats: total }] });
      const room = hollow(chart);
      expect(room).toBeGreaterThan(0.1);
      for (const dot of chart.dots) {
        const away = Math.hypot(dot.x - 0.5, dot.y - (chart.aspect - chart.radius));
        expect(away - chart.radius).toBeGreaterThanOrEqual(room - 1e-9);
      }
    }
  });

  it('sets the facts as tiles, each with its sign, and opens every group it closes', () => {
    for (const example of examples) {
      for (const style of ['holo', 'arcane'] as const) {
        const svg = renderDeck(example, { style, side: 'back', continent: 'AR' }).svg;
        expect(svg.match(/<g[ >]/g)?.length ?? 0).toBe(svg.match(/<\/g>/g)?.length ?? 0);
        expect(svg).not.toContain('NaN');
      }
    }
    const svg = renderDeck(rich, { style: 'arcane', side: 'back', continent: 'AR' }).svg;
    expect(svg).toContain('>CAPITAL<');
    expect(svg.match(/fill-opacity="0\.62"/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });
});

describe('the best number in a hand', () => {
  it('is ink on bright gold, far past what small figures need', () => {
    const svg = renderDeck(rich, { style: 'trumps', side: 'front', continent: 'TH' }).svg;
    expect(svg).toContain('fill="#ffd23f"');
    expect(contrast('#16181d', '#ffd23f')).toBeGreaterThan(10);
    expect(contrast('#16181d', '#fff6d2')).toBeGreaterThan(14);
    expect(contrast('#3b4048', '#fff6d2')).toBeGreaterThan(7);
  });
});

describe("where the foil's hologram falls", () => {
  /** The drawing inside a mask's picture. */
  const drawing = (css: string): string => decodeURIComponent(/url\("data:[^,]+,([^"]+)"\)/.exec(css)?.[1] ?? '');

  it('keeps to the plate the words sit on, front and back, and off the name and the pictures', () => {
    const front = holoMasks('front', [], undefined);
    const back = holoMasks('back', [], undefined);
    // The front's plate starts at y 508, under the picture and the strip; the back's under the name.
    expect(drawing(front.field)).toContain('M56 508');
    expect(drawing(back.field)).toContain('M56 118');
    expect(drawing(front.field)).not.toContain('M24 24');
    expect(drawing(back.field)).not.toContain('M24 24');
  });

  it('is a plain shield where the nation has no arms, and glitter stays off the pictures', () => {
    const front = holoMasks('front', [], undefined);
    expect(front.hologram).toContain('mask-image');
    expect(holoMasks('back', [], undefined).glitter).toBe('');
    // The glitter's shape has a hole where the picture and its frame are.
    expect(drawing(front.glitter)).toContain('M38 116');
  });
});

describe('the steps’ bar in Safari', () => {
  // Safari gave the icons no width: the kit keeps a picture inside its parent (max-width: 100%),
  // and their parent is only as wide as the icon. No browser check here runs Safari, so the
  // rule that mends it is held in place by name.
  it('gives each icon a width of its own, free of its parent', async () => {
    const { readFileSync } = await import('node:fs');
    const bar = readFileSync(new URL('../src/tool/SectionBar.svelte', import.meta.url), 'utf8');
    const rule = /\.sign :global\(svg\) \{([^}]+)\}/.exec(bar)?.[1] ?? '';
    expect(rule).toContain('max-width: none');
    expect(rule).toMatch(/width: 1\.25em/);
  });
});
