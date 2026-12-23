// Drawing the game styles: a front and a back as SVG strings, 750 x 1050 (a playing card's
// 63 x 88 mm at 300 dpi). Every piece of text is escaped; the flag and arms go in as images by
// data address, never as markup, exactly as the fact card does it.
//
// These three styles are the one place in Card that is allowed to be fancy (Stijn, 21 December
// 2026): gradients, textures, a serif. The fact card stays flat and within the handbook.
//
// Each style is Card's own take on the feel of a kind of game card. No frame, symbol, wording
// or arrangement is taken from a real game: the layouts here were drawn for Card.
//
// Colour rules, so any continent colour keeps the text readable (WCAG AAA):
//   - the continent colour only ever fills frames, tokens, tabs and rules, never behind text;
//   - every word sits in ink on a pale panel, or in white on the near-black frame;
//   - the flag and arms sit on plain white, so the tint never changes their colours.
// Textures are drawn in lighter tones over the panels, so they can only add contrast.

import { CONTINENTS, NO_CONTINENT_COLOUR, arcaneStats, holoStats, trumpRows, type ContinentId, type Move, type StyleId } from './deck.ts';
import { facts, type Fact, type FactId } from './facts.ts';
import { group as grouped, moneyUnit } from './format.ts';
import { SECTIONS, complete, displayName, type CardData, type Picture } from './model.ts';
import { seeded, type Rng } from './random.ts';
import { dataAddress, escape, mix } from './render.ts';
import { hollow, seatChart } from './seats.ts';
import { estimate, fit, type Measure } from './text.ts';

export const DECK_WIDTH = 750;
export const DECK_HEIGHT = 1050;

export interface DeckOptions {
  style: StyleId;
  continent?: ContinentId;
  side: 'front' | 'back';
  /**
   * Which pattern the spell style's frame gets: any whole number. The same number always draws
   * the same pattern; without one, the nation's name picks it.
   */
  seed?: number;
  /** The suite's sans-serif stack. */
  sans?: string;
  mono?: string;
  /** The gold of a complete nation's edge. */
  gold?: string;
  measure?: Measure;
  /** False leaves the flag and arms out, to be laid over the card on a canvas. Default true. */
  pictures?: boolean;
}

/** Where a flag or the arms goes, for a canvas that draws them separately. */
export interface DeckPicture {
  which: 'flag' | 'arms';
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DeckCard {
  svg: string;
  pictures: DeckPicture[];
  width: number;
  height: number;
}

const INK = '#16181d';
const INK_MUTED = '#3b4048';
const WHITE = '#ffffff';
const FRAME_DARK = '#1b1c20';
const PAPER = '#f7f5f0';
/** A book face every device has one of: nothing is downloaded. Only the spell style uses it. */
const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", "URW Palladio L", Georgia, "Times New Roman", serif';
/** The serif runs a little wider than the sans the widths are worked out for. */
const SERIF_WIDER = 1.08;

const n = (value: number): string => String(Math.round(value * 100) / 100);

/** How bright a colour is, from 0 (black) to 1 (white), as WCAG counts it. */
function luminance(hex: string): number {
  const part = (at: number): number => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}

/** The contrast between two colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The colour of a symbol on a token: white wherever white shows well enough (3 to 1, what a
 * sign needs), and ink on the pale colours. By the numbers ink edges out white on a strong red,
 * but to the eye the white sign is the clearer one there.
 */
const on = (colour: string): string => (contrast(WHITE, colour) >= 3 ? WHITE : INK);

/** What a card makes of its continent's colour. */
export interface Palette {
  /** The colour itself, for the frame and other large fills. Never behind text. */
  fill: string;
  /** For rules, outlines and rings on a pale ground: the colour, deepened until it shows (3:1). */
  edge: string;
  /** A pale panel with a breath of the colour in it, on which every word keeps 7:1. */
  panel: string;
  /** A fainter band of the same, for every other row of a table. */
  stripe: string;
}

/**
 * A continent's colour made fit for a card. Yellow, cyan and silver are too pale to draw a line
 * with on paper, and black and blue too heavy to mix far into a panel, so each part is worked
 * out against the inks it has to stand beside.
 */
export function paletteOf(colour: string): Palette {
  let edge = colour;
  for (let step = 0; step < 20 && (contrast(edge, WHITE) < 3.2 || contrast(edge, PAPER) < 3.2); step++) edge = mix(edge, INK, 0.1);
  let share = 0.84;
  let panel = mix(colour, PAPER, share);
  while (share < 1 && (contrast(INK_MUTED, panel) < 7.3 || contrast(edge, panel) < 3)) {
    share = Math.min(1, share + 0.02);
    panel = mix(colour, PAPER, share);
  }
  return { fill: colour, edge, panel, stripe: mix(panel, WHITE, 0.5) };
}

interface Ctx {
  data: CardData;
  tint: string;
  /** The tint deepened for lines and rings. */
  edge: string;
  /** The pale panel words sit on. */
  panel: string;
  stripe: string;
  badge?: string;
  continentName?: string;
  sans: string;
  mono: string;
  gold: string;
  measure: Measure;
  pictures: boolean;
  seed: number;
  defs: string[];
  parts: string[];
  placed: DeckPicture[];
}

interface TextSpec {
  x: number;
  y: number;
  width: number;
  size: number;
  minSize?: number;
  maxLines?: number;
  weight?: 400 | 700;
  italic?: boolean;
  mono?: boolean;
  serif?: boolean;
  fill?: string;
  align?: 'start' | 'middle' | 'end';
  lineHeight?: number;
  /** Letters set a little apart, for small capitals. */
  tracking?: number;
}

/** Text fitted to its width, top at y. Returns the height it took. */
function text(ctx: Ctx, value: string, spec: TextSpec): number {
  if (!value) return 0;
  const weight = spec.weight ?? 400;
  const wider = spec.serif ? SERIF_WIDER : 1;
  const tracking = spec.tracking ?? 0;
  const fitted = fit(value, {
    width: spec.width,
    size: spec.size,
    minSize: spec.minSize ?? spec.size,
    maxLines: spec.maxLines ?? 1,
    weight,
    mono: spec.mono,
    measure: (words, how) => ctx.measure(words, how) * wider + words.length * tracking * how.size,
  });
  const lineHeight = (spec.lineHeight ?? 1.25) * fitted.size;
  const align = spec.align ?? 'start';
  const x = align === 'start' ? spec.x : align === 'middle' ? spec.x + spec.width / 2 : spec.x + spec.width;
  const attributes = [
    `font-family="${escape(spec.mono ? ctx.mono : spec.serif ? SERIF : ctx.sans)}"`,
    `font-size="${n(fitted.size)}"`,
    `font-weight="${weight}"`,
    `fill="${spec.fill ?? INK}"`,
    align === 'start' ? '' : `text-anchor="${align}"`,
    spec.italic ? 'font-style="italic"' : '',
    tracking ? `letter-spacing="${n(tracking * fitted.size)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  fitted.lines.forEach((line, index) => {
    const baseline = spec.y + lineHeight * index + lineHeight / 2 + fitted.size * 0.35;
    ctx.parts.push(`<text x="${n(x)}" y="${n(baseline)}" ${attributes}>${escape(line)}</text>`);
  });
  return lineHeight * fitted.lines.length;
}

const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ''): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`;

/** A colour running into another, corner to corner or top to bottom. Returns what to fill with. */
function gradient(ctx: Ctx, id: string, stops: readonly (readonly [number, string])[], down = false): string {
  ctx.defs.push(
    `<linearGradient id="${id}" x1="0" y1="0" x2="${down ? 0 : 1}" y2="1">${stops.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('')}</linearGradient>`,
  );
  return `url(#${id})`;
}

/** One picture, whole and centred in its box. */
function picture(ctx: Ctx, which: 'flag' | 'arms', source: Picture, x: number, y: number, w: number, h: number): void {
  const width = Math.min(w, h * source.ratio);
  const height = width / source.ratio;
  const box = { which, x: x + (w - width) / 2, y: y + (h - height) / 2, w: width, h: height };
  ctx.placed.push(box);
  if (ctx.pictures) {
    ctx.parts.push(
      `<image href="${escape(dataAddress(source.svg))}" x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" preserveAspectRatio="xMidYMid meet"/>`,
    );
  }
  // A hairline round the flag, so a white flag keeps its edge on the white panel.
  if (which === 'flag') {
    ctx.parts.push(`<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" fill="none" stroke="#c9ccd1" stroke-width="1.5"/>`);
  }
}

/** The flag and the arms side by side on white, like the top of a wiki page. */
function pictureWindow(ctx: Ctx, x: number, y: number, w: number, h: number, border: string, thick = 4, serif = false, shape?: Shape, rise = 0): void {
  ctx.parts.push(
    shape
      ? `<path d="${shape(x, y, w, h)}" fill="${WHITE}" stroke="${border}" stroke-width="${thick}" stroke-linejoin="round"/>`
      : rect(x, y, w, h, WHITE, `stroke="${border}" stroke-width="${thick}" rx="6"`),
  );
  // Under a shaped top (an arch, a gable) the pictures keep below where it comes down.
  const pad = 26;
  const lift = Math.max(0, rise - 12);
  y += lift;
  h -= lift;
  const { flag, arms } = ctx.data;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  if (flag && arms) {
    const gap = 32;
    const flagW = (innerW - gap) * 0.6;
    picture(ctx, 'flag', flag, x + pad, y + pad, flagW, innerH);
    picture(ctx, 'arms', arms, x + pad + flagW + gap, y + pad, innerW - flagW - gap, innerH);
  } else if (flag) {
    picture(ctx, 'flag', flag, x + pad, y + pad, innerW, innerH);
  } else if (arms) {
    picture(ctx, 'arms', arms, x + pad, y + pad, innerW, innerH);
  } else {
    // No pictures yet: the name's first letter, large, as a book sets a drop capital.
    const letter = Array.from(displayName(ctx.data))[0] ?? '?';
    text(ctx, letter.toUpperCase(), { x, y: y + h / 2 - 110, width: w, size: 150, weight: 700, fill: INK_MUTED, align: 'middle', serif });
    text(ctx, 'No flag or arms yet', { x, y: y + h - 62, width: w, size: 22, fill: INK_MUTED, align: 'middle', serif });
  }
}

/** The continent badge: two letters or the continent's sign on white, ringed in the continent's colour. */
function badge(ctx: Ctx, cx: number, cy: number, r: number, serif = false, sign = false, swapped: Readonly<Record<string, string>> = {}): void {
  if (!ctx.badge) return;
  ctx.parts.push(
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${WHITE}" stroke="${ctx.edge}" stroke-width="${n(r * 0.22)}"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 1.13)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`,
  );
  // On every style the front shows the continent's sign and the back its two letters, in the
  // same place on both sides. A card with no continent has no badge at all.
  const name = swapped[ctx.badge] ?? ctx.badge;
  if (sign && name in ICONS) icon(ctx, name as IconName, cx - r * 0.68, cy - r * 0.68, r * 1.36);
  else text(ctx, ctx.badge, { x: cx - r, y: cy - r * 0.62, width: r * 2, size: r * 0.9, weight: 700, align: 'middle', lineHeight: 1.4, serif });
}

/** On the spell style Marenesia carries the boat and Thalassa the island (Stijn, 23 December 2026). */
const SPELL_SIGNS = { MA: 'TH', TH: 'MA' } as const;

/** A complete nation: two gold lines just inside the edge, told by their shape as well. */
function goldEdge(ctx: Ctx, inset: number, radius: number): void {
  if (!complete(ctx.data)) return;
  ctx.parts.push(
    `<rect x="${inset}" y="${inset}" width="${DECK_WIDTH - inset * 2}" height="${DECK_HEIGHT - inset * 2}" rx="${radius}" fill="none" stroke="${ctx.gold}" stroke-width="5"/>`,
    `<rect x="${inset + 9}" y="${inset + 9}" width="${DECK_WIDTH - (inset + 9) * 2}" height="${DECK_HEIGHT - (inset + 9) * 2}" rx="${Math.max(0, radius - 9)}" fill="none" stroke="${ctx.gold}" stroke-width="2"/>`,
  );
}

/** How many of the sixteen sections the nation has, as a collector's number: "12/16". */
const collected = (data: CardData): string => `${SECTIONS.filter((section) => data.filled.includes(section)).length}/${SECTIONS.length}`;

/** A small mark for the foot of a card: a star for a complete nation, a dot otherwise. */
function rarity(ctx: Ctx, cx: number, cy: number): void {
  if (!complete(ctx.data)) {
    ctx.parts.push(`<circle cx="${cx}" cy="${cy}" r="6" fill="${INK_MUTED}"/>`);
    return;
  }
  const points = Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 === 0 ? 10 : 4.2;
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    return `${n(cx + radius * Math.cos(angle))},${n(cy + radius * Math.sin(angle))}`;
  }).join(' ');
  ctx.parts.push(`<polygon points="${points}" fill="${ctx.gold}" stroke="${INK}" stroke-width="1.5"/>`);
}

// ---------------------------------------------------------------------------------------------
// The monster style: a bright card with a foil frame, tokens beside each move and big numbers.

/** The symbol on a move's tokens: crossed swords, the sign for money, two people. */
const SYMBOLS: Record<Move['kind'], IconName> = { forces: 'swords', gdp: 'coin', population: 'people' };

/** One token: a disc in the continent's colour, lit from the top left, with its symbol. */
function token(ctx: Ctx, kind: Move['kind'], cx: number, cy: number, r: number): void {
  const glyph = on(ctx.tint);
  ctx.parts.push(
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="url(#frame)" stroke="${INK}" stroke-width="2.5"/>`,
    `<ellipse cx="${n(cx - r * 0.25)}" cy="${n(cy - r * 0.42)}" rx="${n(r * 0.5)}" ry="${n(r * 0.26)}" fill="${WHITE}" opacity="0.45"/>`,
    `<g transform="translate(${n(cx - r * 0.62)} ${n(cy - r * 0.62)}) scale(${n((r * 1.24) / 24)})" fill="${glyph}" font-family="${escape(ctx.sans)}">${ICONS[SYMBOLS[kind]]}</g>`,
  );
}

/** A pale plate for words to sit on, with the continent's edge and a white line inside it. */
function plate(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number, fill = ctx.panel): void {
  ctx.parts.push(
    rect(x, y, w, h, fill, `rx="${radius}" stroke="${ctx.edge}" stroke-width="2.5"`),
    `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="${Math.max(0, radius - 4)}" fill="none" stroke="${WHITE}" stroke-opacity="0.8" stroke-width="1.5"/>`,
  );
}

/** A four-pointed star, as light catches on foil. */
const glint = (cx: number, cy: number, r: number): string =>
  `<path d="M${n(cx)} ${n(cy - r)}Q${n(cx + r * 0.12)} ${n(cy - r * 0.12)} ${n(cx + r)} ${n(cy)}Q${n(cx + r * 0.12)} ${n(cy + r * 0.12)} ${n(cx)} ${n(cy + r)}Q${n(cx - r * 0.12)} ${n(cy + r * 0.12)} ${n(cx - r)} ${n(cy)}Q${n(cx - r * 0.12)} ${n(cy - r * 0.12)} ${n(cx)} ${n(cy - r)}z"/>`;

/**
 * The foil frame and the field inside it: the continent's colour at full strength, crossed by
 * a lattice, rays of light and a scatter of glints. Words never sit on the field itself: each
 * block of them gets a pale plate (see plate), so the colour can be loud and the text plain.
 */
function holoChrome(ctx: Ctx): void {
  const { tint } = ctx;
  gradient(ctx, 'frame', [
    [0, mix(tint, WHITE, 0.6)],
    [0.16, tint],
    [0.34, mix(tint, WHITE, 0.78)],
    [0.5, tint],
    [0.72, mix(tint, INK, 0.42)],
    [0.88, tint],
    [1, mix(tint, WHITE, 0.55)],
  ]);
  gradient(ctx, 'field', [
    [0, mix(tint, WHITE, 0.18)],
    [0.5, mix(tint, WHITE, 0.5)],
    [1, mix(tint, INK, 0.12)],
  ]);
  ctx.defs.push(
    '<clipPath id="inside"><rect x="24" y="24" width="702" height="1002" rx="20"/></clipPath>',
    `<pattern id="lattice" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H34M0 0V34" stroke="${WHITE}" stroke-opacity="0.3" stroke-width="2"/></pattern>`,
  );
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, 'url(#frame)', 'rx="36"'),
    `<rect x="6" y="6" width="${DECK_WIDTH - 12}" height="${DECK_HEIGHT - 12}" rx="31" fill="none" stroke="${WHITE}" stroke-opacity="0.6" stroke-width="2"/>`,
    `<rect x="16" y="16" width="${DECK_WIDTH - 32}" height="${DECK_HEIGHT - 32}" rx="25" fill="none" stroke="${INK}" stroke-opacity="0.45" stroke-width="2"/>`,
    rect(24, 24, 702, 1002, 'url(#field)', `rx="20" stroke="${INK}" stroke-width="2"`),
  );
  // Rays of light from the top corner, a lattice over everything, and glints where it catches.
  const rays: string[] = [];
  for (let index = 0; index < 11; index += 2) {
    const a = ((94 + index * 8) * Math.PI) / 180;
    const b = ((94 + (index + 1) * 8) * Math.PI) / 180;
    rays.push(`<polygon points="726,24 ${n(726 + 1500 * Math.cos(a))},${n(24 + 1500 * Math.sin(a))} ${n(726 + 1500 * Math.cos(b))},${n(24 + 1500 * Math.sin(b))}"/>`);
  }
  const random = seeded(ctx.seed);
  const glints: string[] = [];
  for (let index = 0; index < 26; index++) glints.push(glint(30 + random() * 690, 30 + random() * 990, 5 + random() * 11));
  ctx.parts.push(
    `<g clip-path="url(#inside)"><g fill="${WHITE}" opacity="0.28">${rays.join('')}</g><rect x="24" y="24" width="702" height="1002" fill="url(#lattice)"/><g fill="${WHITE}" opacity="0.85">${glints.join('')}</g></g>`,
  );
}

