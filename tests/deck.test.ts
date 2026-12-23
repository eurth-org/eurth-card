import { describe, expect, it } from 'vitest';
import { CONTINENTS, DECILES, STYLES, arcaneStats, classesOf, continentOf, decileRating, holoStats, linearRating, ratings, skillOf, standing, styleOf, traits, trumpRows } from '../src/card/deck.ts';
import { DECK_HEIGHT, DECK_WIDTH, contrast, paletteOf, renderDeck } from '../src/card/deck-render.ts';
import { EXAMPLES } from '../src/card/examples.ts';
import type { CardData } from '../src/card/model.ts';
import { readCard } from '../src/card/read.ts';

const card = (extra: Partial<CardData>): CardData => ({ name: 'Testland', filled: ['identity'], ...extra });
const examples = EXAMPLES.map((example) => readCard(example.profile as never));

describe('styles and continents', () => {
  it('knows three styles and falls back to the fact card', () => {
    expect(STYLES.map((style) => style.id)).toEqual(['holo', 'arcane', 'trumps']);
    expect(styleOf('arcane')).toBe('arcane');
    expect(styleOf('nonsense')).toBe('fact');
    expect(styleOf(undefined)).toBe('fact');
  });

  it('has seven continents with distinct two-letter badges', () => {
    const ids = CONTINENTS.map((continent) => continent.id);
    expect(ids).toEqual(['AL', 'AN', 'AR', 'AU', 'EU', 'MA', 'TH']);
    expect(CONTINENTS.map((continent) => continent.name)).toEqual([...CONTINENTS.map((continent) => continent.name)].sort());
    expect(new Set(ids).size).toBe(7);
    expect(continentOf('MA')?.name).toBe('Marenesia');
    expect(continentOf('XX')).toBeUndefined();
  });

  it('takes each continent’s colour from the wiki’s colour word, with Argis as silver', () => {
    expect(Object.fromEntries(CONTINENTS.map((continent) => [continent.name, continent.word]))).toEqual({
      Argis: 'white',
      Alharu: 'black',
      Aurelia: 'yellow',
      Marenesia: 'blue',
      Europa: 'purple',
      Thalassa: 'red',
      Antargis: 'cyan',
    });
    expect(continentOf('AR')?.colour).toBe('#c0c0c0');
    expect(continentOf('AN')?.colour).toBe('#00ffff');
  });
});

describe('a continent’s colour, made readable', () => {
  const INK = '#16181d';
  const INK_MUTED = '#3b4048';
  const colours = [...CONTINENTS.map((continent) => continent.colour), '#5b6470'];

  it('keeps every word at 7:1 or better on its panel, for every continent and for none', () => {
    for (const colour of colours) {
      const palette = paletteOf(colour);
      expect(contrast(INK, palette.panel), colour).toBeGreaterThanOrEqual(7);
      expect(contrast(INK_MUTED, palette.panel), colour).toBeGreaterThanOrEqual(7);
      expect(contrast(INK_MUTED, palette.stripe), colour).toBeGreaterThanOrEqual(7);
    }
    expect(contrast('#ffffff', '#1b1c20')).toBeGreaterThanOrEqual(7);
  });

  it('draws lines and rings that show on paper: 3:1 or better, also for yellow, cyan and silver', () => {
    for (const colour of colours) {
      const palette = paletteOf(colour);
      expect(contrast(palette.edge, '#ffffff'), colour).toBeGreaterThanOrEqual(3);
      expect(contrast(palette.edge, palette.panel), colour).toBeGreaterThanOrEqual(3);
      expect(contrast(palette.edge, palette.stripe), colour).toBeGreaterThanOrEqual(3);
    }
  });

  it('leaves the frame in the wiki’s own colour, and a strong colour’s lines too', () => {
    expect(paletteOf('#0000ff').fill).toBe('#0000ff');
    expect(paletteOf('#0000ff').edge).toBe('#0000ff');
    expect(paletteOf('#ffff00').fill).toBe('#ffff00');
    expect(paletteOf('#ffff00').edge).not.toBe('#ffff00');
  });

  it('never puts a word on the continent’s colour itself', () => {
    for (const continent of CONTINENTS) {
      for (const style of STYLES) {
        for (const side of ['front', 'back'] as const) {
          const { svg } = renderDeck(examples[0]!, { style: style.id, side, continent: continent.id });
          const inks = new Set([...svg.matchAll(/<text[^>]* fill="(#[0-9a-f]{6})"/g)].map((found) => found[1]));
          expect(inks.size, `${continent.id} ${style.id} ${side}`).toBeGreaterThan(0);
          for (const ink of inks) expect(['#16181d', '#3b4048', '#ffffff'], `${continent.id} ${style.id} ${side}`).toContain(ink);
        }
      }
    }
  });
});

