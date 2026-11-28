import { describe, expect, it } from 'vitest';
import { FORMATS, LAYOUTS } from '../src/card/formats.ts';
import { infobox } from '../src/card/infobox.ts';
import { layout } from '../src/card/layout.ts';
import { cardLink, readLink } from '../src/card/link.ts';
import { complete, SECTIONS } from '../src/card/model.ts';
import { randomCard, randomProfile, seeded } from '../src/card/random.ts';

const SEEDS = Array.from({ length: 300 }, (_, index) => index + 1);

describe('a random nation', () => {
  it('is the same for the same seed, and different for another', () => {
    expect(randomCard(seeded(7))).toEqual(randomCard(seeded(7)));
    expect(randomCard(seeded(7))).not.toEqual(randomCard(seeded(8)));
  });

  it('always has a name, a capital, a motto and a flag', () => {
    for (const seed of SEEDS) {
      const card = randomCard(seeded(seed));
      expect(card.name, String(seed)).toMatch(/ of [A-Z][a-z]+$/);
      expect(card.commonName, String(seed)).toMatch(/^[A-Z][a-z]+$/);
      expect(card.capital, String(seed)).toMatch(/^[A-Z][a-z]+$/);
      expect(card.motto, String(seed)).toBeTruthy();
      expect(card.flag?.svg, String(seed)).toContain('<svg');
      expect(card.flag?.ratio, String(seed)).toBe(1.5);
      expect(card.filled).toContain('identity');
      expect(card.filled).toContain('flag');
    }
  });

  it('comes in many kinds: few names repeat, and the cards are filled differently', () => {
    const cards = SEEDS.map((seed) => randomCard(seeded(seed)));
    expect(new Set(cards.map((card) => card.name)).size).toBeGreaterThan(280);
    const filled = new Set(cards.map((card) => card.filled.length));
    expect(filled.size).toBeGreaterThan(6);
    expect(Math.min(...filled)).toBeGreaterThanOrEqual(2);
    // Every section turns up somewhere.
    for (const section of SECTIONS) expect(cards.some((card) => card.filled.includes(section)), section).toBe(true);
  });

  it('is now and then complete, and earns the gold edge', () => {
    const whole = SEEDS.filter((seed) => complete(randomCard(seeded(seed))));
    expect(whole.length).toBeGreaterThan(5);
    expect(whole.length).toBeLessThan(80);
  });

  it('gives a monarch a crown and a republic a president, never the wrong way round', () => {
    for (const seed of SEEDS) {
      const card = randomCard(seeded(seed));
      if (!card.headOfState) continue;
      const crowned = /^(Kingdom|Grand Duchy|Principality) of /.test(card.name);
      expect(/^(King|Queen|Grand Duke|Grand Duchess|Prince|Princess) /.test(card.headOfState), `${seed}: ${card.name}, ${card.headOfState}`).toBe(crowned);
    }
  });

  it('has seats that add up, largest party first', () => {
    for (const seed of SEEDS) {
      const seats = randomCard(seeded(seed)).seats;
      if (!seats) continue;
      const held = seats.parties.reduce((sum, party) => sum + party.seats, 0);
      expect(held, String(seed)).toBe(seats.total);
      expect(new Set(seats.parties.map((party) => party.name)).size, String(seed)).toBe(seats.parties.length);
      for (let i = 1; i < seats.parties.length; i++) expect(seats.parties[i - 1]!.seats).toBeGreaterThanOrEqual(seats.parties[i]!.seats);
    }
  });

  it('has a history that runs forwards', () => {
    for (const seed of SEEDS) {
      const events = randomCard(seeded(seed)).timeline?.events ?? [];
      for (let i = 1; i < events.length; i++) expect(events[i]!.year, String(seed)).toBeGreaterThan(events[i - 1]!.year);
      // And it stops before the present day: nothing on a card is a prophecy.
      if (events.length) expect(events.at(-1)!.year, String(seed)).toBeLessThan(1960);
    }
  });

  it('fits on a card in every format and layout', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const card = randomCard(seeded(seed));
      for (const { id: format } of FORMATS) {
        for (const { id: style } of LAYOUTS) {
          expect(layout(card, { format, layout: style }).fits, `${seed}, ${format}, ${style}`).toBe(true);
        }
      }
    }
  });

  it('travels in a link that works everywhere, and comes back whole', async () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const data = randomCard(seeded(seed));
      const link = await cardLink({ data, format: 'preview', layout: 'classic', theme: 'night' });
      expect(link.verdict, `${seed}: ${link.length}`).toBe('fine');
      expect((await readLink(link.url))?.data, String(seed)).toEqual(data);
    }
  });

  it('writes a wiki infobox like any other nation', () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const made = infobox(randomCard(seeded(seed)));
      expect(made.named).toBe(true);
      expect(made.files[0]?.name, String(seed)).toMatch(/^Flag of [A-Z][a-z]+\.svg$/);
    }
  });

  it('names no real tool and no address: it is all invented', () => {
    for (const seed of SEEDS) expect(JSON.stringify(randomProfile(seeded(seed)))).not.toMatch(/https:|eurth\.org|\.com/);
  });

  it('never throws, whatever the numbers', () => {
    for (const fixed of [0, 0.5, 0.999999]) expect(() => randomCard(() => fixed)).not.toThrow();
    expect(randomCard(() => 0).name).toBeTruthy();
  });
});
