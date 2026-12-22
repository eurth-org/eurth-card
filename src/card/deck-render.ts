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
import { facts, type FactId } from './facts.ts';
import { SECTIONS, complete, displayName, type CardData, type Picture } from './model.ts';
import { seeded, type Rng } from './random.ts';
import { dataAddress, escape, mix } from './render.ts';
import { seatCaption, seatChart } from './seats.ts';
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
  /** For the numbers style only: one of three directions still being chosen between. Not in the tool. */
  variant?: 1 | 2 | 3;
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

/** Ink or white, whichever shows better on a colour: for the symbol on a token. */
const on = (colour: string): string => (contrast(INK, colour) >= contrast(WHITE, colour) ? INK : WHITE);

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

/** The continent badge: two letters on white, ringed in the continent's colour. */
function badge(ctx: Ctx, cx: number, cy: number, r: number, serif = false): void {
  if (!ctx.badge) return;
  ctx.parts.push(
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${WHITE}" stroke="${ctx.edge}" stroke-width="${n(r * 0.22)}"/>`,
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 1.13)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`,
  );
  text(ctx, ctx.badge, { x: cx - r, y: cy - r * 0.62, width: r * 2, size: r * 0.9, weight: 700, align: 'middle', lineHeight: 1.4, serif });
}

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

/** The symbol on a move's tokens, drawn in a 24 by 24 box: crossed blades, a coin, a crowd. */
const SYMBOLS: Record<Move['kind'], string> = {
  forces: '<path d="M5 4l9.5 9.5-2 2L3 6V4zM19 4l-9.5 9.5 2 2L21 6V4zM7.2 15.6l1.6 1.6-3 3-1.6-1.6zM16.8 15.6l-1.6 1.6 3 3 1.6-1.6z"/>',
  gdp: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2.6a6.4 6.4 0 1 1 0 12.8 6.4 6.4 0 0 1 0-12.8zM11 7.5h2v9h-2z"/>',
  population: '<circle cx="12" cy="7.6" r="3.4"/><path d="M5 20.5c0-4.4 3-7 7-7s7 2.6 7 7z"/><circle cx="4.8" cy="10.4" r="2.3"/><circle cx="19.2" cy="10.4" r="2.3"/>',
};

/** One token: a disc in the continent's colour, lit from the top left, with its symbol. */
function token(ctx: Ctx, kind: Move['kind'], cx: number, cy: number, r: number): void {
  const glyph = on(ctx.tint);
  ctx.parts.push(
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="url(#frame)" stroke="${INK}" stroke-width="2.5"/>`,
    `<ellipse cx="${n(cx - r * 0.25)}" cy="${n(cy - r * 0.42)}" rx="${n(r * 0.5)}" ry="${n(r * 0.26)}" fill="${WHITE}" opacity="0.45"/>`,
    `<g transform="translate(${n(cx - r * 0.62)} ${n(cy - r * 0.62)}) scale(${n((r * 1.24) / 24)})" fill="${glyph}">${SYMBOLS[kind]}</g>`,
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

function holoFront(ctx: Ctx): void {
  const stats = holoStats(ctx.data);
  const { edge, stripe } = ctx;
  holoChrome(ctx);

  // The name plate: name, life points and badge.
  plate(ctx, 38, 36, 674, 70, 16);
  badge(ctx, 672, 71, 25);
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

  // A slanted strip under it: what kind of nation, and where.
  const strip = [ctx.data.government, ctx.continentName].filter(Boolean).join(' · ');
  ctx.parts.push(`<path d="M78 460H694l-16 38H62z" fill="${stripe}" stroke="${edge}" stroke-width="2.5"/>`);
  text(ctx, strip || 'A nation of Eurth', { x: 96, y: 466, width: 566, size: 20, minSize: 15, italic: true, fill: INK_MUTED, align: 'middle' });

  // One plate for the ability and the moves.
  plate(ctx, 38, 508, 674, 326, 18);
  let y = 520;
  if (stats.ability) {
    ctx.parts.push(rect(56, y + 6, 124, 34, INK, 'rx="17"'));
    text(ctx, 'ABILITY', { x: 56, y: y + 8, width: 124, size: 17, weight: 700, fill: WHITE, align: 'middle', tracking: 0.08 });
    text(ctx, stats.ability.name, { x: 194, y: y + 2, width: 500, size: 32, weight: 700 });
    text(ctx, stats.ability.reason, { x: 56, y: y + 46, width: 640, size: 20, minSize: 15, fill: INK_MUTED });
    y += 86;
  }
  // The moves share the room down to the plate's foot, so one move sits as well as two.
  const moves = stats.moves.slice(0, 2);
  const rowH = moves.length ? Math.min(124, (826 - y) / moves.length) : 0;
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
    text(ctx, 'Its numbers are still to come: give it a population, an economy or an army.', { x: 70, y: 620, width: 610, size: 24, maxLines: 3, fill: INK_MUTED, align: 'middle' });
  }

  // Three figures in boxes along the foot.
  const cells = stats.foot.slice(0, 3);
  cells.forEach((cell, index) => {
    const x = 38 + index * 228;
    ctx.parts.push(rect(x, 844, 218, 70, WHITE, `rx="12" stroke="${edge}" stroke-width="2.5"`));
    text(ctx, cell.label.toUpperCase(), { x, y: 850, width: 218, size: 15, fill: INK_MUTED, align: 'middle', tracking: 0.08 });
    text(ctx, cell.value, { x: x + 8, y: 873, width: 202, size: 23, minSize: 15, weight: 700, align: 'middle' });
  });
  // The motto and the collector's line share the last plate.
  plate(ctx, 38, 924, 674, 88, 16, stripe);
  if (ctx.data.motto) text(ctx, `“${ctx.data.motto}”`, { x: 58, y: 932, width: 634, size: 20, minSize: 15, italic: true, fill: INK_MUTED, align: 'middle' });
  rarity(ctx, 66, 988);
  text(ctx, collected(ctx.data), { x: 84, y: 977, width: 120, size: 16, fill: INK_MUTED, mono: true });
  text(ctx, 'card.eurth.org', { x: 394, y: 977, width: 300, size: 16, fill: INK_MUTED, align: 'end' });
  goldEdge(ctx, 8, 30);
}

