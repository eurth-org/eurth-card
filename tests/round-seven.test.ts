// What Stijn asked for on the afternoon of 23 December 2026: the numbers card's motto under its
// pictures and its foot like the other cards'; the continent's sign on every front and its two
// letters on every back, in the same place; the spell card's own two signs; white signs on the
// strong colours; the gems in his order; a colour of the visitor's own for the fact card, with
// text that can always be read; a unit of money of the visitor's own, and A$ on Eurth all the
// same; and, in the tool, two steps under the card, green ticks, dotted rings, buttons that
// look like they open something, and a sign on each card style.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CUSTOM, colourOf, customTheme } from '../src/card/custom.ts';
import { CONTINENTS, STYLES } from '../src/card/deck.ts';
import { ICONS, PATTERN_KINDS, contrast, patternKind, renderDeck } from '../src/card/deck-render.ts';
import { EXAMPLES } from '../src/card/examples.ts';
import { facts } from '../src/card/facts.ts';
import * as format from '../src/card/format.ts';
import { THEME_CHOICES, themeOf } from '../src/card/formats.ts';
import { cardLink, readLink } from '../src/card/link.ts';
import { EDIT_FIELDS, typedSections, unread, withEdits } from '../src/card/edit.ts';
import { CARD_SECTIONS, complete, counted, missing, type CardData } from '../src/card/model.ts';
import { readCard } from '../src/card/read.ts';
import { GEM_ORDER, wrapperArt } from '../src/card/wrapper.ts';
import { holoMasks } from '../src/tool/holo.ts';
import { PALETTES } from '../tools/palette.ts';

const examples = EXAMPLES.map((example) => readCard(example.profile as never));
const rich = examples.find((example) => example.seats && example.timeline?.events.length && example.motto && example.arms && example.gdpUsd) as CardData;
const tool = readFileSync(new URL('../src/tool/Card.svelte', import.meta.url), 'utf8');
const bar = readFileSync(new URL('../src/tool/SectionBar.svelte', import.meta.url), 'utf8');

/** A line of text on a card, by what it says: where it stands and how it is set. */
const lineOf = (svg: string, words: string): { x: number; y: number; anchor: string } => {
  const found = new RegExp(`<text x="([\\d.]+)" y="([\\d.]+)"([^>]*)>${words.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}</text>`).exec(svg);
  expect(found, words).not.toBeNull();
  return { x: Number(found?.[1]), y: Number(found?.[2]), anchor: /text-anchor="(\w+)"/.exec(found?.[3] ?? '')?.[1] ?? 'start' };
};
const number = `${counted(rich).length}/${CARD_SECTIONS.length}`;

describe('the numbers card', () => {
  const front = renderDeck(rich, { style: 'trumps', side: 'front', continent: 'AU' }).svg;
  const back = renderDeck(rich, { style: 'trumps', side: 'back', continent: 'AU' }).svg;

  it('sets the motto in the middle, between the pictures and the first row', () => {
    const motto = lineOf(front, `“${rich.motto}”`);
    expect(motto.anchor).toBe('middle');
    expect(motto.x).toBe(375);
    // The pictures end at 432 and the first row starts at 476.
    expect(motto.y).toBeGreaterThan(432);
    expect(motto.y).toBeLessThan(476);
    expect(front.match(new RegExp(`“${rich.motto}”`, 'g'))).toHaveLength(1);
  });

  it('says what kind of nation it is there when there is no motto', () => {
    const plain = renderDeck({ ...rich, motto: undefined }, { style: 'trumps', side: 'front', continent: 'AU' }).svg;
    expect(lineOf(plain, `Aurelia · ${rich.government}`).anchor).toBe('middle');
  });

  it('has the address on the left of its foot and the number on the right, on both sides', () => {
    for (const side of [front, back]) {
      const address = lineOf(side, 'card.eurth.org');
      const count = lineOf(side, number);
      expect(address.anchor).toBe('start');
      expect(address.x).toBeLessThan(100);
      expect(count.anchor).toBe('end');
      expect(count.x).toBeGreaterThan(650);
      expect(count.y).toBe(address.y);
      expect(side).not.toContain('No. ');
    }
  });
});

