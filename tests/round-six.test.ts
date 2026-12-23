// What Stijn asked for after his look at the cards on main (23 December 2026): the motto under
// the picture of the foil card, the address on the left of its foot and the collector's number
// on the right, the years down a line with a dot each, a hologram that keeps the arms' own
// drawing, light that keeps to the card's round corners, a sign for every continent, the spell
// card's motto under the middle of its rule and its number on the back, and a shorter name for
// one fact on the numbers card.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTINENTS } from '../src/card/deck.ts';
import { HOLO_WORDS, ICONS, renderDeck } from '../src/card/deck-render.ts';
import { EXAMPLES } from '../src/card/examples.ts';
import { CARD_SECTIONS, counted, type CardData } from '../src/card/model.ts';
import { readCard } from '../src/card/read.ts';
import { holoMasks } from '../src/tool/holo.ts';

const examples = EXAMPLES.map((example) => readCard(example.profile as never));
const rich = examples.find((example) => example.seats && example.timeline?.events.length && example.motto && example.arms) as CardData;

/** Where a line of text starts or ends on the card, by what it says. */
const placeOf = (svg: string, words: string): { x: number; anchor: string } => {
  const found = new RegExp(`<text x="([\\d.]+)"([^>]*)>${words.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}</text>`).exec(svg);
  expect(found, words).not.toBeNull();
  return { x: Number(found?.[1]), anchor: /text-anchor="(\w+)"/.exec(found?.[2] ?? '')?.[1] ?? 'start' };
};

describe('the foil card', () => {
  const front = renderDeck(rich, { style: 'holo', side: 'front', continent: 'EU' }).svg;
  const back = renderDeck(rich, { style: 'holo', side: 'back', continent: 'EU' }).svg;

  it('has the motto under the picture, once, and leaves the kind of nation to the back', () => {
    const motto = `“${rich.motto}”`;
    expect(front.split(motto).length - 1).toBe(1);
    const y = Number(new RegExp(`<text x="[\\d.]+" y="([\\d.]+)"[^>]*>${motto}</text>`).exec(front)?.[1]);
    expect(y).toBeGreaterThan(460);
    expect(y).toBeLessThan(500);
    if (rich.government) {
      expect(front).not.toContain(`>${rich.government}<`);
      expect(back).toContain(rich.government.split(' ')[0]);
    }
  });

  it('keeps its kind and continent under the picture when it has no motto', () => {
    const plain = renderDeck({ ...rich, motto: undefined }, { style: 'holo', side: 'front', continent: 'EU' }).svg;
    expect(plain).toContain(`${rich.government} · Europa`);
  });

  it('has the address on the left of its foot and the number on the right, on both sides', () => {
    const number = `${counted(rich).length}/${CARD_SECTIONS.length}`;
    for (const side of [front, back]) {
      const address = placeOf(side, 'card.eurth.org');
      const count = placeOf(side, number);
      expect(address.anchor).toBe('start');
      expect(address.x).toBeLessThan(100);
      expect(count.anchor).toBe('end');
      expect(count.x).toBeGreaterThan(650);
      // The continent is named between them, now that its badge is a sign.
      expect(side).toContain('>EUROPA<');
    }
  });

  it('shows the continent as its sign, and has one for every continent', () => {
    for (const continent of CONTINENTS) {
      expect(ICONS[continent.id].length).toBeGreaterThan(40);
      const svg = renderDeck(rich, { style: 'holo', side: 'front', continent: continent.id }).svg;
      expect(svg).toContain(ICONS[continent.id]);
      expect(svg).not.toContain(`>${continent.id}<`);
    }
    // The two letters are on the back (round seven: every style has the sign on its front).
    expect(renderDeck(rich, { style: 'arcane', side: 'back', continent: 'EU' }).svg).toContain('>EU<');
  });
});

describe('the years on the back', () => {
  it('stand down a line, a dot for each, on the foil and the spell card', () => {
    const events = rich.timeline?.events ?? [];
    for (const style of ['holo', 'arcane'] as const) {
      const svg = renderDeck(rich, { style, side: 'back' }).svg;
      const dots = svg.match(/<circle cx="150" cy="[\d.]+" r="8"/g) ?? [];
      expect(dots.length).toBeGreaterThan(1);
      expect(dots.length).toBeLessThanOrEqual(events.length);
      expect(svg).toMatch(/<path d="M150 [\d.]+V[\d.]+" stroke=/);
      // Each year ends just before the line.
      expect(placeOf(svg, String(events[0]?.year)).anchor).toBe('end');
    }
  });
});

describe('the spell card', () => {
  it('sets the motto under the middle of its rule', () => {
    const svg = renderDeck(rich, { style: 'arcane', side: 'front' }).svg;
    const motto = placeOf(svg, `“${rich.motto}”`);
    expect(motto.anchor).toBe('middle');
    expect(motto.x).toBe(375);
  });

  it('has the collector’s number at the foot of both sides', () => {
    const number = `${counted(rich).length}/${CARD_SECTIONS.length}`;
    for (const side of ['front', 'back'] as const) {
      expect(renderDeck(rich, { style: 'arcane', side }).svg).toContain(`>${number}<`);
      expect(renderDeck(rich, { style: 'arcane', side, continent: 'MA' }).svg).toContain(`>Marenesia · ${number}<`);
    }
  });
});

describe('the numbers card', () => {
  it('cuts “Head of government” short on its back', () => {
    const data = { ...rich, timeline: undefined, headOfState: 'Queen Ysolde III', headOfGovernment: 'First Minister Corin Ashdale' };
    const svg = renderDeck(data, { style: 'trumps', side: 'back' }).svg;
    expect(svg).toContain('>Head of gov.:<');
    expect(svg).not.toContain('Head of government');
  });
});

describe('the foil card’s light', () => {
  const drawing = (css: string): string => decodeURIComponent(/url\("data:image\/svg\+xml[^,]*,([^"]+)"\)/.exec(css)?.[1] ?? '');

  it('keeps to the card’s round corners', () => {
    for (const side of ['front', 'back'] as const) {
      const edge = drawing(holoMasks(side, [], rich.arms).edge);
      // The outline starts in from the corner and turns it with an arc.
      expect(edge).toContain('d="M36 0H714a36 36 0 0 1 36 36');
    }
    const css = readFileSync(new URL('../src/tool/GameCard.svelte', import.meta.url), 'utf8');
    expect(/\.side > span \{[^}]*border-radius: 4\.8% \/ 3\.4%/.test(css)).toBe(true);
  });

  it('falls on the plate the words sit on, as the card draws it', () => {
    const [x, y, , h] = HOLO_WORDS.front;
    const field = drawing(holoMasks('front', [], rich.arms).field);
    expect(field).toContain(`d="M${x + 18} ${y}H`);
    expect(y + h).toBeLessThan(882);
  });

  it('keeps the drawing on the arms in its hologram', () => {
    const hologram = drawing(holoMasks('front', [], rich.arms).hologram);
    expect(hologram).toContain('<filter id="relief"');
    expect(hologram.match(/filter="url\(#relief\)"/g)?.length).toBe(2);
    // Light parts hold more light than dark ones, and lines run where colours meet.
    expect(hologram).toContain('feColorMatrix');
    expect(hologram).toContain('feMorphology');
  });
});