// ---------------------------------------------------------------------------------------------
// The spell style: a dark border, a frame with a natural pattern in the continent's colour, a
// book face, and parchment to write on.

/** True where the frame shows between the panels: only there is a pattern worth drawing. */
const inFrame = (x: number, y: number): boolean => x < 110 || x > 640 || y < 62 || y > 880 || (y > 100 && y < 210) || (y > 420 && y < 560);

/**
 * A natural pattern for the frame, from a number: leaves, veins, ripples, pebbles or bark.
 * Drawn in a darker and a lighter tone of the continent's colour. The same number always
 * gives the same pattern, so a card keeps its frame from one visit to the next.
 */
function naturalPattern(tint: string, seed: number, everywhere = false): string {
  const random: Rng = seeded(seed);
  const between = (low: number, high: number): number => low + random() * (high - low);
  const dark = mix(tint, '#000000', 0.45);
  const light = mix(tint, WHITE, 0.45);
  const show = (x: number, y: number): boolean => everywhere || inFrame(x, y);
  const out: string[] = [];
  const kind = Math.floor(random() * 5);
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
  } else {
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
const ICONS = {
  sword: '<path d="M20.5 2H17L7.5 11.5l3 3L20.5 5.5zM6.1 12.9l-1.4 1.4 1.6 1.6-3.8 3.8 1.8 1.8 3.8-3.8 1.6 1.6 1.4-1.4z"/>',
  shield: '<path d="M12 2l8 3v6c0 5.2-3.3 9-8 11-4.7-2-8-5.8-8-11V5z"/>',
  spark: '<path d="M12 1.500l2.5 8L22.5 12l-8 2.500L12 22.500l-2.5-8L1.5 12l8-2.500z"/>',
  assembly: '<path d="M12 2l10 5v2H2V7zM4 10.500h3V18H4zM10.5 10.500h3V18h-3zM17 10.500h3V18h-3zM2 19.500h20V22H2z"/>',
  history: '<path d="M6 2h12v2.500c0 2.8-1.9 5-4.3 7.5 2.4 2.5 4.3 4.7 4.3 7.500V22H6v-2.500c0-2.8 1.9-5 4.3-7.500C7.9 9.5 6 7.3 6 4.500z"/>',
  facts: '<path fill-rule="evenodd" d="M5 2.500h14a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1zM7.5 7v2h9V7zm0 4v2h9v-2zm0 4v2h6v-2z"/>',
  people: '<circle cx="12" cy="7.6" r="3.4"/><path d="M5 20.500c0-4.4 3-7 7-7s7 2.6 7 7z"/><circle cx="4.8" cy="10.4" r="2.3"/><circle cx="19.2" cy="10.4" r="2.3"/>',
  coin: '<path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2.600a6.4 6.4 0 1 1 0 12.8 6.4 6.4 0 0 1 0-12.800zM11 7.500h2v9h-2z"/>',
  land: '<path d="M1.5 20.500L8.5 8l3.8 6.2 2.7-3.7 7.5 10z"/>',
  heart: '<path d="M12 21C5.5 15.6 2 12.4 2 8.600A4.6 4.6 0 0 1 12 6.200a4.6 4.6 0 0 1 10 2.400c0 3.8-3.5 7-10 12.400z"/>',
  crown: '<path d="M3 18.500h18V21H3zM3.3 16.500L2 7l5.5 4.200L12 4l4.5 7.200L22 7l-1.3 9.500z"/>',
  growth: '<path d="M3 20.500V18l6-6.5 4 3.5 5-6.2-2.3-1.8 6.3-2-.6 6.6-2.1-1.6-6 7.5-4-3.500z"/>',
} as const;
type IconName = keyof typeof ICONS;

/** One symbol, its box's top left at x and y. */
function icon(ctx: Ctx, name: IconName, x: number, y: number, size: number, fill = INK): void {
  ctx.parts.push(`<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})" fill="${fill}">${ICONS[name]}</g>`);
}

/** The symbol for each keyword a nation can earn. */
const TRAIT_ICON: Readonly<Record<string, IconName>> = {
  wealthy: 'coin',
  militarist: 'sword',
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
  badge(ctx, 648, 83, 23, true);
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
    const sign: IconName = stats.skill.kind === 'attack' ? 'sword' : stats.skill.kind === 'defence' ? 'shield' : 'spark';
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
    text(ctx, `“${ctx.data.motto}”`, { x: left, y: y + 26, width, size: 25, minSize: 17, maxLines: Math.max(1, Math.floor((floor - y - 26) / 33)), italic: true, fill: INK_MUTED, serif: true });
  }

  // Power and toughness, each with its sign and its name, out of ten.
  if (rated) {
    const cell = (x: number, sign: IconName, label: string, value: number | undefined): void => {
      ctx.parts.push(rect(x, 838, 272, 58, WHITE, `stroke="${FRAME_DARK}" stroke-width="3" rx="10"`));
      icon(ctx, sign, x + 14, 853, 28, INK);
      text(ctx, label, { x: x + 50, y: 852, width: 120, size: 21, fill: INK_MUTED, serif: true });
      text(ctx, value === undefined ? '—' : `${value} of 10`, { x: x + 150, y: 847, width: 108, size: 29, minSize: 20, weight: 700, align: 'end', serif: true });
    };
    cell(96, 'sword', 'Power', stats.power);
    cell(382, 'shield', 'Toughness', stats.toughness);
  }
  arcaneFoot(ctx, frame, [ctx.continentName, collected(ctx.data)].filter(Boolean).join(' · '));
  goldEdge(ctx, 6, 30);
}