describe("the continent's badge", () => {
  /** The white disc the badge stands on: the same place on both sides. */
  const disc = (svg: string): string | undefined => /<circle cx="[\d.]+" cy="[\d.]+" r="[\d.]+" fill="#ffffff" stroke="#[0-9a-f]{6}" stroke-width="[\d.]+"\/>/.exec(svg)?.[0];

  it('is the sign on the front and the two letters on the back, in the same place, on every style', () => {
    for (const style of STYLES) {
      for (const continent of CONTINENTS) {
        const front = renderDeck(rich, { style: style.id, side: 'front', continent: continent.id }).svg;
        const back = renderDeck(rich, { style: style.id, side: 'back', continent: continent.id }).svg;
        expect(front, `${style.id} ${continent.id}`).toContain(ICONS[continent.id]);
        expect(front).not.toContain(`>${continent.id}</text>`);
        expect(back).toContain(`>${continent.id}</text>`);
        expect(back).not.toContain(ICONS[continent.id]);
        expect(disc(front)).toBeDefined();
        expect(disc(back)).toBe(disc(front));
      }
    }
  });

  it('is not there at all on a card with no continent', () => {
    for (const style of STYLES) {
      for (const side of ['front', 'back'] as const) {
        const svg = renderDeck(rich, { style: style.id, side }).svg;
        for (const continent of CONTINENTS) {
          expect(svg).not.toContain(ICONS[continent.id]);
          expect(svg).not.toContain(`>${continent.id}</text>`);
        }
      }
    }
  });

  it('gives Marenesia the boat and Thalassa the island, on every style', () => {
    // The boat: a hull under two sails. The island: a mound with a palm on it.
    expect(ICONS.MA).toContain('M12.800 2v12.500H5.300z');
    expect(ICONS.TH).toContain('M1.500 21.500c2.200-3.400');
    expect(ICONS.MA).not.toBe(ICONS.TH);
    for (const style of STYLES) {
      expect(renderDeck(rich, { style: style.id, side: 'front', continent: 'MA' }).svg, style.id).toContain('M12.800 2v12.500H5.300z');
      expect(renderDeck(rich, { style: style.id, side: 'front', continent: 'TH' }).svg, style.id).toContain('M1.500 21.500c2.200-3.400');
    }
  });
});