/**
 * The plates of the foil style that words sit on, as x, y, width, height and corner: the front's
 * plate for the ability and the moves, and the back's from under the name down. The light is
 * cut to these same shapes (src/tool/holo.ts).
 */
export const HOLO_WORDS = { front: [38, 508, 674, 364, 18], back: [38, 118, 674, 894, 18] } as const;

/**
 * The foot of a card, the same on both of its sides: the address on the left, the collector's
 * number on the right with its dot or star, and (where asked) the continent's name between them.
 */
function foot(ctx: Ctx, left: number, right: number, y: number, continent = false): void {
  const number = collected(ctx.data);
  const wide = ctx.measure(number, { size: 16, mono: true });
  text(ctx, 'card.eurth.org', { x: left, y, width: 200, size: 16, fill: INK_MUTED });
  if (continent && ctx.continentName) {
    text(ctx, ctx.continentName.toUpperCase(), { x: (left + right) / 2 - 110, y, width: 220, size: 15, weight: 700, fill: INK_MUTED, align: 'middle', tracking: 0.1 });
  }
  text(ctx, number, { x: right - wide - 4, y, width: wide + 4, size: 16, fill: INK_MUTED, align: 'end', mono: true });
  rarity(ctx, right - wide - 20, y + 11);
}

function holoFront(ctx: Ctx): void {
  const stats = holoStats(ctx.data);
  const { edge, stripe } = ctx;
  holoChrome(ctx);

  // The name plate: name, life points and badge.
  plate(ctx, 38, 36, 674, 70, 16);
  badge(ctx, 672, 71, 25, false, true);
  const right = ctx.badge ? 634 : 694;
  let nameWidth = right - 58;
  if (stats.hp !== undefined) {
    const figure = String(stats.hp);
    const width = ctx.measure(figure, { size: 46, weight: 700 }) + 6;
    text(ctx, figure, { x: right - width, y: 42, width, size: 46, weight: 700, align: 'end' });
    text(ctx, 'HP', { x: right - width - 46, y: 62, width: 42, size: 20, weight: 700, fill: INK_MUTED, align: 'end' });
    nameWidth = right - width - 58 - 58;
  }
  text(ctx, displayName(ctx.data), { x: 58, y: 45, width: nameWidth, size: 40, minSize: 22, weight: 700 });

  // The picture, in a thick frame of the same foil.
  ctx.parts.push(
    rect(38, 116, 674, 334, 'url(#frame)', `rx="14" stroke="${INK}" stroke-width="2.5"`),
    `<rect x="44" y="122" width="662" height="322" rx="10" fill="none" stroke="${WHITE}" stroke-opacity="0.7" stroke-width="1.5"/>`,
  );
  pictureWindow(ctx, 54, 132, 642, 302, INK, 2.5);

  // A slanted strip under it: the motto. (What kind of nation it is stands on the back.) A
  // nation without a motto keeps its kind and its continent here.
  const strip = ctx.data.motto ? `“${ctx.data.motto}”` : [ctx.data.government, ctx.continentName].filter(Boolean).join(' · ');
  ctx.parts.push(`<path d="M78 460H694l-16 38H62z" fill="${stripe}" stroke="${edge}" stroke-width="2.5"/>`);
  text(ctx, strip || 'A nation of Eurth', { x: 96, y: 466, width: 566, size: 20, minSize: 13, italic: true, fill: INK_MUTED, align: 'middle' });

  // One plate for the ability and the moves. They stand in its middle, however many there are.
  const [wx, wy, ww, wh, wr] = HOLO_WORDS.front;
  plate(ctx, wx, wy, ww, wh, wr);
  const moves = stats.moves.slice(0, 2);
  const room = wh - 24 - (stats.ability ? 86 : 0);
  const rowH = moves.length ? Math.min(150, room / moves.length) : 0;
  let y = wy + 12 + (room - rowH * moves.length) / 2;
  if (stats.ability) {
    ctx.parts.push(rect(56, y + 6, 124, 34, INK, 'rx="17"'));
    text(ctx, 'ABILITY', { x: 56, y: y + 8, width: 124, size: 17, weight: 700, fill: WHITE, align: 'middle', tracking: 0.08 });
    text(ctx, stats.ability.name, { x: 194, y: y + 2, width: 500, size: 32, weight: 700 });
    text(ctx, stats.ability.reason, { x: 56, y: y + 46, width: 640, size: 20, minSize: 15, fill: INK_MUTED });
    y += 86;
  }
  for (const [index, move] of moves.entries()) {
    if (index > 0 || stats.ability) ctx.parts.push(`<line x1="56" y1="${n(y)}" x2="694" y2="${n(y)}" stroke="${edge}" stroke-width="2"/>`);
    const tokens = Math.max(1, Math.min(3, Math.ceil(move.damage / 34)));
    const mid = y + rowH / 2;
    for (let at = 0; at < tokens; at++) token(ctx, move.kind, 80 + at * 48, mid, 22);
    text(ctx, move.name, { x: 214, y: mid - 38, width: 330, size: 32, minSize: 22, weight: 700 });
    text(ctx, move.detail, { x: 214, y: mid + 6, width: 330, size: 20, minSize: 15, fill: INK_MUTED });
    text(ctx, String(move.damage), { x: 552, y: mid - 40, width: 142, size: 62, weight: 700, align: 'end' });
    y += rowH;
  }
  if (!moves.length && !stats.ability) {
    text(ctx, 'Its numbers are still to come: give it a population, an economy or an army.', { x: 70, y: 640, width: 610, size: 24, maxLines: 3, fill: INK_MUTED, align: 'middle' });
  }

  // Three figures in boxes along the foot.
  const cells = stats.foot.slice(0, 3);
  cells.forEach((cell, index) => {
    const x = 38 + index * 228;
    ctx.parts.push(rect(x, 882, 218, 70, WHITE, `rx="12" stroke="${edge}" stroke-width="2.5"`));
    text(ctx, cell.label.toUpperCase(), { x, y: 888, width: 218, size: 15, fill: INK_MUTED, align: 'middle', tracking: 0.08 });
    text(ctx, cell.value, { x: x + 8, y: 911, width: 202, size: 23, minSize: 15, weight: 700, align: 'middle' });
  });
  // The last plate: where the card is from, and its collector's number.
  plate(ctx, 38, 962, 674, 50, 14, stripe);
  foot(ctx, 58, 694, 977, true);
  goldEdge(ctx, 8, 30);
}