describe("ratings by Eurth's own tenths", () => {
  it('stays between 1 and 10, whatever the number', () => {
    for (const value of [0, -5, 1, 1e3, 1e5, 1e7, 1e9, 1e15, Number.NaN]) {
      const rating = decileRating(value, DECILES.population);
      expect(rating).toBeGreaterThanOrEqual(1);
      expect(rating).toBeLessThanOrEqual(10);
    }
    expect(linearRating(68, 50, 86)).toBe(6);
  });

  it("rates a nation against Eurth's nations, not against the real wurld's giants", () => {
    // Seven in ten of Eurth's nations have more than 12.5 million people.
    expect(ratings(card({ population: 12_500_000 })).population).toBe(3);
    expect(ratings(card({ population: 22_400_000 })).population).toBe(6);
    expect(ratings(card({ population: 3_000 })).population).toBe(1);
    expect(ratings(card({ population: 250_000_000 })).population).toBe(10);
    // GDP for each person comes from the two numbers the card has.
    expect(ratings(card({ population: 10_000_000, gdpUsd: 2e11 })).gdpPerPerson).toBe(6);
    // Every list of marks climbs, so a larger number never gets a lower rating.
    for (const marks of Object.values(DECILES)) expect([...marks].sort((x, y) => x - y)).toEqual([...marks]);
  });

  it('judges each card on its own: the same number always gets the same rating', () => {
    const a = ratings(card({ population: 12_500_000 }));
    const b = ratings(card({ population: 12_500_000, areaKm2: 9_000_000 }));
    expect(a.population).toBe(b.population);
  });

  it('leaves out what the profile lacks', () => {
    expect(ratings(card({}))).toEqual({});
  });
});

describe('traits', () => {
  it('come from fixed thresholds', () => {
    const rich = traits(card({ population: 1_000_000, gdpUsd: 80_000_000_000 }));
    expect(rich.map((trait) => trait.id)).toContain('wealthy');
    const crowded = traits(card({ population: 6_000_000, areaKm2: 700 }));
    expect(crowded.map((trait) => trait.id)).toContain('crowded');
    expect(traits(card({ house: 'House of Maravel', heir: 'Prince Edric' }))[0]?.id).toBe('dynasty');
    expect(traits(card({}))).toEqual([]);
  });
});

describe('what each style prints', () => {
  it('monster style: life points from life expectancy, two moves at most', () => {
    const stats = holoStats(card({ lifeExpectancy: 80.6, activeMilitary: 38_500, gdpUsd: 5.12e11, population: 12_500_000 }));
    expect(stats.hp).toBe(160);
    expect(stats.moves).toHaveLength(2);
    expect(stats.moves.every((move) => move.damage % 10 === 0 && move.damage >= 10 && move.damage <= 100)).toBe(true);
  });

  it('spell style: a cost of one to five, power and toughness of one to ten', () => {
    for (const data of examples) {
      const stats = arcaneStats(data);
      if (stats.cost !== undefined) expect(stats.cost).toBeGreaterThanOrEqual(1);
      if (stats.cost !== undefined) expect(stats.cost).toBeLessThanOrEqual(5);
      for (const value of [stats.power, stats.toughness]) if (value !== undefined) expect(value).toBeGreaterThanOrEqual(1);
    }
    expect(arcaneStats(card({ government: 'federal republic' })).typeLine).toBe('Nation — Advisor');
  });

  it('spell style: one or two classes from fixed rules, and a bard when nothing tells', () => {
    expect(classesOf(card({}))).toEqual(['Bard']);
    expect(classesOf(card({ government: 'absolute monarchy', population: 400_000 }))).toEqual(['Noble', 'Halfling']);
    expect(classesOf(card({ population: 2e8, areaKm2: 9e6, gdpUsd: 1.5e13 }))).toEqual(['Merchant', 'Giant']);
    for (const data of examples) expect(classesOf(data).length).toBeLessThanOrEqual(2);
  });

  it('spell style: the mighty get a handicap, the humble a quiet wonder, and nobody without numbers a skill', () => {
    const giant = card({ name: 'Bigland', population: 9e8, areaKm2: 9e6, gdpUsd: 1.9e13, activeMilitary: 1.8e6 });
    const poor = card({ name: 'Smallholm', population: 3e6, areaKm2: 4e4, gdpUsd: 4e9, activeMilitary: 2000 });
    expect(standing(giant)).toBe('mighty');
    expect(standing(poor)).toBe('humble');
    expect(standing(card({ population: 1.2e7, gdpUsd: 5e11, activeMilitary: 4e4 }))).toBe('plain');
    expect(skillOf(card({}))).toBeUndefined();
    // The same nation keeps its skill; the text fits the card.
    expect(skillOf(giant)).toEqual(skillOf(giant));
    for (const data of [giant, poor, ...examples]) {
      const skill = skillOf(data);
      if (!skill) continue;
      expect(skill.name.length).toBeLessThanOrEqual(26);
      expect(skill.text.length).toBeLessThanOrEqual(130);
    }
    // A wealthy, middling nation gets the skill of its first keyword.
    expect(skillOf(card({ name: 'Goldmere', population: 5e6, gdpUsd: 4e11, activeMilitary: 2.3e5 }))?.name).toBe('Discreet Banking');
  });

  it('stats style: always the same six rows, real numbers or a dash', () => {
    const rows = trumpRows(card({ population: 48_200_000 }));
    expect(rows.map((row) => row.label)).toEqual(['Population', 'Area', 'GDP', 'GDP per person', 'Armed forces', 'Life expectancy']);
    expect(rows[0]?.value).toBe('48.2 million');
    expect(rows[1]?.value).toBe('—');
  });
});