describe('the signs on the tokens', () => {
  it('are white on the strong colours and ink on the pale ones, and always show', () => {
    const glyph = (continent: (typeof CONTINENTS)[number]): string | undefined => {
      const svg = renderDeck(rich, { style: 'arcane', side: 'back', continent: continent.id }).svg;
      // The first fact's disc, and the sign drawn on it.
      return /<circle cx="[\d.]+" cy="[\d.]+" r="19" fill="(#[0-9a-f]{6})"[^>]*\/><g transform="[^"]+" fill="(#[0-9a-f]{6})"/.exec(svg)?.slice(1).reverse().join(' on ');
    };
    for (const continent of CONTINENTS) {
      const [sign, , ground] = (glyph(continent) ?? '').split(' ');
      expect(sign && ground, continent.id).toBeTruthy();
      expect(contrast(sign as string, ground as string), continent.id).toBeGreaterThanOrEqual(3);
    }
    expect(glyph(CONTINENTS.find((entry) => entry.id === 'TH') as never)).toMatch(/^#ffffff on /);
    expect(glyph(CONTINENTS.find((entry) => entry.id === 'AU') as never)).not.toMatch(/^#ffffff on /);
  });
});

describe("the spell card's frame", () => {
  it('comes in thirteen kinds of pattern, and a number always draws the same one', () => {
    expect(PATTERN_KINDS).toHaveLength(13);
    for (const kind of ['honeycomb', 'diamonds', 'scales', 'waves', 'stars', 'crystal', 'herringbone', 'shells']) expect(PATTERN_KINDS).toContain(kind);
    const first = new Map<string, number>();
    for (let seed = 1; seed < 2000 && first.size < PATTERN_KINDS.length; seed++) if (!first.has(patternKind(seed))) first.set(patternKind(seed), seed);
    expect([...first.keys()].sort()).toEqual([...PATTERN_KINDS].sort());
    const drawn = new Set<string>();
    for (const [kind, seed] of first) {
      const svg = renderDeck(rich, { style: 'arcane', side: 'front', continent: 'EU', seed }).svg;
      expect(renderDeck(rich, { style: 'arcane', side: 'front', continent: 'EU', seed }).svg, kind).toBe(svg);
      expect(svg, kind).not.toMatch(/NaN|undefined|Infinity/);
      drawn.add(svg);
    }
    // No two kinds draw the same frame.
    expect(drawn.size).toBe(PATTERN_KINDS.length);
  });

  it("takes its kind from the nation's name when no number is given, and New pattern always changes the kind", () => {
    const plain = renderDeck(rich, { style: 'arcane', side: 'front', continent: 'EU' }).svg;
    const kind = patternKind(undefined, rich.name);
    const same = [...Array(400).keys()].find((seed) => seed > 0 && patternKind(seed) === kind) as number;
    // Another number of the same kind draws the same sort of shapes; the tool never offers it next.
    expect(patternKind(same)).toBe(kind);
    expect(plain).not.toBe(renderDeck(rich, { style: 'arcane', side: 'front', continent: 'EU', seed: same }).svg);
    expect(tool).toContain('const now = patternKind(pattern, displayName(data));');
    expect(tool).toContain('if (patternKind(next) !== now) break;');
  });

  it('is not too heavy to draw, whichever pattern it gets', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const svg = renderDeck(rich, { style: 'arcane', side: 'front', continent: 'MA', seed }).svg;
      expect(svg.length, `${patternKind(seed)} ${seed}`).toBeLessThan(400_000);
    }
  });

  it('never cuts "Toughness" short, and sets it at the size of "Power"', () => {
    const sizeOf = (svg: string, words: string): string | undefined => new RegExp(`font-size="([\\d.]+)"[^>]*>${words}</text>`).exec(svg)?.[1];
    for (const power of [1, 10]) {
      for (const style of ['arcane'] as const) {
        const strong: CardData = { ...rich, activeMilitary: power === 10 ? 9_000_000 : 1, population: power === 10 ? 1_400_000_000 : rich.population, lifeExpectancy: power === 10 ? 99 : rich.lifeExpectancy };
        const svg = renderDeck(strong, { style, side: 'front', continent: 'TH' }).svg;
        expect(svg).toContain('>Toughness</text>');
        expect(svg).toContain('>Power</text>');
        expect(svg).not.toMatch(/>Tough[a-z]*…/);
        expect(sizeOf(svg, 'Toughness')).toBe(sizeOf(svg, 'Power'));
        expect(Number(sizeOf(svg, 'Toughness'))).toBeGreaterThanOrEqual(16);
      }
    }
  });
});

describe("the spell wrapper's gems", () => {
  it('stand in the order asked for, with Europa in the middle', () => {
    expect(GEM_ORDER).toEqual(['AR', 'AL', 'AU', 'EU', 'MA', 'TH', 'AN']);
    expect(GEM_ORDER[3]).toBe('EU');
    expect([...GEM_ORDER].sort()).toEqual(CONTINENTS.map((continent) => continent.id).sort());
    // From left to right on the wrapper itself: each gem further right than the one before.
    const art = wrapperArt({ style: 'arcane', name: 'Teland', yurt: '' });
    const at = (colour: string): number => Number(new RegExp(`<circle cx="([\\d.]+)" cy="[\\d.]+" r="14" fill="${colour}"`).exec(art)?.[1]);
    const xs = GEM_ORDER.map((id) => at(id === 'AL' ? '#30343c' : (CONTINENTS.find((entry) => entry.id === id)?.colour ?? '')));
    expect(xs.every((x) => Number.isFinite(x))).toBe(true);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });
});