// ---------------------------------------------------------------------------------------------
// The spell style: a dark border, a frame with a natural pattern in the continent's colour, a
// book face, and parchment to write on.

/** True where the frame shows between the panels: only there is a pattern worth drawing. */
const inFrame = (x: number, y: number): boolean => x < 110 || x > 640 || y < 62 || y > 880 || (y > 100 && y < 210) || (y > 420 && y < 560);

/**
 * A natural pattern for the frame, from a number. There are thirteen kinds (PATTERN_KINDS):
 * leaves, veins, ripples, pebbles, bark, honeycomb, diamonds as on a snake's back, fish scales,
 * waves, a night sky, crystal, reeds woven in a herringbone, and shells.
 * Drawn in a darker and a lighter tone of the continent's colour. The same number always
 * gives the same pattern, so a card keeps its frame from one visit to the next.
 */
export const PATTERN_KINDS = ['leaves', 'veins', 'ripples', 'pebbles', 'bark', 'honeycomb', 'diamonds', 'scales', 'waves', 'stars', 'crystal', 'herringbone', 'shells'] as const;

/** Which kind of pattern a number draws; without a number, the kind the nation's name picks. */
export function patternKind(seed: number | undefined, name = ''): (typeof PATTERN_KINDS)[number] {
  const from = Number.isFinite(seed) ? Math.abs(Math.trunc(seed as number)) : seedOf(name);
  return PATTERN_KINDS[Math.floor(seeded(from)() * PATTERN_KINDS.length)] ?? 'leaves';
}

function naturalPattern(tint: string, seed: number, everywhere = false): string {
  const random: Rng = seeded(seed);
  const between = (low: number, high: number): number => low + random() * (high - low);
  const dark = mix(tint, '#000000', 0.45);
  const light = mix(tint, WHITE, 0.45);
  const show = (x: number, y: number): boolean => everywhere || inFrame(x, y);
  const out: string[] = [];
  const kind = Math.floor(random() * PATTERN_KINDS.length);
  if (kind === 0) {
    // Leaves: small pointed ovals with a midrib, lying every which way.
    for (let index = 0; index < 900; index++) {
      const x = between(20, 730);
      const y = between(20, 1000);
      if (!show(x, y)) continue;
      const long = between(14, 26);
      const wide = long * between(0.28, 0.42);
      const tone = random() < 0.5 ? dark : light;
      out.push(
        `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(between(0, 360))})"><path d="M${n(-long)} 0Q0 ${n(-wide * 2)} ${n(long)} 0Q0 ${n(wide * 2)} ${n(-long)} 0z" fill="${tone}" fill-opacity="0.5"/><path d="M${n(-long)} 0H${n(long)}" stroke="${tone === dark ? light : dark}" stroke-opacity="0.5" stroke-width="1"/></g>`,
      );
    }
  } else if (kind === 1) {
    // Veins: lines that wander and fork, as in marble or a leaf held to the light.
    for (let index = 0; index < 60; index++) {
      let x = between(20, 730);
      let y = between(20, 1000);
      let angle = between(0, Math.PI * 2);
      let path = `M${n(x)} ${n(y)}`;
      let seen = show(x, y);
      for (let step = 0; step < 14; step++) {
        angle += between(-0.55, 0.55);
        x += Math.cos(angle) * 26;
        y += Math.sin(angle) * 26;
        path += `L${n(x)} ${n(y)}`;
        seen ||= show(x, y);
      }
      if (seen) out.push(`<path d="${path}" fill="none" stroke="${random() < 0.6 ? dark : light}" stroke-opacity="0.55" stroke-width="${n(between(1, 4))}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  } else if (kind === 2) {
    // Ripples: rings spreading from a few drops.
    for (let drop = 0; drop < 22; drop++) {
      const x = random() < 0.5 ? between(0, 90) + (random() < 0.5 ? 0 : 660) : between(0, 750);
      const y = random() < 0.5 ? between(0, 1050) : random() < 0.5 ? between(0, 70) : between(920, 1010);
      for (let ring = 1; ring <= 5; ring++) {
        out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(ring * between(9, 13))}" fill="none" stroke="${ring % 2 ? dark : light}" stroke-opacity="0.5" stroke-width="2"/>`);
      }
    }
  } else if (kind === 3) {
    // Pebbles: rounded stones packed side by side, no two the same.
    for (let gy = 0; gy < 1040; gy += 34) {
      for (let gx = 0; gx < 750; gx += 38) {
        const x = gx + between(-6, 6) + ((gy / 34) % 2 ? 19 : 0);
        const y = gy + between(-5, 5);
        if (!show(x, y)) continue;
        const tone = random();
        out.push(
          `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(between(13, 19))}" ry="${n(between(10, 15))}" transform="rotate(${n(between(-30, 30))} ${n(x)} ${n(y)})" fill="${tone < 0.5 ? dark : light}" fill-opacity="${n(0.2 + tone * 0.35)}" stroke="${dark}" stroke-opacity="0.6" stroke-width="1.5"/>`,
        );
      }
    }
  } else if (kind === 4) {
    // Bark: long wavering grooves running down the card.
    for (let gx = 12; gx < 750; gx += between(7, 13)) {
      if (!everywhere && gx > 80 && gx < 668) {
        // Between the sides only the top, the foot and the gaps show: short strokes there.
        for (const [from, to] of [[20, 64], [114, 142], [516, 546], [592, 620], [926, 1004]] as const) {
          out.push(`<path d="M${n(gx)} ${from}q${n(between(-5, 5))} ${n((to - from) / 2)} 0 ${to - from}" fill="none" stroke="${random() < 0.6 ? dark : light}" stroke-opacity="0.55" stroke-width="${n(between(1, 3.5))}"/>`);
        }
        continue;
      }
      let path = `M${n(gx)} 20`;
      for (let y = 20; y < 1010; y += 90) path += `q${n(between(-7, 7))} 45 0 90`;
      out.push(`<path d="${path}" fill="none" stroke="${random() < 0.6 ? dark : light}" stroke-opacity="0.55" stroke-width="${n(between(1, 3.5))}"/>`);
    }
  } else if (kind === 5) {
    // Honeycomb: six-sided cells side by side, some of them full.
    const r = between(17, 23);
    const across = r * Math.sqrt(3);
    for (let row = 0, y = 10; y < 1050; row++, y += r * 1.5) {
      for (let x = row % 2 ? across / 2 : 0; x < 760; x += across) {
        if (!show(x, y)) continue;
        const points = Array.from({ length: 6 }, (_, corner) => `${n(x + (r - 2) * Math.sin((Math.PI / 3) * corner))},${n(y - (r - 2) * Math.cos((Math.PI / 3) * corner))}`).join(' ');
        const full = random();
        out.push(`<polygon points="${points}" fill="${full < 0.5 ? light : dark}" fill-opacity="${n(full < 0.3 ? 0.5 : 0.12)}" stroke="${dark}" stroke-opacity="0.6" stroke-width="2"/>`);
      }
    }
  } else if (kind === 6) {
    // Diamonds, as down a snake's back: upright lozenges, each with a smaller one inside.
    const w = between(34, 46);
    const h = w * between(1.4, 1.8);
    for (let row = 0, y = 0; y < 1060; row++, y += h / 2) {
      for (let x = row % 2 ? w / 2 : 0; x < 760; x += w) {
        if (!show(x, y)) continue;
        const lozenge = (scale: number): string => `M${n(x)} ${n(y - (h / 2) * scale)}L${n(x + (w / 2) * scale)} ${n(y)}L${n(x)} ${n(y + (h / 2) * scale)}L${n(x - (w / 2) * scale)} ${n(y)}z`;
        out.push(
          `<path d="${lozenge(0.94)}" fill="${row % 2 ? dark : light}" fill-opacity="${n(between(0.15, 0.45))}" stroke="${dark}" stroke-opacity="0.55" stroke-width="1.5"/>`,
          `<path d="${lozenge(0.45)}" fill="none" stroke="${row % 2 ? light : dark}" stroke-opacity="0.6" stroke-width="1.5"/>`,
        );
      }
    }
  } else if (kind === 7) {
    // Fish scales: rows of round scales, each row half a scale along from the last.
    const r = between(17, 24);
    for (let row = 0, y = 0; y < 1060; row++, y += r * 0.9) {
      for (let x = row % 2 ? r : 0; x < 770; x += r * 2) {
        if (!show(x, y)) continue;
        out.push(
          `<path d="M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 0 0 ${n(r * 2)} 0z" fill="${random() < 0.5 ? light : dark}" fill-opacity="${n(between(0.12, 0.4))}" stroke="${dark}" stroke-opacity="0.6" stroke-width="1.8"/>`,
          `<path d="M${n(x - r * 0.5)} ${n(y + r * 0.2)}a${n(r * 0.5)} ${n(r * 0.5)} 0 0 0 ${n(r)} 0" fill="none" stroke="${light}" stroke-opacity="0.5" stroke-width="1.2"/>`,
        );
      }
    }
  } else if (kind === 8) {
    // Waves: line under line of swell, no two lines in step.
    const long = between(26, 38);
    for (let y = 8; y < 1050; y += between(11, 17)) {
      const high = between(3, 7);
      const shift = between(0, long);
      const tone = random() < 0.55 ? dark : light;
      const wide = between(1.2, 3);
      for (let x = -shift; x < 750; x += long) {
        if (!show(x + long / 2, y)) continue;
        out.push(`<path d="M${n(x)} ${n(y)}q${n(long / 4)} ${n(-high)} ${n(long / 2)} 0t${n(long / 2)} 0" fill="none" stroke="${tone}" stroke-opacity="0.55" stroke-width="${n(wide)}" stroke-linecap="round"/>`);
      }
    }
  } else if (kind === 9) {
    // A night sky: stars of four points, large and small, some joined into constellations.
    let last: [number, number] | undefined;
    for (let index = 0; index < 520; index++) {
      const x = between(10, 740);
      const y = between(10, 1040);
      if (!show(x, y)) continue;
      const size = random() < 0.2 ? between(6, 10) : between(1.5, 4);
      if (size > 5) {
        out.push(`<path d="M${n(x)} ${n(y - size)}Q${n(x)} ${n(y)} ${n(x + size)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + size)}Q${n(x)} ${n(y)} ${n(x - size)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - size)}z" fill="${light}" fill-opacity="0.85"/>`);
        if (last && Math.hypot(x - last[0], y - last[1]) < 150) out.push(`<path d="M${n(last[0])} ${n(last[1])}L${n(x)} ${n(y)}" stroke="${light}" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="2 4"/>`);
        last = [x, y];
      } else {
        out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(size / 2)}" fill="${random() < 0.7 ? light : dark}" fill-opacity="0.7"/>`);
      }
    }
  } else if (kind === 10) {
    // Crystal: the frame broken into facets, each catching the light its own way.
    const step = between(40, 54);
    const columns = Math.ceil(750 / step) + 1;
    const rows = Math.ceil(1050 / step) + 1;
    const corners = Array.from({ length: (columns + 1) * (rows + 1) }, (_, index) => [(index % (columns + 1)) * step + between(-step * 0.3, step * 0.3), Math.floor(index / (columns + 1)) * step + between(-step * 0.3, step * 0.3)] as const);
    const corner = (column: number, row: number): readonly [number, number] => corners[row * (columns + 1) + column] ?? [0, 0];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const [a, b, c, d] = [corner(column, row), corner(column + 1, row), corner(column + 1, row + 1), corner(column, row + 1)];
        if (!show((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)) continue;
        const split = random() < 0.5;
        for (const facet of split ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
          const lit = random();
          out.push(`<polygon points="${facet.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${lit < 0.5 ? dark : light}" fill-opacity="${n(0.1 + Math.abs(lit - 0.5) * 0.9)}" stroke="${light}" stroke-opacity="0.45" stroke-width="1"/>`);
        }
      }
    }
  } else if (kind === 11) {
    // Reeds woven in a herringbone: short slats leaning one way, then the other.
    const size = between(20, 28);
    for (let column = 0, x = 0; x < 760; column++, x += size) {
      for (let y = -size; y < 1060; y += size * 0.62) {
        if (!show(x + size / 2, y + size / 2)) continue;
        const lean = column % 2 ? -1 : 1;
        out.push(`<path d="M${n(x + 2)} ${n(y + (lean > 0 ? 0 : size))}L${n(x + size - 2)} ${n(y + (lean > 0 ? size : 0))}" stroke="${random() < 0.5 ? dark : light}" stroke-opacity="${n(between(0.35, 0.65))}" stroke-width="${n(size * 0.26)}" stroke-linecap="round"/>`);
      }
    }
  } else {
    // Shells: spirals that open as they turn, scattered as on a beach.
    for (let index = 0; index < 420; index++) {
      const x = between(10, 740);
      const y = between(10, 1040);
      if (!show(x, y)) continue;
      const grow = between(2.2, 4);
      let path = 'M0 0';
      for (let turn = 1; turn <= 5; turn++) path += `a${n(turn * grow)} ${n(turn * grow)} 0 0 1 ${n((turn % 2 ? 2 : -2) * turn * grow)} 0`;
      out.push(`<path d="${path}" transform="translate(${n(x)} ${n(y)}) rotate(${n(between(0, 360))})" fill="none" stroke="${random() < 0.55 ? dark : light}" stroke-opacity="0.6" stroke-width="${n(between(1.4, 2.6))}" stroke-linecap="round"/>`);
    }
  }
  return out.join('');
}