// ---------------------------------------------------------------------------------------------
// The numbers style: a bold banner, the picture, and six plain rows to read out.

/** The banner across the top: the name in white on near-black, the badge as the pack's code. */
function trumpsBanner(ctx: Ctx): void {
  ctx.parts.push(`<path d="M20 34a14 14 0 0 1 14-14H716a14 14 0 0 1 14 14V124H20z" fill="${FRAME_DARK}"/>`);
  if (ctx.badge) {
    ctx.parts.push(rect(36, 34, 92, 76, WHITE, `stroke="${ctx.edge}" stroke-width="5" rx="8"`));
    text(ctx, ctx.badge, { x: 36, y: 44, width: 92, size: 44, weight: 700, align: 'middle' });
  }
  const x = ctx.badge ? 146 : 44;
  text(ctx, displayName(ctx.data), { x, y: 44, width: 706 - x, size: 44, minSize: 24, weight: 700, fill: WHITE });
}

function trumpsChrome(ctx: Ctx): void {
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, ctx.tint, 'rx="30"'),
    `<rect x="7" y="7" width="${DECK_WIDTH - 14}" height="${DECK_HEIGHT - 14}" rx="24" fill="none" stroke="${INK}" stroke-opacity="0.35" stroke-width="2"/>`,
    rect(20, 20, 710, 1010, WHITE, `rx="14" stroke="${ctx.edge}" stroke-width="3"`),
  );
  trumpsBanner(ctx);
}

function trumpsFront(ctx: Ctx): void {
  const { tint, edge, stripe } = ctx;
  trumpsChrome(ctx);
  // Under the banner: where it is and what it is, and how much of its profile is filled.
  ctx.parts.push(rect(20, 124, 710, 44, ctx.panel));
  const line = [ctx.continentName, ctx.data.government].filter(Boolean).join(' · ');
  text(ctx, line || 'A nation of Eurth', { x: 44, y: 132, width: 560, size: 21, minSize: 15, fill: INK_MUTED });
  text(ctx, collected(ctx.data), { x: 610, y: 132, width: 96, size: 20, fill: INK_MUTED, align: 'end', mono: true });

  pictureWindow(ctx, 44, 186, 662, 294, edge, 4);

  // The six numbers. The strongest of them, by its own fixed band, carries a star.
  const rows = trumpRows(ctx.data);
  const best = Math.max(0, ...rows.map((row) => row.rating ?? 0));
  const top = 498;
  const rowH = 72;
  rows.forEach((row, index) => {
    const y = top + index * rowH;
    if (index % 2 === 0) ctx.parts.push(rect(44, y, 662, rowH, stripe));
    ctx.parts.push(
      rect(44, y + 10, 12, rowH - 20, tint, `rx="3" stroke="${INK}" stroke-width="1.5"`),
      `<line x1="44" y1="${y + rowH}" x2="706" y2="${y + rowH}" stroke="${edge}" stroke-width="1.5"/>`,
    );
    const starred = best > 0 && row.rating === best;
    if (starred) {
      const points = Array.from({ length: 10 }, (_, point) => {
        const radius = point % 2 === 0 ? 13 : 5.4;
        const angle = (Math.PI / 5) * point - Math.PI / 2;
        return `${n(82 + radius * Math.cos(angle))},${n(y + rowH / 2 + radius * Math.sin(angle))}`;
      }).join(' ');
      ctx.parts.push(`<polygon points="${points}" fill="${INK}"/>`);
    }
    text(ctx, row.label, { x: starred ? 104 : 72, y: y + 16, width: starred ? 296 : 328, size: 29 });
    text(ctx, row.value, { x: 400, y: y + 13, width: 290, size: 35, minSize: 22, weight: 700, align: 'end' });
  });
  ctx.parts.push(`<line x1="44" y1="${top}" x2="706" y2="${top}" stroke="${edge}" stroke-width="1.5"/>`);
  if (ctx.data.motto) text(ctx, `“${ctx.data.motto}”`, { x: 44, y: 942, width: 662, size: 20, minSize: 15, italic: true, fill: INK_MUTED, align: 'middle' });
  text(ctx, 'card.eurth.org', { x: 44, y: 990, width: 662, size: 16, fill: INK_MUTED, align: 'end' });
  goldEdge(ctx, 8, 26);
}

// ---------------------------------------------------------------------------------------------
// The back: the same plan for every style, in the style's own frame. Seats, history, then the
// facts the front has no room for.

/** The facts the fronts already carry as power stats. */
const ON_FRONT: readonly FactId[] = ['population', 'gdp', 'area', 'forces', 'lifeExpectancy', 'gdpPerPerson', 'density', 'gdpGrowth'];

// ---------------------------------------------------------------------------------------------
// Three directions for the numbers style, to choose from and build on (Stijn, 23 December
// 2026). Each has its own front and its own back; none is in the tool yet (DeckOptions.variant).
//   1  Gauges: a dark card, each number with a ten-step gauge; the back in three tiles.
//   2  Retro: a white card with a sunburst, medallions and rating discs; the back leads with
//      the nation's best card and "Did you know?".
//   3  Radar: an overall score, six tiles, and on the back a six-sided chart of its strengths.