describe('a unit of money', () => {
  it('is dollars unless one is typed, and stands apart from the number when it ends in a letter', () => {
    expect(format.money(512e9)).toBe('$512 billion');
    expect(format.money(512e9, '€')).toBe('€512 billion');
    expect(format.money(41_026, 'kr')).toBe('kr 41,026');
    expect(format.money(41_026, 'A$')).toBe('A$41,026');
  });

  it('takes letters, currency signs and full stops only, six at most', () => {
    for (const good of ['€', '£', 'kr', 'Fr.', 'zł', 'R$', 'USD', ' ₿ ']) expect(format.moneyUnit(good), good).toBe(good.trim());
    for (const bad of ['', '   ', '<b>', 'a&b', '"', 'seven77', 'much too long', '12', 7, null, undefined]) expect(format.moneyUnit(bad), String(bad)).toBeUndefined();
  });

  it('is always A$ for a nation with a continent, whatever was typed', () => {
    expect(format.signOf({})).toBe('$');
    expect(format.signOf({ moneyUnit: '€' })).toBe('€');
    expect(format.signOf({ moneyUnit: '€', onEurth: true })).toBe('A$');
    expect(format.signOf({ moneyUnit: '<b>' })).toBe('$');
  });

  it('is on the fact card and on every game card', () => {
    const euro = { ...rich, moneyUnit: '€' };
    const gdp = facts(euro).find((fact) => fact.id === 'gdp');
    expect(gdp?.value.startsWith('€')).toBe(true);
    const front = renderDeck(euro, { style: 'trumps', side: 'front' }).svg;
    expect(front).toContain('>€');
    expect(front).not.toContain('>A$<');
    expect(front).not.toMatch(/>\$\d/);
    // With a continent the typed unit gives way.
    const eurth = renderDeck(euro, { style: 'trumps', side: 'front', continent: 'EU' }).svg;
    expect(eurth).toContain('>A$');
    expect(eurth).not.toContain('€');
    // The spell card's front has no sums on it; the other two have.
    for (const style of ['holo', 'trumps'] as const) expect(renderDeck({ ...rich, moneyUnit: 'kr' }, { style, side: 'front' }).svg).toContain('kr ');
  });

  it('travels in the link, and an older link still reads', async () => {
    const state = { data: rich, format: 'preview', layout: 'classic', theme: 'night' } as const;
    const plain = await readLink((await cardLink(state)).url);
    expect(plain?.unit).toBeUndefined();
    expect(plain?.custom).toBeUndefined();
    const back = await readLink((await cardLink({ ...state, unit: 'kr' })).url);
    expect(back?.unit).toBe('kr');
    expect((await readLink((await cardLink({ ...state, unit: '<script>' })).url))?.unit).toBeUndefined();
  });
});