/** A whole number from a name: the pattern a nation gets when nobody has chosen one. */
function seedOf(name: string): number {
  let hash = 2166136261;
  for (const letter of name) hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 16777619);
  return hash >>> 0;
}

// Small symbols, each drawn in a 24 by 24 box, for the things a card names: its strengths, its
// keywords, and the headings on its back. Drawn for Card; a symbol always sits beside its word.
export const ICONS = {
  // Two swords, crossed, hilts down.
  swords:
    '<path d="M21.5 2.5l-2.5.3L6.7 15.1l2.2 2.2L21.2 5zM5.8 13.8l4.4 4.4-1.2 1.2-4.4-4.4zM6 16.7l1.3 1.3-2.8 2.8-1.3-1.3z"/><circle cx="3.4" cy="20.6" r="1.5"/><path d="M2.5 2.5l2.5.3 12.3 12.3-2.2 2.2L2.8 5zM18.2 13.8l-4.4 4.4 1.2 1.2 4.4-4.4zM18 16.7l-1.3 1.3 2.8 2.8 1.3-1.3z"/><circle cx="20.6" cy="20.6" r="1.5"/>',
  // A shield in two halves: one solid, one only its outline.
  shield: '<path fill-rule="evenodd" d="M12 2l8 3v6c0 5.2-3.3 9-8 11-4.7-2-8-5.8-8-11V5zM12 4.4v15.3c3.6-1.8 5.8-4.9 5.8-8.7V6.6z"/>',
  spark: '<path d="M12 1.5l2.5 8L22.5 12l-8 2.5L12 22.5l-2.5-8L1.5 12l8-2.5z"/>',
  assembly: '<path d="M12 2l10 5v2H2V7zM4 10.5h3V18H4zM10.5 10.5h3V18h-3zM17 10.5h3V18h-3zM2 19.5h20V22H2z"/>',
  history: '<path d="M6 2h12v2.5c0 2.8-1.9 5-4.3 7.5 2.4 2.5 4.3 4.7 4.3 7.5V22H6v-2.5c0-2.8 1.9-5 4.3-7.5C7.9 9.5 6 7.3 6 4.5z"/>',
  facts: '<path fill-rule="evenodd" d="M5 2.5h14a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1zM7.5 7v2h9V7zm0 4v2h9v-2zm0 4v2h6v-2z"/>',
  // Two people, one a step behind the other.
  people:
    '<circle cx="9" cy="7.2" r="3.7"/><path d="M2 20.5c0-4.3 3-7 7-7s7 2.7 7 7z"/><circle cx="17.3" cy="8.3" r="2.9"/><path d="M17.6 13.6c2.9.2 4.9 2.4 4.9 6.9h-4.7c0-2.7-.9-4.9-2.600-6.3.7-.4 1.5-.6 2.400-.6z"/>',
  // Money on Eurth is counted in A$, so that is its sign. The letters take the font of the
  // group they are drawn in (see icon).
  coin: '<text x="12" y="17.6" text-anchor="middle" font-size="15.5" font-weight="700" letter-spacing="-0.4">A$</text>',
  land: '<path d="M1.5 20.5L8.5 8l3.8 6.2 2.7-3.7 7.5 10z"/>',
  heart: '<path d="M12 21C5.5 15.6 2 12.4 2 8.6A4.6 4.6 0 0 1 12 6.2a4.6 4.6 0 0 1 10 2.4c0 3.8-3.5 7-10 12.4z"/>',
  crown: '<path d="M3 18.5h18V21H3zM3.3 16.5L2 7l5.5 4.2L12 4l4.5 7.2L22 7l-1.3 9.5z"/>',
  growth: '<path d="M3 20.5V18l6-6.5 4 3.5 5-6.200-2.300-1.800 6.300-2-.6 6.600-2.100-1.600-6 7.500-4-3.500z"/>',
  // The signs for the facts on the back.
  pin: '<path fill-rule="evenodd" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z"/>',
  person: '<circle cx="12" cy="7.5" r="4"/><path d="M4 21c0-4.7 3.4-7.500 8-7.500s8 2.800 8 7.500z"/>',
  note: '<path fill-rule="evenodd" d="M2 6h20v12H2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4.5 8.5v2a2 2 0 0 0 2-2zM19.5 8.5h-2a2 2 0 0 0 2 2zM4.5 15.5a2 2 0 0 1 2 2h-2zM19.5 15.5v2h-2a2 2 0 0 1 2-2z"/>',
  speech: '<path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7l-5 4.5V17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/>',
  // A steering wheel, for the side of the road a nation drives on.
  wheel:
    '<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4.7 10.3a7.5 7.5 0 0 1 14.6 0c-2.3-.9-4.7-1.3-7.3-1.300s-5 .4-7.300 1.300zM4.600 13c.5 3.300 3 5.900 6.200 6.400l-1-4.400c-1.500-.9-3.300-1.600-5.200-2zM19.400 13c-.5 3.300-3 5.900-6.200 6.400l1-4.400c1.500-.9 3.300-1.600 5.200-2z"/>',
  city: '<path fill-rule="evenodd" d="M3 22V9l6-4v5h4V3l8 4v15zM6 12v2h2v-2zm0 4v2h2v-2zm10-6v2h2v-2zm0 4v2h2v-2zm-5 2v2h2v-2z"/>',
  calendar: '<path fill-rule="evenodd" d="M7 2v2H4a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-3V2h-2v2H9V2zM5 9h14v10H5z"/>',
  music: '<path d="M9 3l11-2v14.5a3.5 3.5 0 1 1-2-3.200V6.400l-7 1.300V18.500a3.5 3.5 0 1 1-2-3.200z"/>',
  // One sign for each continent of Eurth, after what its name means.
  // Alharu, "hot": a flame.
  AL: '<path fill-rule="evenodd" d="M12.6 1.500c.7 3.600 5.900 6.300 5.900 12a6.500 6.500 0 0 1-13 0c0-2.400 1-4.300 2.500-5.900.3 1.700 1 2.700 2 3.100-.5-3.500.4-6.700 2.600-9.200zM12 13.200c-1.500 1.600-2.300 2.900-2.300 4.200a2.300 2.300 0 0 0 4.600 0c0-1.300-.8-2.600-2.300-4.200z"/>',
  // Antargis, round the South Pole: a snowflake.
  AN: '<g transform="rotate(0 12 12)"><path d="M11.1 2h1.800v10h-1.800z"/><path d="M12 7.900L9.100 5l1.200-1.200L12 5.500l1.700-1.700L14.900 5z"/></g><g transform="rotate(60 12 12)"><path d="M11.1 2h1.800v10h-1.800z"/><path d="M12 7.900L9.100 5l1.200-1.200L12 5.500l1.700-1.700L14.900 5z"/></g><g transform="rotate(120 12 12)"><path d="M11.1 2h1.800v10h-1.800z"/><path d="M12 7.900L9.100 5l1.200-1.200L12 5.500l1.700-1.700L14.900 5z"/></g><g transform="rotate(180 12 12)"><path d="M11.1 2h1.800v10h-1.800z"/><path d="M12 7.900L9.100 5l1.200-1.200L12 5.500l1.700-1.700L14.900 5z"/></g><g transform="rotate(240 12 12)"><path d="M11.1 2h1.800v10h-1.800z"/><path d="M12 7.900L9.100 5l1.200-1.200L12 5.500l1.700-1.700L14.900 5z"/></g><g transform="rotate(300 12 12)"><path d="M11.1 2h1.800v10h-1.800z"/><path d="M12 7.900L9.100 5l1.200-1.200L12 5.500l1.700-1.700L14.900 5z"/></g>',
  // Argis, "white", the northernmost: a mountain under snow.
  AR: '<path d="M12 2.500l3.100 5.600-1.800 1.500L12 8.300l-1.300 1.300-1.800-1.500z"/><path d="M7.900 9.900l2.800 2.200L12 10.800l1.300 1.300 2.800-2.200L22.500 21.500h-21z"/>',
  // Aurelia, "golden": the sun.
  AU: '<circle cx="12" cy="12" r="4.700"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(0 12 12)"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(45 12 12)"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(90 12 12)"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(135 12 12)"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(180 12 12)"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(225 12 12)"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(270 12 12)"/><rect x="10.9" y="1.2" width="2.2" height="4.4" rx="1.1" transform="rotate(315 12 12)"/>',
  // Europa, "land of the father", the old wurld: a column.
  EU: '<path d="M4.500 2.500h15v2.200c0 1.200-.9 2.100-2.100 2.100H6.600c-1.200 0-2.100-.9-2.100-2.100z"/><path fill-rule="evenodd" d="M7.500 8.300h9v9.400h-9zM10 9.800v6.400h1.200V9.800zm2.800 0v6.400H14V9.800z"/><path d="M6 19.200h12v1.300h1.500v2h-15v-2H6z"/>',
  // Marenesia, "sea islands": an island and its palm.
  MA: '<path d="M1.500 21.500c2.200-3.400 5.800-5 10.500-5s8.300 1.600 10.500 5z"/><path d="M11 17c.4-2.900.2-5.500-.7-8l1.700-.6c1 2.800 1.300 5.600.9 8.600z"/><path d="M11.300 9.300C9.300 6.800 6.300 6.300 3.300 8.300c2.700-.4 5 .3 7.400 2.200zM11.600 9.300c1.800-2.600 4.800-3.300 7.900-1.600-2.700-.2-5 .7-7.200 2.700zM11.200 8.900C9.900 6 10.700 3.500 13.600 1.800c-1.300 2.100-1.600 4.300-.8 6.800zM11.800 9.600c2.700-.9 5 .1 6.400 2.800-2-1.300-4-1.700-6.200-1.200zM11 9.800c-2.600-.6-4.700.6-5.900 3.300 1.900-1.400 3.800-1.900 5.900-1.600z"/>',
  // Thalassa, "sea", whose islanders sailed it: a boat under sail.
  TH: '<path d="M12.800 2v12.500H5.300zM14.300 5.500l5.200 9h-5.200zM2.500 16h19l-2.600 3.700H5.100z"/><path d="M2 21.300c1.700 0 1.700-1 3.300-1s1.700 1 3.400 1 1.700-1 3.300-1 1.700 1 3.300 1 1.700-1 3.400-1 1.600 1 3.300 1v1.200c-1.700 0-1.700-1-3.300-1s-1.700 1-3.400 1-1.600-1-3.300-1-1.700 1-3.300 1-1.700-1-3.400-1-1.600 1-3.300 1z"/>',
} as const;
type IconName = keyof typeof ICONS;