const ROW_ICONS: readonly IconName[] = ['people', 'land', 'coin', 'growth', 'sword', 'heart'];
const ROW_SHORT: readonly string[] = ['People', 'Area', 'GDP', 'Per person', 'Forces', 'Life'];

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

/** The parties as one bar, each with its share, and their names under it. */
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

/** The hemicycle of seats, drawn into a box, with nothing beside it. */
function hemicycle(ctx: Ctx, x: number, y: number, width: number): number {
  const seats = ctx.data.seats;
  if (!seats) return 0;
  const chart = seatChart(seats);
  const r = chart.radius * width;
  const fills = chart.groups.map((group, index) => (group.unassigned ? WHITE : (group.colour ?? mix(INK, WHITE, 0.15 + (0.6 * index) / Math.max(1, chart.groups.length - 1)))));
  const dots = chart.dots.map((dot) => `<circle cx="${n(x + dot.x * width)}" cy="${n(y + dot.y * width)}" r="${n(r * 0.86)}" fill="${escape(fills[dot.group] ?? INK_MUTED)}"/>`).join('');
  ctx.parts.push(`<g stroke="${INK}" stroke-width="${n(Math.max(0.6, r * 0.14))}">${dots}</g>`);
  return width * chart.aspect;
}

const EMPTY_BACK = 'The back fills from the profile: seats, history and the other facts.';
const restFacts = (data: CardData) => facts(data).filter((fact) => !ON_FRONT.includes(fact.id));
const bestRow = (data: CardData) => {
  const rows = trumpRows(data);
  const best = Math.max(0, ...rows.map((row) => row.rating ?? 0));
  return best > 0 ? rows.find((row) => row.rating === best) : undefined;
};

// --- 1. Gauges -------------------------------------------------------------------------------

function gaugesChrome(ctx: Ctx): void {
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, ctx.tint, 'rx="30"'),
    `<rect x="7" y="7" width="${DECK_WIDTH - 14}" height="${DECK_HEIGHT - 14}" rx="24" fill="none" stroke="${INK}" stroke-opacity="0.35" stroke-width="2"/>`,
    rect(20, 20, 710, 1010, FRAME_DARK, `rx="14" stroke="${PAPER}" stroke-width="2"`),
  );
  if (ctx.badge) {
    ctx.parts.push(rect(40, 38, 84, 64, WHITE, `stroke="${ctx.edge}" stroke-width="5" rx="8"`));
    text(ctx, ctx.badge, { x: 40, y: 46, width: 84, size: 38, weight: 700, align: 'middle' });
  }
  const x = ctx.badge ? 142 : 44;
  text(ctx, displayName(ctx.data), { x, y: 44, width: 706 - x, size: 42, minSize: 24, weight: 700, fill: WHITE });
  text(ctx, 'card.eurth.org', { x: 44, y: 996, width: 662, size: 16, fill: WHITE, align: 'end' });
}

function gaugesFront(ctx: Ctx): void {
  gaugesChrome(ctx);
  pictureWindow(ctx, 44, 118, 662, 270, PAPER, 3);
  const line = [ctx.continentName, ctx.data.government].filter(Boolean).join(' · ');
  text(ctx, line || 'A nation of Eurth', { x: 44, y: 398, width: 560, size: 20, minSize: 15, fill: WHITE });
  text(ctx, collected(ctx.data), { x: 610, y: 398, width: 96, size: 19, fill: WHITE, align: 'end', mono: true });
  const rows = trumpRows(ctx.data);
  const best = Math.max(0, ...rows.map((row) => row.rating ?? 0));
  rows.forEach((row, index) => {
    const y = 436 + index * 91;
    ctx.parts.push(rect(44, y, 662, 82, ctx.panel, `rx="12" stroke="${ctx.edge}" stroke-width="2.5"`));
    medallion(ctx, ROW_ICONS[index] ?? 'spark', 88, y + 41, 27);
    text(ctx, row.label, { x: 130, y: y + 8, width: 250, size: 23, fill: INK_MUTED });
    if (best > 0 && row.rating === best) ctx.parts.push(`<polygon points="${starPoints(410, y + 23, 13, 5.4)}" fill="${INK}"/>`);
    text(ctx, row.value, { x: 430, y: y + 5, width: 262, size: 33, minSize: 21, weight: 700, align: 'end' });
    // The gauge: ten steps, as many filled as the number rates on its fixed band.
    for (let step = 0; step < 10; step++) {
      const filled = step < (row.rating ?? 0);
      ctx.parts.push(rect(130 + step * 56.6, y + 52, 50, 16, filled ? ctx.edge : WHITE, `rx="4" stroke="${INK}" stroke-width="1.5"`));
    }
  });
  if (ctx.data.motto) text(ctx, `“${ctx.data.motto}”`, { x: 44, y: 992, width: 480, size: 18, minSize: 14, italic: true, fill: WHITE });
  goldEdge(ctx, 8, 26);
}