describe("a colour of the visitor's own", () => {
  it('is a third choice beside Night and Light', () => {
    expect(THEME_CHOICES.map((entry) => entry.name)).toEqual(['Night', 'Light', 'Custom']);
    expect(themeOf('custom')).toBe('custom');
    expect(themeOf('nonsense')).toBe('night');
  });

  it('takes a hex colour and nothing else', () => {
    expect(colourOf('#2698D4')).toBe('#2698d4');
    for (const bad of ['red', '#fff', '2698d4', '#2698d4;', 'url(x)', 7, null]) expect(colourOf(bad), String(bad)).toBeUndefined();
    expect(customTheme('javascript:alert(1)', PALETTES).ground).toBe(DEFAULT_CUSTOM);
  });

  it('keeps every word readable on any colour there is', () => {
    const steps = [0, 51, 102, 153, 204, 255];
    const hex = (value: number): string => value.toString(16).padStart(2, '0');
    for (const r of steps) {
      for (const g of steps) {
        for (const b of steps) {
          const ground = `#${hex(r)}${hex(g)}${hex(b)}`;
          const theme = customTheme(ground, PALETTES);
          expect(theme.ground).toBe(ground);
          expect(contrast(theme.text, ground), `text on ${ground}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(theme.muted, ground), `muted on ${ground}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(theme.line, ground), `line on ${ground}`).toBeGreaterThanOrEqual(3);
          expect(contrast(theme.gold, ground), `gold on ${ground}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('turns the text light on a dark colour and dark on a light one', () => {
    expect(contrast(customTheme('#10203a', PALETTES).text, '#ffffff')).toBeLessThan(2);
    expect(contrast(customTheme('#f4e9c8', PALETTES).text, '#000000')).toBeLessThan(2);
  });

  it('travels in the link with its colour', async () => {
    const state = { data: rich, format: 'preview', layout: 'classic', theme: 'custom', custom: '#7a1f3d' } as const;
    const back = await readLink((await cardLink(state)).url);
    expect(back?.theme).toBe('custom');
    expect(back?.custom).toBe('#7a1f3d');
    // Night and Light carry no colour.
    expect((await readLink((await cardLink({ ...state, theme: 'light' })).url))?.custom).toBeUndefined();
  });
});

describe("the foil card's edge", () => {
  it('is lit over the whole frame, up to the plates and their round corners', () => {
    for (const side of ['front', 'back'] as const) {
      const edge = holoMasks(side, [], undefined).edge.replace(/%20/g, ' ');
      // The card's own outline, and the plates' outline cut out of it: both with round corners.
      expect(edge).toContain('M36 0H714a36 36 0 0 1 36 36');
      expect(edge).toContain('M55 36H695a17 17 0 0 1 17 17');
      expect(edge).not.toContain('M24 24H726');
    }
  });
});

describe('the tool', () => {
  it('has "Save & share" and "Export" under the card, in one block that is pinned beside the steps', () => {
    const side = tool.slice(tool.indexOf('<div class="side">'));
    expect(side.indexOf('id="step-result"')).toBeGreaterThan(0);
    expect(side.indexOf('id="step-share"')).toBeGreaterThan(side.indexOf('id="step-result"'));
    expect(side.indexOf('id="step-export"')).toBeGreaterThan(side.indexOf('id="step-share"'));
    // Steps 1 to 4 stay in the other column.
    expect(tool.indexOf('id="step-profile"')).toBeLessThan(tool.indexOf('<div class="side">'));
    expect(tool).toMatch(/\.side \{\s+position: sticky;\s+[^}]*top: calc\(var\(--eu-sticky-top, 0px\) \+ var\(--steps-bar\) \+ var\(--space-4\)\);/);
    // On a phone the card comes first and the two steps last.
    expect(tool).toMatch(/\.side \{\s+display: contents;/);
    expect(tool).toMatch(/\.after \{\s+order: 1;/);
  });

  it('lets the steps’ bar reach a step in the pinned block', () => {
    expect(readFileSync(new URL('../src/tool/reveal.ts', import.meta.url), 'utf8')).toContain("getComputedStyle(node).position === 'sticky'");
    // A button there that the Tab key reaches below the window is brought into view too.
    expect(tool).toContain('<div class="after" bind:this={after} onfocusin={reveal}>');
    expect(bar).toContain('onclick={(event) => jump(event, step.id)}');
    expect(tool).toMatch(/id: 'step-share'[^}]*aside: true/);
    expect(tool).toMatch(/id: 'step-export'[^}]*aside: true/);
  });

  it('marks what is there with a green tick and what is missing with a dotted ring', () => {
    expect(tool).toMatch(/\.mark \{[^}]*color: var\(--success-text\);/);
    expect(tool).toMatch(/\.ring \{[^}]*border: 2px dotted /);
    expect(tool).not.toContain('dashed');
  });

  it('shows that "The card in words" opens: a button with an arrow', () => {
    expect(tool).toContain('<summary class="eu-btn"><span class="chevron"><Icon icon={faChevronDown} /></span> The card in words</summary>');
    expect(tool).toContain('<summary class="eu-btn"><span class="chevron"><Icon icon={faChevronDown} /></span> What is a profile file?</summary>');
    expect(tool).toMatch(/\.words\[open\] \.chevron \{\s+transform: rotate\(180deg\);/);
  });

  it('has a sign on each card style, a colour picker for Custom, and a field for the unit of money', () => {
    expect(tool).toContain('const STYLE_ICON = { fact: faAddressCard, holo: faBoltLightning, arcane: faWandMagicSparkles, trumps: faRankingStar } as const;');
    expect(tool).toContain('<input type="color" bind:value={custom}');
    expect(tool).toContain('id="money-unit"');
    expect(tool).toContain('disabled={Boolean(continent)}');
    expect(tool).toContain('A nation of Eurth counts in A$, the Adapton Solidus.');
  });
});

describe('the sections a card counts', () => {
  const full = examples.find((example) => example.filled.length === 16) as CardData;

  it('are the ten that put something on a picture, the ruling house among them', () => {
    expect(CARD_SECTIONS).toEqual(['identity', 'flag', 'arms', 'government', 'seats', 'stats', 'dynasty', 'timeline', 'bank', 'wiki']);
    // Why the ruling house stays: it is on the front of a foil card and of a spell card.
    expect(renderDeck(full, { style: 'holo', side: 'front' }).svg).toContain('>Dynasty</text>');
    expect(renderDeck({ ...full, house: undefined, heir: undefined }, { style: 'holo', side: 'front' }).svg).not.toContain('>Dynasty</text>');
    expect(renderDeck(full, { style: 'arcane', side: 'front' }).svg).toContain('Dynasty');
  });

  it('are what the count on a card, the list in the tool and the gold edge go by', () => {
    expect(counted(full)).toHaveLength(10);
    expect(lineOf(renderDeck(full, { style: 'trumps', side: 'front' }).svg, '10/10').anchor).toBe('end');
    // The six that are left out change neither the count nor the gold edge.
    const lean = { ...full, filled: full.filled.filter((name) => !['names', 'calendar', 'passport', 'rank', 'cities', 'anthem'].includes(name)) };
    expect(complete(lean)).toBe(true);
    expect(missing(lean)).toEqual([]);
    expect(renderDeck(lean, { style: 'trumps', side: 'front' }).svg).toContain('>10/10</text>');
    // One of the ten missing, and the edge is gone.
    const short = { ...full, filled: full.filled.filter((name) => name !== 'dynasty') };
    expect(complete(short)).toBe(false);
    expect(missing(short)).toEqual(['dynasty']);
    expect(tool).toContain('{#each CARD_SECTIONS as section (section)}');
    expect(tool).toContain('{filled} of {CARD_SECTIONS.length}');
  });

  it('are still not all a card reads: the other six reach its words and its Markdown', () => {
    expect(full.anthem && full.namingLanguage && full.passportColour && full.highestRank && full.calendar && full.largestCity).toBeTruthy();
    const labels = facts(full).map((fact) => fact.label);
    for (const label of ['Anthem', 'Passport', 'Calendar', 'Highest rank', 'Living in towns']) expect(labels, label).toContain(label);
  });
});

describe('the side of the road', () => {
  it('can be chosen in the facts, and is kept to left or right', () => {
    const field = EDIT_FIELDS.find((entry) => entry.id === 'drivesOn');
    expect(field).toMatchObject({ label: 'Drives on', section: 'wiki', kind: 'choice', options: ['left', 'right'] });
    const bare = readCard({});
    expect(withEdits(bare, { drivesOn: 'left' }).drivesOn).toBe('left');
    expect(withEdits({ ...bare, drivesOn: 'right' }, { drivesOn: '' }).drivesOn).toBeUndefined();
    // Anything else changes nothing, and is said to be unreadable.
    expect(withEdits({ ...bare, drivesOn: 'right' }, { drivesOn: '<b>' }).drivesOn).toBe('right');
    expect(unread({ drivesOn: 'sideways' })).toEqual(['drivesOn']);
    expect(typedSections({ drivesOn: 'left' })).toEqual(['wiki']);
    // The side of the road is all a card shows of the wiki page: emptied, the page no longer counts.
    const driven = { ...bare, drivesOn: 'right' as const, filled: ['identity', 'wiki'] as CardData['filled'] };
    expect(withEdits(driven, { drivesOn: '' }).filled).toEqual(['identity']);
    expect(withEdits(driven, { drivesOn: 'left' }).filled).toEqual(['identity', 'wiki']);
    expect(facts(withEdits(bare, { drivesOn: 'left' })).find((fact) => fact.id === 'drivesOn')?.value).toBe('The left');
    expect(tool).toContain('<select class="eu-select" id="fact-{field.id}"');
  });

  it('travels in the link', async () => {
    const typed = withEdits({ ...readCard({}), name: 'Typedland' }, { drivesOn: 'left' });
    const back = await readLink((await cardLink({ data: typed, format: 'preview', layout: 'classic', theme: 'night' })).url);
    expect(back?.data.drivesOn).toBe('left');
  });
});