/** One symbol, its box's top left at x and y. Letters in a symbol are set in the card's own font. */
function icon(ctx: Ctx, name: IconName, x: number, y: number, size: number, fill = INK): void {
  // Money's sign is A$, Eurth's own, unless the nation has no continent and a unit was typed
  // for it: then the sign is that unit, set smaller the longer it is.
  const unit = name === 'coin' && !ctx.data.onEurth ? moneyUnit(ctx.data.moneyUnit) : undefined;
  if (unit) {
    const letters = [...unit].length;
    const drawn = letters > 4 ? '¤' : unit;
    const font = letters > 4 || letters === 1 ? 19 : letters === 2 ? 15.5 : letters === 3 ? 11.5 : 9;
    ctx.parts.push(
      `<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})" fill="${fill}" font-family="${escape(ctx.sans)}"><text x="12" y="${n(12 + font * 0.36)}" text-anchor="middle" font-size="${font}" font-weight="700" letter-spacing="-0.4">${escape(drawn)}</text></g>`,
    );
    return;
  }
  ctx.parts.push(`<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})" fill="${fill}" font-family="${escape(ctx.sans)}">${ICONS[name]}</g>`);
}

/** The symbol for each keyword a nation can earn. */
const TRAIT_ICON: Readonly<Record<string, IconName>> = {
  wealthy: 'coin',
  militarist: 'swords',
  dynasty: 'crown',
  populous: 'people',
  vast: 'land',
  crowded: 'people',
  booming: 'growth',
  'long-lived': 'heart',
  'wide-open': 'land',
  small: 'spark',
};

// ---------------------------------------------------------------------------------------------
// Shapes for the spell style's frames. Each takes a box and gives a path.

type Shape = (x: number, y: number, w: number, h: number) => string;

const rounded = (r: number): Shape => (x, y, w, h) => {
  const c = Math.min(r, w / 2, h / 2);
  return `M${n(x + c)} ${n(y)}H${n(x + w - c)}a${n(c)} ${n(c)} 0 0 1 ${n(c)} ${n(c)}V${n(y + h - c)}a${n(c)} ${n(c)} 0 0 1 ${n(-c)} ${n(c)}H${n(x + c)}a${n(c)} ${n(c)} 0 0 1 ${n(-c)} ${n(-c)}V${n(y + c)}a${n(c)} ${n(c)} 0 0 1 ${n(c)} ${n(-c)}z`;
};
/** Corners cut straight across, like a plate of metal. */
const chamfered = (cut: number): Shape => (x, y, w, h) => {
  const c = Math.min(cut, w / 2, h / 2);
  return `M${n(x + c)} ${n(y)}H${n(x + w - c)}l${n(c)} ${n(c)}V${n(y + h - c)}l${n(-c)} ${n(c)}H${n(x + c)}l${n(-c)} ${n(-c)}V${n(y + c)}z`;
};
/** Corners bitten out in a quarter circle, as on a ticket or a carved panel. */
const notched = (r: number): Shape => (x, y, w, h) => {
  const c = Math.min(r, w / 2, h / 2);
  return `M${n(x + c)} ${n(y)}H${n(x + w - c)}a${n(c)} ${n(c)} 0 0 0 ${n(c)} ${n(c)}V${n(y + h - c)}a${n(c)} ${n(c)} 0 0 0 ${n(-c)} ${n(c)}H${n(x + c)}a${n(c)} ${n(c)} 0 0 0 ${n(-c)} ${n(-c)}V${n(y + c)}a${n(c)} ${n(c)} 0 0 0 ${n(c)} ${n(-c)}z`;
};
/** Corners in two steps, like the foot of a ziggurat. */
const stepped = (step: number): Shape => (x, y, w, h) => {
  const s = Math.min(step, w / 4, h / 4);
  const r = x + w;
  const b = y + h;
  return `M${n(x + 2 * s)} ${n(y)}H${n(r - 2 * s)}v${n(s)}h${n(s)}v${n(s)}h${n(s)}V${n(b - 2 * s)}h${n(-s)}v${n(s)}h${n(-s)}v${n(s)}H${n(x + 2 * s)}v${n(-s)}h${n(-s)}v${n(-s)}h${n(-s)}V${n(y + 2 * s)}h${n(s)}v${n(-s)}h${n(s)}z`;
};
/** Both ends drawn to a point, like a cut crystal. */
const pointed: Shape = (x, y, w, h) => `M${n(x + h / 2)} ${n(y)}H${n(x + w - h / 2)}L${n(x + w)} ${n(y + h / 2)}L${n(x + w - h / 2)} ${n(y + h)}H${n(x + h / 2)}L${n(x)} ${n(y + h / 2)}z`;
/** A ribbon with a swallowtail cut into each end. */
const ribbon = (cut: number): Shape => (x, y, w, h) => `M${n(x)} ${n(y)}H${n(x + w)}L${n(x + w - cut)} ${n(y + h / 2)}L${n(x + w)} ${n(y + h)}H${n(x)}L${n(x + cut)} ${n(y + h / 2)}z`;
/** A tab that leans: wider at the top than at the foot. */
const leaning = (lean: number): Shape => (x, y, w, h) => `M${n(x)} ${n(y)}H${n(x + w)}L${n(x + w - lean)} ${n(y + h)}H${n(x + lean)}z`;
/** A window with a round arch for a top. */
const arched = (rise: number): Shape => (x, y, w, h) => `M${n(x)} ${n(y + h)}V${n(y + rise)}Q${n(x + w / 2)} ${n(y - rise)} ${n(x + w)} ${n(y + rise)}V${n(y + h)}z`;
/** A window with a pointed arch for a top. */
const gothic = (rise: number): Shape => (x, y, w, h) =>
  `M${n(x)} ${n(y + h)}V${n(y + rise)}C${n(x + w * 0.16)} ${n(y + rise * 0.35)} ${n(x + w * 0.36)} ${n(y + rise * 0.1)} ${n(x + w / 2)} ${n(y)}C${n(x + w * 0.64)} ${n(y + rise * 0.1)} ${n(x + w * 0.84)} ${n(y + rise * 0.35)} ${n(x + w)} ${n(y + rise)}V${n(y + h)}z`;
/** A window with a gable: two straight slopes to a ridge. */
const gabled = (rise: number): Shape => (x, y, w, h) => `M${n(x)} ${n(y + h)}V${n(y + rise)}L${n(x + w / 2)} ${n(y)}L${n(x + w)} ${n(y + rise)}V${n(y + h)}z`;
/** Rounded at the foot only. */
const footed = (r: number): Shape => (x, y, w, h) => `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h - r)}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(r)}H${n(x + r)}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(-r)}z`;

/**
 * The frame a continent's spell cards come in: the shape of the bars, of the picture's window
 * and of the text box, and the colour of the card's outer border. The parts sit in the same
 * places on every frame, so two cards can still be read side by side.
 */
interface Frame {
  /** The name's bar and the type line's bar. */
  bar: Shape;
  window: Shape;
  /** How far the window's top comes down at its sides: the pictures stay below it. */
  rise: number;
  box: Shape;
  /** The card's outer border, and the ink that is read on it. */
  border: string;
  borderInk: string;
  /** Rivets in the corners of the plates. */
  rivets?: boolean;
}

const DARK_BORDER = { border: FRAME_DARK, borderInk: WHITE } as const;
const PLAIN_FRAME: Frame = { bar: rounded(14), window: rounded(6), rise: 0, box: rounded(6), ...DARK_BORDER };
const FRAMES: Readonly<Record<ContinentId, Frame>> = {
  // Alharu: stepped stone.
  AL: { bar: stepped(9), window: stepped(12), rise: 0, box: stepped(12), ...DARK_BORDER },
  // Antargis: cut ice.
  AN: { bar: pointed, window: gabled(46), rise: 46, box: chamfered(26), ...DARK_BORDER },
  // Argis: riveted plate, with a silver border.
  AR: { bar: chamfered(16), window: chamfered(24), rise: 0, box: chamfered(24), border: '#c9ccd2', borderInk: INK, rivets: true },
  // Aurelia: a sunlit arch, with a white border.
  AU: { bar: rounded(37), window: arched(34), rise: 40, box: rounded(28), border: '#f6f3ea', borderInk: INK },
  // Europa: carved panels and a pointed arch.
  EU: { bar: notched(16), window: gothic(64), rise: 64, box: notched(20), ...DARK_BORDER },
  // Marenesia: ribbons in the wind.
  MA: { bar: ribbon(22), window: rounded(44), rise: 0, box: footed(40), ...DARK_BORDER },
  // Thalassa: leaning tabs.
  TH: { bar: leaning(22), window: chamfered(40), rise: 0, box: footed(26), ...DARK_BORDER },
};