function gaugesBack(ctx: Ctx): void {
  gaugesChrome(ctx);
  const { data, edge, panel } = ctx;
  const tile = (y: number, h: number, sign: IconName, label: string): void => {
    ctx.parts.push(rect(44, y, 662, h, panel, `rx="14" stroke="${edge}" stroke-width="2.5"`), `<path d="M44 ${y + 46}H706" stroke="${edge}" stroke-width="2"/>`);
    medallion(ctx, sign, 76, y + 23, 17);
    text(ctx, label.toUpperCase(), { x: 104, y: y + 11, width: 580, size: 20, weight: 700, fill: INK_MUTED, tracking: 0.06 });
  };
  // Seats: the hemicycle large, its parties beside it.
  let y = 118;
  if (data.seats) {
    const chart = seatChart(data.seats);
    tile(y, 300, 'assembly', data.seats.chamber ?? 'Seats');
    const width = Math.min(360, 200 / chart.aspect);
    hemicycle(ctx, 66, y + 62, width);
    let ly = y + 60;
    for (const [index, group] of chart.groups.slice(0, 6).entries()) {
      const fill = group.unassigned ? WHITE : (group.colour ?? mix(INK, WHITE, 0.15 + (0.6 * index) / Math.max(1, chart.groups.length - 1)));
      ctx.parts.push(`<rect x="${n(86 + width)}" y="${n(ly + 5)}" width="20" height="20" rx="3" fill="${escape(fill)}" stroke="${INK}" stroke-width="1"/>`);
      text(ctx, `${group.name} ${group.seats}`, { x: 114 + width, y: ly, width: 574 - width, size: 20, minSize: 14 });
      ly += 32;
    }
    text(ctx, seatCaption(data.seats, chart), { x: 66, y: y + 264, width: 620, size: 18, fill: INK_MUTED });
    y += 314;
  }
  // History: a line from left to right, a year on each stop.
  const events = data.timeline?.events.slice(0, 4) ?? [];
  if (events.length) {
    tile(y, 256, 'history', data.timeline?.title ?? 'History');
    const column = 622 / events.length;
    ctx.parts.push(`<path d="M66 ${y + 86}H686" stroke="${INK}" stroke-width="3"/>`);
    events.forEach((event, index) => {
      const x = 66 + index * column;
      ctx.parts.push(rect(x, y + 68, 92, 36, FRAME_DARK, 'rx="18"'));
      text(ctx, String(event.year), { x, y: y + 73, width: 92, size: 21, weight: 700, fill: WHITE, align: 'middle', mono: true });
      text(ctx, event.title, { x, y: y + 116, width: column - 14, size: 19, maxLines: 5, lineHeight: 1.22 });
    });
    y += 270;
  }
  // Facts: two to a row.
  const rest = restFacts(data).slice(0, 6);
  if (rest.length && y < 800) {
    const rowsOf = Math.min(Math.ceil(rest.length / 2), Math.floor((964 - y - 56) / 62));
    tile(y, 56 + rowsOf * 62 + 6, 'facts', 'Facts');
    rest.slice(0, rowsOf * 2).forEach((fact, index) => {
      const x = 66 + (index % 2) * 316;
      const fy = y + 58 + Math.floor(index / 2) * 62;
      text(ctx, fact.label, { x, y: fy, width: 300, size: 17, fill: INK_MUTED });
      text(ctx, fact.value, { x, y: fy + 22, width: 300, size: 22, minSize: 15, weight: 700 });
    });
  }
  if (!data.seats && !events.length && !rest.length) {
    ctx.parts.push(rect(44, 118, 662, 150, panel, `rx="14" stroke="${edge}" stroke-width="2.5"`));
    text(ctx, EMPTY_BACK, { x: 70, y: 150, width: 610, size: 24, maxLines: 3, fill: INK_MUTED });
  }
  goldEdge(ctx, 8, 26);
}

// --- 2. Retro --------------------------------------------------------------------------------

function retroChrome(ctx: Ctx, title: string): void {
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, WHITE, `rx="30" stroke="${INK}" stroke-width="3"`),
    rect(14, 14, 722, 1022, ctx.tint, `rx="20" stroke="${INK}" stroke-width="2.5"`),
    rect(30, 30, 690, 990, WHITE, `rx="10" stroke="${INK}" stroke-width="2.5"`),
    // A slanted band for the name, as on a pack from the toy shop.
    `<path d="M30 40a10 10 0 0 1 10-10H720V112L30 140z" fill="${FRAME_DARK}"/>`,
    `<path d="M30 140L720 112v14L30 154z" fill="${ctx.tint}" stroke="${INK}" stroke-width="2"/>`,
  );
  if (ctx.badge) {
    ctx.parts.push(`<circle cx="672" cy="70" r="30" fill="${WHITE}" stroke="${ctx.edge}" stroke-width="5"/>`);
    text(ctx, ctx.badge, { x: 642, y: 54, width: 60, size: 26, weight: 700, align: 'middle' });
  }
  text(ctx, title, { x: 50, y: 44, width: ctx.badge ? 576 : 650, size: 44, minSize: 24, weight: 700, fill: WHITE });
  text(ctx, 'card.eurth.org', { x: 50, y: 990, width: 650, size: 16, fill: INK_MUTED, align: 'end' });
}