describe('drawing', () => {
  it('draws every side of every style for every example, at a playing card’s size', () => {
    for (const data of examples) {
      for (const style of STYLES) {
        for (const side of ['front', 'back'] as const) {
          const drawn = renderDeck(data, { style: style.id, side, continent: 'EU' });
          expect(drawn.width).toBe(DECK_WIDTH);
          expect(drawn.height).toBe(DECK_HEIGHT);
          expect(drawn.svg.startsWith('<svg')).toBe(true);
          expect(drawn.svg.endsWith('</svg>')).toBe(true);
          for (const box of drawn.pictures) {
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.x + box.w).toBeLessThanOrEqual(DECK_WIDTH);
            expect(box.y + box.h).toBeLessThanOrEqual(DECK_HEIGHT);
          }
        }
      }
    }
  });

  it('spell style: a frame for each continent, each a readable card', () => {
    const shapes = new Set<string>();
    for (const continent of [undefined, ...CONTINENTS.map((entry) => entry.id)]) {
      const drawn = renderDeck(examples[0]!, { style: 'arcane', side: 'front', continent, seed: 1 });
      expect(drawn.pictures.map((box) => box.which)).toEqual(['flag', 'arms']);
      // The first panel drawn is the name's bar: its outline is the frame's own.
      shapes.add(/<path d="([^"]+)" fill="url\(#parchment\)"/.exec(drawn.svg)?.[1] ?? '');
    }
    expect(shapes.size).toBe(CONTINENTS.length + 1);
    // Two continents have a pale border: the words on it are ink there, white on the others.
    expect(renderDeck(examples[0]!, { style: 'arcane', side: 'front', continent: 'AR' }).svg).toContain('fill="#c9ccd2"');
    expect(contrast('#16181d', '#c9ccd2')).toBeGreaterThanOrEqual(7);
    expect(contrast('#16181d', '#f6f3ea')).toBeGreaterThanOrEqual(7);
  });

  it('numbers style: a gauge and a rating for each row, and a back of its own', () => {
    const front = renderDeck(examples[0]!, { style: 'trumps', side: 'front', continent: 'AU' }).svg;
    // Six rows, each with a gauge of ten discs and one disc for its rating.
    expect(front.match(/<circle [^>]*r="8" /g)?.length).toBe(60);
    expect(front.match(/<circle cx="670" [^>]*r="24" /g)?.length).toBe(6);
    const back = renderDeck(examples[0]!, { style: 'trumps', side: 'back', continent: 'AU' }).svg;
    expect(back).toContain('>Top facts</text>');
    expect(back).toContain('BEST CARD TO PLAY');
    expect(back).toContain('DID YOU KNOW?');
    for (const data of examples) {
      for (const side of ['front', 'back'] as const) {
        const drawn = renderDeck(data, { style: 'trumps', side }).svg;
        expect(drawn).not.toContain('NaN');
        expect(drawn).not.toContain('undefined');
      }
    }
  });

  it('puts the flag and arms on the front only', () => {
    const full = examples[0]!;
    expect(renderDeck(full, { style: 'holo', side: 'front' }).pictures.map((box) => box.which)).toEqual(['flag', 'arms']);
    expect(renderDeck(full, { style: 'holo', side: 'back' }).pictures).toEqual([]);
  });

  it('names the continent in letters on the back, and by its name for a screen reader, not only in colour', () => {
    const back = renderDeck(examples[0]!, { style: 'trumps', side: 'back', continent: 'MA' });
    expect(back.svg).toContain('>MA</text>');
    // The front carries the continent's sign: a shape, and its name in the picture's label.
    const front = renderDeck(examples[0]!, { style: 'trumps', side: 'front', continent: 'MA' });
    expect(front.svg).toContain('Marenesia');
  });

  it('escapes everything a profile says', () => {
    const drawn = renderDeck(card({ name: '<script>alert(1)</script>', motto: '"&\'' }), { style: 'holo', side: 'front' });
    expect(drawn.svg).not.toContain('<script>');
    expect(drawn.svg).toContain('&lt;script&gt;');
  });

  it('can leave the pictures out for a canvas, and still says where they go', () => {
    const drawn = renderDeck(examples[0]!, { style: 'arcane', side: 'front', pictures: false });
    expect(drawn.svg).not.toContain('<image');
    expect(drawn.pictures).toHaveLength(2);
  });
});