const frameOf = (ctx: Ctx): Frame => (ctx.badge ? FRAMES[ctx.badge as ContinentId] : undefined) ?? PLAIN_FRAME;

/** A parchment panel in a frame's shape: lighter at the top, a dark outline, a pale line inside. */
function parchment(ctx: Ctx, shape: Shape, x: number, y: number, w: number, h: number): void {
  ctx.parts.push(
    `<path d="${shape(x, y, w, h)}" fill="url(#parchment)" stroke="${FRAME_DARK}" stroke-width="3" stroke-linejoin="round"/>`,
    `<path d="${shape(x + 5, y + 5, w - 10, h - 10)}" fill="none" stroke="${WHITE}" stroke-opacity="0.7" stroke-width="1.5"/>`,
  );
}

/** The border, the patterned frame and what the panels are filled with. */
function arcaneChrome(ctx: Ctx): Frame {
  const { tint, panel } = ctx;
  const frame = frameOf(ctx);
  gradient(ctx, 'parchment', [
    [0, mix(panel, WHITE, 0.55)],
    [1, panel],
  ], true);
  ctx.defs.push(
    '<clipPath id="inside"><rect x="24" y="24" width="702" height="976" rx="16"/></clipPath>',
    `<radialGradient id="shade" cx="0.5" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.4"/></radialGradient>`,
  );
  ctx.parts.push(
    // A pale border keeps a hairline of its own, so the card has an edge on a white table.
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, frame.border, frame.border === FRAME_DARK ? 'rx="34"' : `rx="34" stroke="${INK_MUTED}" stroke-width="3"`),
    // A pale hairline keeps the frame apart from the border, whatever the continent (Alharu's is black).
    rect(24, 24, 702, 976, tint, `rx="16" stroke="${frame.border === FRAME_DARK ? PAPER : FRAME_DARK}" stroke-width="2"`),
    `<g clip-path="url(#inside)">${naturalPattern(tint, ctx.seed)}<rect x="24" y="24" width="702" height="976" fill="url(#shade)"/></g>`,
  );
  return frame;
}

/** The line along the foot of the card, on its border. */
function arcaneFoot(ctx: Ctx, frame: Frame, right: string): void {
  text(ctx, 'card.eurth.org', { x: 40, y: 1012, width: 300, size: 17, fill: frame.borderInk, serif: true });
  if (right) text(ctx, right, { x: 350, y: 1012, width: 360, size: 17, fill: frame.borderInk, align: 'end', serif: true });
}

/** Four rivets in the corners of a plate. */
function rivets(ctx: Ctx, x: number, y: number, w: number, h: number, inset: number): void {
  for (const [cx, cy] of [[x + inset, y + inset], [x + w - inset, y + inset], [x + inset, y + h - inset], [x + w - inset, y + h - inset]] as const) {
    ctx.parts.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="4.5" fill="${INK_MUTED}" stroke="${WHITE}" stroke-opacity="0.8" stroke-width="1.5"/>`);
  }
}

function arcaneFront(ctx: Ctx): void {
  const stats = arcaneStats(ctx.data);
  const rated = stats.power !== undefined || stats.toughness !== undefined;
  const { tint } = ctx;
  const frame = arcaneChrome(ctx);

  // The arrangement is Card's own: the continent badge sits in the name's bar, the cost is a
  // row of pips at the head of the line under the picture, and power and toughness are two
  // named cells across the foot of the text. The shapes change with the continent (FRAMES).
  parchment(ctx, frame.bar, 46, 46, 658, 74);
  badge(ctx, 648, 83, 23, true, true, SPELL_SIGNS);
  text(ctx, displayName(ctx.data), { x: 82, y: 58, width: ctx.badge ? 532 : 586, size: 40, minSize: 24, weight: 700, serif: true });

  pictureWindow(ctx, 58, 134, 634, 316, FRAME_DARK, 4, true, frame.window, frame.rise);
  ctx.parts.push(`<path d="${frame.window(65, 141, 620, 302)}" fill="none" stroke="${ctx.edge}" stroke-width="1.5"/>`);

  // The line under the picture: the cost in pips, then what kind of nation it is.
  parchment(ctx, frame.bar, 46, 462, 658, 58);
  const pips = stats.cost ?? 0;
  const pipR = 12;
  const pipsW = pips ? pips * (pipR * 2 + 6) + 8 : 0;
  for (let index = 0; index < pips; index++) {
    const cx = 82 + pipR + index * (pipR * 2 + 6);
    ctx.parts.push(
      `<circle cx="${cx}" cy="491" r="${pipR}" fill="${tint}" stroke="${FRAME_DARK}" stroke-width="3"/>`,
      `<ellipse cx="${cx - 3}" cy="486" rx="5.5" ry="3.2" fill="${WHITE}" opacity="0.5"/>`,
    );
  }
  text(ctx, stats.typeLine, { x: 82 + pipsW, y: 473, width: 586 - pipsW, size: 26, minSize: 17, weight: 700, serif: true });

  // The text box: the keywords on one line, the nation's own skill, then the motto as flavour.
  parchment(ctx, frame.box, 58, 534, 634, 380);
  if (frame.rivets) {
    rivets(ctx, 46, 46, 658, 74, 14);
    rivets(ctx, 46, 462, 658, 58, 13);
    rivets(ctx, 58, 534, 634, 380, 15);
  }
  const left = 92;
  const width = 566;
  const floor = rated ? 826 : 892;
  let y = 554;
  const written = ctx.parts.length;
  if (stats.keywords.length) {
    let x = left;
    for (const keyword of stats.keywords) {
      const wide = ctx.measure(keyword.name, { size: 26, weight: 700 }) * SERIF_WIDER;
      if (x + 30 + wide > left + width) break;
      icon(ctx, TRAIT_ICON[keyword.id] ?? 'spark', x, y + 5, 24, INK_MUTED);
      text(ctx, keyword.name, { x: x + 31, y, width: wide + 8, size: 26, weight: 700, serif: true });
      x += 31 + wide + 26;
    }
    y += 48;
  }
  if (stats.skill) {
    const sign: IconName = stats.skill.kind === 'attack' ? 'swords' : stats.skill.kind === 'defence' ? 'shield' : 'spark';
    ctx.parts.push(`<circle cx="${left + 16}" cy="${n(y + 18)}" r="17" fill="${FRAME_DARK}"/>`);
    icon(ctx, sign, left + 5, y + 7, 22, WHITE);
    text(ctx, stats.skill.name, { x: left + 44, y: y - 1, width: width - 44, size: 31, minSize: 20, weight: 700, serif: true });
    y += 48;
    y += text(ctx, stats.skill.text, { x: left, y, width, size: 25, maxLines: 4, serif: true }) + 12;
  } else if (!stats.keywords.length) {
    y += text(ctx, 'Its numbers are still to come: give it a population, an economy or an army, and it earns a skill.', { x: left, y, width, size: 23, italic: true, fill: INK_MUTED, maxLines: 3, serif: true }) + 8;
  }
  if (ctx.data.motto && floor - y > 62) {
    // A small flourish between the rules and the flavour text: a rule with a diamond on it.
    ctx.parts.push(
      `<line x1="170" y1="${n(y + 10)}" x2="580" y2="${n(y + 10)}" stroke="${INK_MUTED}" stroke-width="1"/>`,
      `<path d="M375 ${n(y + 4)}l7 6-7 6-7-6z" fill="${INK_MUTED}"/>`,
    );
    y += 26 + text(ctx, `“${ctx.data.motto}”`, { x: left, y: y + 26, width, size: 25, minSize: 17, maxLines: Math.max(1, Math.floor((floor - y - 26) / 33)), italic: true, fill: INK_MUTED, align: 'middle', serif: true });
  }
  // A short text stands in the middle of the box, as on a card with few rules, not at its top
  // with a hole under it.
  if (floor - y > 24) {
    ctx.parts.splice(written, 0, `<g transform="translate(0 ${n((floor - y) / 2 - 4)})">`);
    ctx.parts.push('</g>');
  }

  // Power and toughness, each with its sign and its name, out of ten.
  if (rated) {
    // Each cell: its sign, its name, and the number at the right. The number is set first and
    // the name has the rest; both names are set at one size, the size at which the longer one
    // fits beside the widest number ("10 of 10"), so neither is ever cut short.
    const cell = (x: number, sign: IconName, label: string, value: number | undefined): void => {
      ctx.parts.push(rect(x, 838, 272, 58, WHITE, `stroke="${FRAME_DARK}" stroke-width="3" rx="10"`));
      icon(ctx, sign, x + 12, 854, 26, INK);
      const figure = value === undefined ? '—' : `${value} of 10`;
      text(ctx, label, { x: x + 46, y: 855, width: 104, size: 18, minSize: 14, fill: INK_MUTED, serif: true });
      text(ctx, figure, { x: x + 150, y: 849, width: 110, size: 26, minSize: 20, weight: 700, align: 'end', serif: true });
    };
    cell(96, 'swords', 'Power', stats.power);
    cell(382, 'shield', 'Toughness', stats.toughness);
  }
  arcaneFoot(ctx, frame, [ctx.continentName, collected(ctx.data)].filter(Boolean).join(' · '));
  goldEdge(ctx, 6, 30);
}

// ---------------------------------------------------------------------------------------------
// The back of the foil and the spell styles: the same plan, each in its own frame. Seats,
// history, then the facts the front has no room for. (The numbers style has a back of its own.)

/** The facts the fronts already carry as power stats. */
const ON_FRONT: readonly FactId[] = ['population', 'gdp', 'area', 'forces', 'lifeExpectancy', 'gdpPerPerson', 'density', 'gdpGrowth'];

// ---------------------------------------------------------------------------------------------
// The numbers style, as Stijn put it together from three trials (23 December 2026): the
// slanted name band of the "retro" trial, the tinted ground of the "radar" trial, the gauges of
// the "gauges" trial drawn as rows of discs, each row's rating in a black disc at its end, and
// the "retro" back ("Top facts") on the same ground.

const ROW_ICONS: readonly IconName[] = ['people', 'land', 'coin', 'growth', 'swords', 'heart'];

/** The best number in a hand: a bright gold that ink reads on, and a pale one for its row. */
const BEST_GOLD = '#ffd23f';
const BEST_PALE = '#fff6d2';

const starPoints = (cx: number, cy: number, outer: number, inner: number, points = 5): string =>
  Array.from({ length: points * 2 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = (Math.PI / points) * index - Math.PI / 2;
    return `${n(cx + radius * Math.cos(angle))},${n(cy + radius * Math.sin(angle))}`;
  }).join(' ');

/** A disc in the continent's colour with a symbol on it. */
function medallion(ctx: Ctx, sign: IconName, cx: number, cy: number, r: number): void {
  ctx.parts.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${ctx.tint}" stroke="${INK}" stroke-width="2.5"/>`);
  icon(ctx, sign, cx - r * 0.6, cy - r * 0.6, r * 1.2, on(ctx.tint));
}