function retroFront(ctx: Ctx): void {
  retroChrome(ctx, displayName(ctx.data));
  // A sunburst behind the picture, in two pale tones of the continent's colour.
  const rays: string[] = [];
  for (let index = 0; index < 24; index += 2) {
    const a = (index * Math.PI) / 12;
    const b = ((index + 1) * Math.PI) / 12;
    rays.push(`<polygon points="375,300 ${n(375 + 700 * Math.cos(a))},${n(300 + 700 * Math.sin(a))} ${n(375 + 700 * Math.cos(b))},${n(300 + 700 * Math.sin(b))}"/>`);
  }
  ctx.defs.push('<clipPath id="burst"><rect x="46" y="166" width="658" height="276" rx="8"/></clipPath>');
  ctx.parts.push(rect(46, 166, 658, 276, ctx.stripe, `rx="8" stroke="${INK}" stroke-width="2.5"`), `<g clip-path="url(#burst)" fill="${ctx.panel}">${rays.join('')}</g>`);
  pictureWindow(ctx, 96, 186, 558, 236, INK, 3);
  const line = [ctx.continentName, ctx.data.government].filter(Boolean).join(' · ');
  text(ctx, line || 'A nation of Eurth', { x: 50, y: 450, width: 560, size: 20, minSize: 15, fill: INK_MUTED });
  text(ctx, `No. ${collected(ctx.data)}`, { x: 560, y: 450, width: 140, size: 19, fill: INK_MUTED, align: 'end', mono: true });

  const rows = trumpRows(ctx.data);
  const best = Math.max(0, ...rows.map((row) => row.rating ?? 0));
  rows.forEach((row, index) => {
    const y = 486 + index * 76;
    ctx.parts.push(`<path d="M84 ${y}H694a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10H84z" fill="${index % 2 === 0 ? ctx.panel : WHITE}" stroke="${INK}" stroke-width="2"/>`);
    medallion(ctx, ROW_ICONS[index] ?? 'spark', 78, y + 32, 34);
    text(ctx, row.label.toUpperCase(), { x: 126, y: y + 19, width: 260, size: 21, weight: 700, tracking: 0.05 });
    text(ctx, row.value, { x: 372, y: y + 10, width: 250, size: 33, minSize: 20, weight: 700, align: 'end' });
    // The rating in a disc: how the number stands on its fixed band, out of ten.
    const top = best > 0 && row.rating === best;
    ctx.parts.push(`<circle cx="664" cy="${y + 32}" r="23" fill="${top ? ctx.gold : FRAME_DARK}" stroke="${INK}" stroke-width="2"/>`);
    text(ctx, row.rating === undefined ? '—' : String(row.rating), { x: 641, y: y + 15, width: 46, size: 25, weight: 700, fill: top ? INK : WHITE, align: 'middle' });
  });
  if (ctx.data.motto) text(ctx, `“${ctx.data.motto}”`, { x: 50, y: 952, width: 650, size: 20, minSize: 15, italic: true, fill: INK_MUTED, align: 'middle' });
  goldEdge(ctx, 8, 26);
}

function retroBack(ctx: Ctx): void {
  const { data, edge, panel } = ctx;
  retroChrome(ctx, 'Top facts');
  text(ctx, displayName(data), { x: 50, y: 166, width: 650, size: 30, minSize: 20, weight: 700 });
  let y = 214;
  // The best card in its hand, in a starburst.
  const best = bestRow(data);
  if (best) {
    ctx.parts.push(rect(46, y, 658, 128, panel, `rx="12" stroke="${INK}" stroke-width="2.5"`), `<polygon points="${starPoints(120, y + 64, 60, 44, 12)}" fill="${ctx.gold}" stroke="${INK}" stroke-width="2.5"/>`);
    text(ctx, String(best.rating), { x: 80, y: y + 34, width: 80, size: 46, weight: 700, align: 'middle' });
    text(ctx, 'BEST CARD TO PLAY', { x: 200, y: y + 16, width: 480, size: 18, weight: 700, fill: INK_MUTED, tracking: 0.08 });
    text(ctx, best.label, { x: 200, y: y + 40, width: 480, size: 34, weight: 700 });
    text(ctx, best.value, { x: 200, y: y + 82, width: 480, size: 26, fill: INK_MUTED });
    y += 144;
  }
  // "Did you know?": the facts as short lines.
  const rest = restFacts(data).slice(0, 4);
  if (rest.length) {
    const h = 58 + rest.length * 36;
    ctx.parts.push(rect(46, y, 658, h, WHITE, `rx="12" stroke="${INK}" stroke-width="2.5"`), `<path d="M46 ${y + 12}a12 12 0 0 1 12-12H330l-22 44H46z" fill="${FRAME_DARK}"/>`);
    text(ctx, 'DID YOU KNOW?', { x: 64, y: y + 9, width: 240, size: 22, weight: 700, fill: WHITE, tracking: 0.05 });
    rest.forEach((fact, index) => {
      const fy = y + 56 + index * 36;
      ctx.parts.push(`<polygon points="${starPoints(72, fy + 14, 9, 4)}" fill="${edge}"/>`);
      text(ctx, `${fact.label}: `, { x: 92, y: fy, width: 190, size: 21, fill: INK_MUTED });
      text(ctx, fact.value, { x: 280, y: fy, width: 406, size: 21, weight: 700 });
    });
    y += h + 16;
  }
  // The years, down a line, each on a flag.
  const events = data.timeline?.events ?? [];
  const room = data.seats ? 800 : 960;
  if (events.length && y < room - 80) {
    ctx.parts.push(`<path d="M96 ${y + 6}V${Math.min(room, y + events.length * 44)}" stroke="${INK}" stroke-width="3"/>`);
    for (const event of events) {
      if (y > room - 40) break;
      ctx.parts.push(`<path d="M50 ${y}h92l14 16-14 16H50z" fill="${ctx.tint}" stroke="${INK}" stroke-width="2"/>`);
      text(ctx, String(event.year), { x: 50, y: y + 4, width: 92, size: 20, weight: 700, fill: on(ctx.tint), align: 'middle', mono: true });
      text(ctx, event.title, { x: 172, y: y + 3, width: 528, size: 21 });
      y += 44;
    }
    y += 10;
  }
  if (data.seats) {
    const from = Math.max(y, 812);
    text(ctx, (data.seats.chamber ?? 'Seats').toUpperCase(), { x: 50, y: from, width: 650, size: 18, weight: 700, fill: INK_MUTED, tracking: 0.08 });
    seatBar(ctx, 50, from + 30, 650, 3);
  }
  if (!best && !rest.length && !events.length && !data.seats) text(ctx, EMPTY_BACK, { x: 50, y: 230, width: 640, size: 24, maxLines: 3, fill: INK_MUTED });
  goldEdge(ctx, 8, 26);
}

// --- 3. Radar --------------------------------------------------------------------------------