/** The parties as one bar, each with its share, the middle marked, and their names under it. */
function seatBar(ctx: Ctx, x: number, y: number, w: number, legendColumns: number): number {
  const seats = ctx.data.seats;
  if (!seats) return 0;
  const chart = seatChart(seats);
  const total = chart.groups.reduce((sum, group) => sum + group.seats, 0) || 1;
  const fills = chart.groups.map((group, index) => (group.unassigned ? WHITE : (group.colour ?? mix(INK, WHITE, 0.15 + (0.6 * index) / Math.max(1, chart.groups.length - 1)))));
  let at = x;
  for (const [index, group] of chart.groups.entries()) {
    const wide = (group.seats / total) * w;
    ctx.parts.push(`<rect x="${n(at)}" y="${n(y)}" width="${n(wide)}" height="34" fill="${escape(fills[index] ?? INK_MUTED)}" stroke="${INK}" stroke-width="1.5"/>`);
    at += wide;
  }
  // The middle, where a majority starts.
  ctx.parts.push(`<path d="M${n(x + w / 2)} ${n(y - 7)}v48" stroke="${INK}" stroke-width="2.5" stroke-dasharray="5 4"/>`);
  const shown = chart.groups.slice(0, legendColumns * 3);
  const column = w / legendColumns;
  shown.forEach((group, index) => {
    const lx = x + (index % legendColumns) * column;
    const ly = y + 50 + Math.floor(index / legendColumns) * 30;
    ctx.parts.push(`<rect x="${n(lx)}" y="${n(ly + 5)}" width="18" height="18" rx="3" fill="${escape(fills[index] ?? INK_MUTED)}" stroke="${INK}" stroke-width="1"/>`);
    text(ctx, `${group.name} ${group.seats}`, { x: lx + 26, y: ly, width: column - 34, size: 19, minSize: 14 });
  });
  return 50 + Math.ceil(shown.length / legendColumns) * 30;
}

/**
 * The tinted ground and, across its head, a slanted band with a name and the continent's badge:
 * its sign on the front, its two letters on the back.
 */
function trumpsChrome(ctx: Ctx, title: string, sign = false): void {
  gradient(ctx, 'sky', [
    [0, mix(ctx.tint, WHITE, 0.25)],
    [1, mix(ctx.tint, INK, 0.35)],
  ], true);
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, 'url(#sky)', `rx="30" stroke="${INK}" stroke-width="3"`),
    rect(22, 22, 706, 1006, ctx.panel, `rx="16" stroke="${INK}" stroke-width="2.5"`),
    // The band slants, as on a pack from the toy shop, with a stripe of the continent under it.
    `<path d="M22 38a16 16 0 0 1 16-16H712a16 16 0 0 1 16 16V110L22 138z" fill="${FRAME_DARK}"/>`,
    `<path d="M23.5 138L726.5 110v14L23.5 152z" fill="${ctx.tint}" stroke="${INK}" stroke-width="2"/>`,
    `<rect x="28" y="28" width="694" height="994" rx="11" fill="none" stroke="${WHITE}" stroke-opacity="0.8" stroke-width="2"/>`,
  );
  if (ctx.badge) {
    ctx.parts.push(`<circle cx="672" cy="68" r="30" fill="${WHITE}" stroke="${ctx.edge}" stroke-width="5"/>`);
    if (sign && ctx.badge in ICONS) icon(ctx, ctx.badge as IconName, 652, 48, 40);
    else text(ctx, ctx.badge, { x: 642, y: 52, width: 60, size: 26, weight: 700, align: 'middle' });
  }
  text(ctx, title, { x: 48, y: 42, width: ctx.badge ? 578 : 654, size: 44, minSize: 24, weight: 700, fill: WHITE });
  foot(ctx, 48, 702, 992);
}

function trumpsFront(ctx: Ctx): void {
  trumpsChrome(ctx, displayName(ctx.data), true);
  pictureWindow(ctx, 44, 166, 662, 266, INK, 3);
  // Between the pictures and the numbers: the motto, in the middle. A nation without one keeps
  // its continent and its kind there. (The collector's number is at the foot.)
  const line = ctx.data.motto ? `“${ctx.data.motto}”` : [ctx.continentName, ctx.data.government].filter(Boolean).join(' · ');
  text(ctx, line || 'A nation of Eurth', { x: 48, y: 438, width: 654, size: 23, minSize: 14, italic: Boolean(ctx.data.motto), fill: INK_MUTED, align: 'middle' });

  // The six numbers, always in the same order. Each row: its sign, its name and the real
  // number, a gauge of ten discs, and the rating itself in a disc at the end. The best row is
  // told apart twice over: a heavier ink edge, and bright gold with ink figures on it.
  const rows = trumpRows(ctx.data);
  const best = Math.max(0, ...rows.map((row) => row.rating ?? 0));
  rows.forEach((row, index) => {
    const y = 476 + index * 78;
    const top = best > 0 && row.rating === best;
    ctx.parts.push(rect(44, y, 662, 70, top ? BEST_PALE : WHITE, `rx="14" stroke="${top ? INK : ctx.edge}" stroke-width="${top ? 4 : 2.5}"`));
    medallion(ctx, ROW_ICONS[index] ?? 'spark', 86, y + 35, 25);
    text(ctx, row.label.toUpperCase(), { x: 126, y: y + 9, width: 250, size: 18, weight: 700, fill: INK_MUTED, tracking: 0.05 });
    text(ctx, row.value, { x: 376, y: y + 14, width: 250, size: 32, minSize: 20, weight: 700, align: 'end' });
    for (let step = 0; step < 10; step++) {
      ctx.parts.push(`<circle cx="${n(135 + step * 23)}" cy="${y + 50}" r="8" fill="${step < (row.rating ?? 0) ? ctx.edge : WHITE}" stroke="${INK}" stroke-width="1.5"/>`);
    }
    ctx.parts.push(`<circle cx="670" cy="${y + 35}" r="24" fill="${top ? BEST_GOLD : FRAME_DARK}" stroke="${INK}" stroke-width="${top ? 3 : 2}"/>`);
    text(ctx, row.rating === undefined ? '—' : String(row.rating), { x: 646, y: y + 17, width: 48, size: 26, weight: 700, fill: top ? INK : WHITE, align: 'middle' });
  });
  goldEdge(ctx, 8, 26);
}

/** Names too long for the narrow column of "Did you know?", cut short. */
const SHORT_LABEL: Readonly<Partial<Record<FactId, string>>> = { headOfGovernment: 'Head of gov.' };

const restFacts = (data: CardData) => facts(data).filter((fact) => !ON_FRONT.includes(fact.id));

/** "Top facts": the best card to play, "Did you know?", the years on flags, the seats as a bar. */
function trumpsBack(ctx: Ctx): void {
  const { data, edge } = ctx;
  trumpsChrome(ctx, 'Top facts');
  text(ctx, displayName(data), { x: 48, y: 164, width: 654, size: 30, minSize: 20, weight: 700 });
  let y = 212;
  // The best card in its hand, in a starburst.
  const rows = trumpRows(data);
  const top = Math.max(0, ...rows.map((row) => row.rating ?? 0));
  const best = top > 0 ? rows.find((row) => row.rating === top) : undefined;
  if (best) {
    ctx.parts.push(rect(44, y, 662, 128, WHITE, `rx="14" stroke="${edge}" stroke-width="2.5"`), `<polygon points="${starPoints(118, y + 64, 60, 44, 12)}" fill="${BEST_GOLD}" stroke="${INK}" stroke-width="2.5"/>`);
    text(ctx, String(best.rating), { x: 78, y: y + 34, width: 80, size: 46, weight: 700, align: 'middle' });
    text(ctx, 'BEST CARD TO PLAY', { x: 198, y: y + 16, width: 480, size: 18, weight: 700, fill: INK_MUTED, tracking: 0.08 });
    text(ctx, best.label, { x: 198, y: y + 40, width: 480, size: 34, weight: 700 });
    text(ctx, best.value, { x: 198, y: y + 82, width: 480, size: 26, fill: INK_MUTED });
    y += 144;
  }
  // "Did you know?": the facts the front has no room for, as short lines.
  // Four of them beside a history; without one, as many as the card has room for.
  const events = data.timeline?.events ?? [];
  const room = data.seats ? 800 : 960;
  const rest = restFacts(data).slice(0, events.length ? 4 : Math.max(4, Math.floor((room - y - 74) / 36)));
  if (rest.length) {
    const h = 58 + rest.length * 36;
    ctx.parts.push(rect(44, y, 662, h, WHITE, `rx="14" stroke="${edge}" stroke-width="2.5"`), `<path d="M44 ${y + 14}a14 14 0 0 1 14-14H330l-22 44H44z" fill="${FRAME_DARK}"/>`);
    text(ctx, 'DID YOU KNOW?', { x: 62, y: y + 9, width: 240, size: 22, weight: 700, fill: WHITE, tracking: 0.05 });
    rest.forEach((fact, index) => {
      const fy = y + 56 + index * 36;
      ctx.parts.push(`<polygon points="${starPoints(70, fy + 14, 9, 4)}" fill="${edge}"/>`);
      text(ctx, `${SHORT_LABEL[fact.id] ?? fact.label}:`, { x: 90, y: fy, width: 212, size: 21, minSize: 16, fill: INK_MUTED });
      text(ctx, fact.value, { x: 310, y: fy, width: 380, size: 21, minSize: 15, weight: 700 });
    });
    y += h + 16;
  }
  // The years, down a line, each on a flag.
  if (events.length && y < room - 80) {
    const last = Math.min(events.length, Math.floor((room - y) / 44));
    ctx.parts.push(`<path d="M94 ${y + 6}V${y + last * 44 - 12}" stroke="${INK}" stroke-width="3"/>`);
    for (const event of events.slice(0, last)) {
      // The year is white on near-black, whatever the continent: its colour is only the flag's hoist.
      ctx.parts.push(`<path d="M48 ${y}h92l14 16-14 16H48z" fill="${FRAME_DARK}"/>`, `<path d="M48 ${y}h12v32H48z" fill="${ctx.tint}" stroke="${INK}" stroke-width="1.5"/>`);
      text(ctx, String(event.year), { x: 62, y: y + 4, width: 78, size: 20, weight: 700, fill: WHITE, align: 'middle', mono: true });
      text(ctx, event.title, { x: 170, y: y + 3, width: 532, size: 21, minSize: 16 });
      y += 44;
    }
    y += 10;
  }
  if (data.seats) {
    const from = Math.max(y, 812);
    icon(ctx, 'assembly', 48, from, 20, INK_MUTED);
    text(ctx, (data.seats.chamber ?? 'Seats').toUpperCase(), { x: 76, y: from, width: 626, size: 18, weight: 700, fill: INK_MUTED, tracking: 0.08 });
    seatBar(ctx, 48, from + 32, 654, 3);
  }
  if (!best && !rest.length && !events.length && !data.seats) {
    text(ctx, 'The back fills from the profile: seats, history and the other facts.', { x: 48, y: 230, width: 640, size: 24, maxLines: 3, fill: INK_MUTED });
  }
  goldEdge(ctx, 8, 26);
}

/** The sign each fact gets on the back. */
const FACT_ICON: Readonly<Partial<Record<FactId, IconName>>> = {
  capital: 'pin',
  government: 'assembly',
  headOfState: 'crown',
  headOfGovernment: 'person',
  currency: 'note',
  legislature: 'assembly',
  demonym: 'people',
  languages: 'speech',
  largestCity: 'city',
  house: 'crown',
  heir: 'crown',
  calendar: 'calendar',
  anthem: 'music',
  urban: 'city',
  succession: 'crown',
  highestRank: 'swords',
  namingLanguage: 'speech',
  passport: 'facts',
  drivesOn: 'wheel',
};

/**
 * The facts as tiles, two to a row: a sign in the continent's colour, the fact's name, and its
 * value in bold. An odd one out takes the whole width. Returns the height used.
 */
function factTiles(ctx: Ctx, list: readonly Fact[], x: number, y: number, w: number, tileH: number, serif: boolean): number {
  const gap = 10;
  const column = (w - gap) / 2;
  // Two lines of the value always fit under the fact's name.
  const size = Math.min(23, (tileH - 34) / 2.5);
  list.forEach((fact, index) => {
    const alone = index === list.length - 1 && list.length % 2 === 1;
    const tx = x + (index % 2) * (column + gap);
    const ty = y + Math.floor(index / 2) * (tileH + gap);
    const tw = alone ? w : column;
    ctx.parts.push(rect(tx, ty, tw, tileH, WHITE, `rx="10" fill-opacity="0.62" stroke="${ctx.edge}" stroke-width="1.5"`));
    medallion(ctx, FACT_ICON[fact.id] ?? 'spark', tx + 31, ty + tileH / 2, 19);
    // The words are set first, then moved to the middle of the tile, whatever height they took.
    const from = ctx.parts.length;
    let h = text(ctx, fact.label.toUpperCase(), { x: tx + 62, y: 0, width: tw - 72, size: 14, weight: 700, fill: INK_MUTED, tracking: 0.06 });
    h += text(ctx, fact.value, { x: tx + 62, y: h + 1, width: tw - 72, size, minSize: Math.min(size, 15), maxLines: 2, weight: 700, serif });
    ctx.parts.splice(from, 0, `<g transform="translate(0 ${n(ty + (tileH - h - 1) / 2)})">`);
    ctx.parts.push('</g>');
  });
  return Math.ceil(list.length / 2) * (tileH + gap) - gap;
}

function back(ctx: Ctx, style: StyleId): void {
  const { edge, data } = ctx;
  const serif = style === 'arcane';
  let y: number;
  let bottom: number;
  if (style === 'arcane') {
    const frame = arcaneChrome(ctx);
    parchment(ctx, frame.box, 46, 46, 658, 940);
    if (frame.rivets) rivets(ctx, 46, 46, 658, 940, 16);
    arcaneFoot(ctx, frame, [ctx.continentName, collected(data)].filter(Boolean).join(' · '));
    // The badge stands where it does on the front, with the two letters in place of the sign.
    badge(ctx, 648, 83, 23, true);
    text(ctx, displayName(data), { x: 82, y: 58, width: ctx.badge ? 532 : 586, size: 40, minSize: 24, weight: 700, serif: true });
    y = 140;
    bottom = 950;
  } else if (style === 'holo') {
    holoChrome(ctx);
    plate(ctx, 38, 36, 674, 976, 18);
    foot(ctx, 58, 694, 977, true);
    badge(ctx, 672, 71, 25);
    text(ctx, displayName(data), { x: 58, y: 45, width: ctx.badge ? 568 : 634, size: 40, minSize: 22, weight: 700 });
    y = 126;
    bottom = 958;
  } else {
    trumpsBack(ctx);
    return;
  }

  // Each part starts with its heading. Where it starts is kept, so that room left at the foot
  // can be shared out between the parts once all of them are drawn.
  const starts: number[] = [];
  const heading = (label: string, sign: IconName): void => {
    starts.push(ctx.parts.length);
    ctx.parts.push(`<line x1="60" y1="${n(y)}" x2="690" y2="${n(y)}" stroke="${edge}" stroke-width="3"/>`);
    icon(ctx, sign, 60, y + 11, 22, INK_MUTED);
    text(ctx, label, { x: 90, y: y + 10, width: 600, size: 20, weight: 700, fill: INK_MUTED, serif, tracking: 0.06 });
    y += 46;
  };

  if (data.seats) {
    const chart = seatChart(data.seats);
    heading((data.seats.chamber ?? 'Seats').toUpperCase(), 'assembly');
    const width = Math.min(430, 205 / chart.aspect);
    const x0 = 60;
    const r = chart.radius * width;
    const fills = chart.groups.map((group, index) => (group.unassigned ? WHITE : (group.colour ?? mix(INK, WHITE, 0.15 + (0.6 * index) / Math.max(1, chart.groups.length - 1)))));
    const dots = chart.dots
      .map((dot) => `<circle cx="${n(x0 + dot.x * width)}" cy="${n(y + dot.y * width)}" r="${n(r * 0.86)}" fill="${escape(fills[dot.group] ?? INK_MUTED)}"/>`)
      .join('');
    ctx.parts.push(`<g stroke="${INK}" stroke-width="${n(Math.max(0.6, r * 0.14))}">${dots}</g>`);
    // How many seats there are stands in the hollow of the horseshoe. The chamber is named
    // once, in the heading.
    const hole = hollow(chart) * width;
    const floor = y + (chart.aspect - chart.radius) * width;
    const figure = Math.max(20, Math.min(56, hole * 0.6));
    text(ctx, grouped(chart.total), { x: x0 + width / 2 - hole * 0.65, y: floor - 16 - figure * 1.02, width: hole * 1.3, size: figure, minSize: 14, weight: 700, align: 'middle', serif });
    text(ctx, chart.total === 1 ? 'SEAT' : 'SEATS', { x: x0 + width / 2 - hole, y: floor - 17, width: hole * 2, size: 13, weight: 700, fill: INK_MUTED, align: 'middle', tracking: 0.1 });
    // The largest parties beside the chart: a swatch and the seat count, the name in words.
    let ly = y;
    for (const [index, group] of chart.groups.slice(0, 5).entries()) {
      ctx.parts.push(`<rect x="${x0 + width + 24}" y="${n(ly + 7)}" width="20" height="20" rx="3" fill="${escape(fills[index] ?? INK_MUTED)}" stroke="${INK}" stroke-width="1"/>`);
      text(ctx, `${group.name} ${group.seats}`, { x: x0 + width + 54, y: ly, width: 630 - width - 54, size: 20, minSize: 15, serif });
      ly += 34;
    }
    y += Math.max(width * chart.aspect, ly - y) + 10;
    // A chamber too large to draw seat by seat says what a dot stands for.
    if (chart.seatsPerDot > 1) y += text(ctx, `Each dot is ${chart.seatsPerDot} seats`, { x: 60, y, width: 630, size: 19, fill: INK_MUTED, serif }) + 4;
    y += 10;
  }

  if (data.timeline?.events.length && y < bottom - 160) {
    heading((data.timeline.title ?? 'History').toUpperCase(), 'history');
    // The years down a line: a dot for each, the year before it and what happened after it.
    const line = ctx.parts.length;
    const dots: number[] = [];
    for (const event of data.timeline.events) {
      if (y > bottom - 120) break;
      dots.push(y + 14);
      ctx.parts.push(`<circle cx="150" cy="${n(y + 14)}" r="8" fill="${WHITE}" stroke="${INK}" stroke-width="2.5"/>`, `<circle cx="150" cy="${n(y + 14)}" r="3.5" fill="${edge}"/>`);
      text(ctx, String(event.year), { x: 60, y, width: 72, size: 22, minSize: 14, weight: 700, align: 'end', mono: true });
      y += Math.max(30, text(ctx, event.title, { x: 174, y, width: 516, size: 22, maxLines: 2, serif })) + 8;
    }
    // The line runs on a little past the last year when there is more history than room.
    const more = dots.length < data.timeline.events.length;
    const from = dots[0] ?? y;
    const to = dots[dots.length - 1] ?? y;
    ctx.parts.splice(
      line,
      0,
      `<path d="M150 ${n(from)}V${n(to)}" stroke="${edge}" stroke-width="3.5" stroke-linecap="round"/>${more ? `<path d="M150 ${n(to + 12)}v16" stroke="${edge}" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="1 7"/>` : ''}`,
    );
    y += more ? 16 : 4;
  }

  // The facts the front has no room for, as tiles. They grow with the room there is, so a
  // nation with few parts to its back still fills it.
  const rest = restFacts(data);
  if (rest.length && y < bottom - 118) {
    heading('FACTS', 'facts');
    const gap = 10;
    const shown = rest.slice(0, Math.floor((bottom - y + gap) / (72 + gap)) * 2);
    const rows = Math.ceil(shown.length / 2);
    const tileH = Math.max(72, Math.min(124, (bottom - y - (rows - 1) * gap) / rows));
    y += factTiles(ctx, shown, 60, y, 630, tileH, serif) + 4;
  }

  // Room left at the foot: the parts are set further apart, each by the same step.
  const spare = bottom - y;
  if (starts.length > 1 && spare > 12) {
    const step = Math.min(44, spare / (starts.length - 1));
    for (let index = starts.length - 1; index >= 1; index--) {
      ctx.parts.splice(starts[index + 1] ?? ctx.parts.length, 0, '</g>');
      ctx.parts.splice(starts[index] ?? 0, 0, `<g transform="translate(0 ${n(step * index)})">`);
    }
  }

  if (!data.seats && !data.timeline && !rest.length) {
    text(ctx, 'The back fills from the profile: seats, history and the other facts.', { x: 60, y: y + 20, width: 600, size: 24, maxLines: 3, fill: INK_MUTED, serif });
  }
  goldEdge(ctx, style === 'arcane' ? 6 : 8, 30);
}

/** One side of a game card as an SVG document. */
export function renderDeck(data: CardData, options: DeckOptions): DeckCard {
  const continent = CONTINENTS.find((entry) => entry.id === options.continent);
  const palette = paletteOf(continent?.colour ?? NO_CONTINENT_COLOUR);
  const name = displayName(data);
  const ctx: Ctx = {
    // A nation with a continent is a nation of Eurth: its money is written in A$.
    data: continent ? { ...data, onEurth: true } : data,
    tint: palette.fill,
    edge: palette.edge,
    panel: palette.panel,
    stripe: palette.stripe,
    badge: continent?.id,
    continentName: continent?.name,
    sans: options.sans ?? 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
    mono: options.mono ?? 'ui-monospace, Menlo, Consolas, monospace',
    gold: options.gold ?? '#b07d12',
    measure: options.measure ?? estimate,
    pictures: options.pictures ?? true,
    seed: Number.isFinite(options.seed) ? Math.abs(Math.trunc(options.seed as number)) : seedOf(name),
    defs: [],
    parts: [],
    placed: [],
  };
  const label = `${name}, ${options.side} of a ${options.style} card${continent ? `, ${continent.name}` : ''}`;
  if (options.side === 'back') back(ctx, options.style);
  else if (options.style === 'holo') holoFront(ctx);
  else if (options.style === 'arcane') arcaneFront(ctx);
  else trumpsFront(ctx);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${DECK_WIDTH}" height="${DECK_HEIGHT}" viewBox="0 0 ${DECK_WIDTH} ${DECK_HEIGHT}" role="img" aria-label="${escape(label)}">`,
    ctx.defs.length ? `<defs>${ctx.defs.join('')}</defs>` : '',
    ...ctx.parts,
    '</svg>',
  ].join('');
  return { svg, pictures: ctx.placed, width: DECK_WIDTH, height: DECK_HEIGHT };
}