function radarChrome(ctx: Ctx): void {
  gradient(ctx, 'sky', [
    [0, mix(ctx.tint, WHITE, 0.25)],
    [1, mix(ctx.tint, INK, 0.35)],
  ], true);
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, 'url(#sky)', `rx="30" stroke="${INK}" stroke-width="3"`),
    rect(22, 22, 706, 1006, ctx.panel, `rx="16" stroke="${INK}" stroke-width="2.5"`),
    `<rect x="28" y="28" width="694" height="994" rx="11" fill="none" stroke="${WHITE}" stroke-opacity="0.8" stroke-width="2"/>`,
  );
  text(ctx, 'card.eurth.org', { x: 44, y: 992, width: 662, size: 16, fill: INK_MUTED, align: 'end' });
}

/** The overall score: every rating the card has, averaged, out of a hundred. */
function overall(data: CardData): number | undefined {
  const known = trumpRows(data).map((row) => row.rating).filter((rating): rating is number => rating !== undefined);
  return known.length ? Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 10) : undefined;
}

/** The score in a shield. */
function scoreShield(ctx: Ctx, cx: number, top: number, score: number | undefined): void {
  ctx.parts.push(
    `<path d="M${cx - 52} ${top}H${cx + 52}V${top + 62}c0 30-22 48-52 60-30-12-52-30-52-60z" fill="${FRAME_DARK}" stroke="${ctx.gold}" stroke-width="4"/>`,
  );
  text(ctx, score === undefined ? '—' : String(score), { x: cx - 50, y: top + 8, width: 100, size: 56, weight: 700, fill: WHITE, align: 'middle' });
  text(ctx, 'OVERALL', { x: cx - 50, y: top + 72, width: 100, size: 15, weight: 700, fill: WHITE, align: 'middle', tracking: 0.08 });
}

function radarFront(ctx: Ctx): void {
  radarChrome(ctx);
  scoreShield(ctx, 104, 44, overall(ctx.data));
  if (ctx.badge) badge(ctx, 676, 76, 28);
  text(ctx, displayName(ctx.data), { x: 176, y: 48, width: ctx.badge ? 460 : 520, size: 40, minSize: 22, weight: 700 });
  const line = [ctx.continentName, ctx.data.government].filter(Boolean).join(' · ');
  text(ctx, line || 'A nation of Eurth', { x: 176, y: 100, width: 520, size: 20, minSize: 14, fill: INK_MUTED, maxLines: 2 });
  pictureWindow(ctx, 44, 178, 662, 300, INK, 3);
  // Six tiles, three to a row.
  const rows = trumpRows(ctx.data);
  const best = Math.max(0, ...rows.map((row) => row.rating ?? 0));
  rows.forEach((row, index) => {
    const x = 44 + (index % 3) * 224;
    const y = 498 + Math.floor(index / 3) * 216;
    const top = best > 0 && row.rating === best;
    ctx.parts.push(rect(x, y, 214, 204, WHITE, `rx="14" stroke="${top ? ctx.gold : ctx.edge}" stroke-width="${top ? 5 : 2.5}"`));
    medallion(ctx, ROW_ICONS[index] ?? 'spark', x + 44, y + 44, 28);
    text(ctx, row.rating === undefined ? '—' : String(row.rating), { x: x + 110, y: y + 16, width: 90, size: 52, weight: 700, align: 'end' });
    text(ctx, row.label.toUpperCase(), { x: x + 14, y: y + 94, width: 186, size: 17, weight: 700, fill: INK_MUTED, tracking: 0.05 });
    text(ctx, row.value, { x: x + 14, y: y + 122, width: 186, size: 28, minSize: 17, weight: 700 });
    for (let step = 0; step < 10; step++) {
      ctx.parts.push(rect(x + 14 + step * 18.8, y + 174, 15, 12, step < (row.rating ?? 0) ? ctx.edge : WHITE, `rx="3" stroke="${INK}" stroke-width="1.2"`));
    }
  });
  if (ctx.data.motto) text(ctx, `“${ctx.data.motto}”`, { x: 44, y: 944, width: 662, size: 20, minSize: 15, italic: true, fill: INK_MUTED, align: 'middle' });
  text(ctx, collected(ctx.data), { x: 44, y: 992, width: 120, size: 16, fill: INK_MUTED, mono: true });
  goldEdge(ctx, 8, 26);
}

function radarBack(ctx: Ctx): void {
  const { data, edge } = ctx;
  radarChrome(ctx);
  if (ctx.badge) badge(ctx, 676, 70, 26);
  text(ctx, displayName(data), { x: 48, y: 44, width: ctx.badge ? 580 : 650, size: 36, minSize: 22, weight: 700 });
  // The six strengths on a six-sided chart: the further out, the stronger.
  const rows = trumpRows(data);
  const cx = 440;
  const cy = 338;
  const reach = 164;
  const at = (index: number, share: number): [number, number] => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return [cx + reach * share * Math.cos(angle), cy + reach * share * Math.sin(angle)];
  };
  const ring = (share: number): string => rows.map((_, index) => at(index, share).map(n).join(',')).join(' ');
  ctx.parts.push(rect(44, 104, 662, 446, WHITE, `rx="14" stroke="${edge}" stroke-width="2.5"`));
  for (const share of [1, 0.75, 0.5, 0.25]) ctx.parts.push(`<polygon points="${ring(share)}" fill="${share === 1 ? ctx.stripe : 'none'}" stroke="${INK_MUTED}" stroke-width="${share === 1 ? 2 : 1}"/>`);
  rows.forEach((_, index) => {
    const [x, y] = at(index, 1);
    ctx.parts.push(`<path d="M${cx} ${cy}L${n(x)} ${n(y)}" stroke="${INK_MUTED}" stroke-width="1"/>`);
  });
  const shape = rows.map((row, index) => at(index, (row.rating ?? 0) / 10).map(n).join(',')).join(' ');
  ctx.parts.push(`<polygon points="${shape}" fill="${ctx.tint}" fill-opacity="0.55" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`);
  rows.forEach((row, index) => {
    const [px, py] = at(index, (row.rating ?? 0) / 10);
    ctx.parts.push(`<circle cx="${n(px)}" cy="${n(py)}" r="6" fill="${WHITE}" stroke="${INK}" stroke-width="2.5"/>`);
    const [lx, ly] = at(index, 1.2);
    const side = index === 0 || index === 3 ? 'middle' : index < 3 ? 'start' : 'end';
    const x = side === 'middle' ? lx - 110 : side === 'start' ? lx - 6 : lx - 214;
    const y = index === 0 ? ly - 18 : index === 3 ? ly - 14 : ly - 22;
    text(ctx, `${ROW_SHORT[index]} ${row.rating ?? '—'}`, { x, y, width: 220, size: 20, weight: 700, align: side });
  });
  scoreShield(ctx, 116, 268, overall(data));

  let y = 568;
  const half = (x: number, sign: IconName, label: string): void => {
    medallion(ctx, sign, x + 16, y + 16, 16);
    text(ctx, label.toUpperCase(), { x: x + 42, y: y + 4, width: 270, size: 18, weight: 700, fill: INK_MUTED, tracking: 0.06 });
  };
  if (data.seats) {
    half(48, 'assembly', data.seats.chamber ?? 'Seats');
    y += 44;
    y += seatBar(ctx, 48, y, 654, 3) + 10;
  }
  const events = data.timeline?.events ?? [];
  if (events.length && y < 900) {
    half(48, 'history', data.timeline?.title ?? 'History');
    y += 42;
    for (const event of events) {
      if (y > 950) break;
      text(ctx, String(event.year), { x: 48, y, width: 80, size: 20, weight: 700, mono: true });
      text(ctx, event.title, { x: 132, y, width: 570, size: 20 });
      y += 30;
    }
  }
  goldEdge(ctx, 8, 26);
}

/** One of the three directions, by number. */
function trumpsVariant(ctx: Ctx, variant: 1 | 2 | 3, side: 'front' | 'back'): void {
  const draw = { 1: [gaugesFront, gaugesBack], 2: [retroFront, retroBack], 3: [radarFront, radarBack] } as const;
  draw[variant][side === 'front' ? 0 : 1](ctx);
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
    arcaneFoot(ctx, frame, ctx.continentName ?? '');
    badge(ctx, 648, 96, 26, true);
    text(ctx, displayName(data), { x: 84, y: 70, width: 520, size: 38, minSize: 24, weight: 700, serif: true });
    y = 140;
    bottom = 950;
  } else if (style === 'holo') {
    holoChrome(ctx);
    plate(ctx, 38, 36, 674, 976, 18);
    text(ctx, 'card.eurth.org', { x: 394, y: 977, width: 300, size: 16, fill: INK_MUTED, align: 'end' });
    badge(ctx, 668, 84, 28);
    text(ctx, displayName(data), { x: 60, y: 60, width: 560, size: 38, minSize: 24, weight: 700 });
    y = 126;
    bottom = 958;
  } else {
    trumpsChrome(ctx);
    text(ctx, 'card.eurth.org', { x: 44, y: 990, width: 662, size: 16, fill: INK_MUTED, align: 'end' });
    y = 148;
    bottom = 964;
  }

  const heading = (label: string, sign: IconName): void => {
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
    // The largest parties beside the chart: a swatch and the seat count, the name in words.
    let ly = y;
    for (const [index, group] of chart.groups.slice(0, 5).entries()) {
      ctx.parts.push(`<rect x="${x0 + width + 24}" y="${n(ly + 7)}" width="20" height="20" rx="3" fill="${escape(fills[index] ?? INK_MUTED)}" stroke="${INK}" stroke-width="1"/>`);
      text(ctx, `${group.name} ${group.seats}`, { x: x0 + width + 54, y: ly, width: 630 - width - 54, size: 20, minSize: 15, serif });
      ly += 34;
    }
    y += Math.max(width * chart.aspect, ly - y) + 8;
    y += text(ctx, seatCaption(data.seats, chart), { x: 60, y, width: 630, size: 19, fill: INK_MUTED, serif }) + 14;
  }

  if (data.timeline?.events.length && y < bottom - 160) {
    heading((data.timeline.title ?? 'History').toUpperCase(), 'history');
    for (const event of data.timeline.events) {
      if (y > bottom - 120) break;
      text(ctx, String(event.year), { x: 60, y, width: 96, size: 22, weight: 700, mono: true });
      y += Math.max(30, text(ctx, event.title, { x: 164, y, width: 500, size: 22, maxLines: 2, serif })) + 4;
    }
    y += 10;
  }

  const rest = facts(data).filter((fact) => !ON_FRONT.includes(fact.id));
  if (rest.length && y < bottom - 80) {
    heading('FACTS', 'facts');
    for (const fact of rest) {
      if (y > bottom - 40) break;
      text(ctx, fact.label, { x: 60, y, width: 230, size: 21, fill: INK_MUTED, serif });
      y += Math.max(30, text(ctx, fact.value, { x: 300, y, width: 390, size: 21, weight: 700, maxLines: 2, serif })) + 4;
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
    data,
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
  if (options.style === 'trumps' && options.variant) trumpsVariant(ctx, options.variant, options.side);
  else if (options.side === 'back') back(ctx, options.style);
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
