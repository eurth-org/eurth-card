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
function pictureWindow(ctx: Ctx, x: number, y: number, w: number, h: number, border: string, thick = 4, serif = false): void {
  ctx.parts.push(rect(x, y, w, h, WHITE, `stroke="${border}" stroke-width="${thick}" rx="6"`));
  const pad = 26;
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
const inFrame = (x: number, y: number): boolean => x < 76 || x > 674 || y < 62 || y > 930 || (y > 116 && y < 140) || (y > 518 && y < 544) || (y > 594 && y < 618);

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

/** A parchment panel: lighter at the top, with a dark outline and a pale line inside it. */
function parchment(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number): void {
  ctx.parts.push(
    rect(x, y, w, h, 'url(#parchment)', `rx="${radius}" stroke="${FRAME_DARK}" stroke-width="3"`),
    `<rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="${Math.max(0, radius - 4)}" fill="none" stroke="${WHITE}" stroke-opacity="0.7" stroke-width="1.5"/>`,
  );
}

/** The dark border, the patterned frame and what the panels are filled with. */
function arcaneChrome(ctx: Ctx): void {
  const { tint, panel } = ctx;
  gradient(ctx, 'parchment', [
    [0, mix(panel, WHITE, 0.55)],
    [1, panel],
  ], true);
  ctx.defs.push(
    '<clipPath id="inside"><rect x="24" y="24" width="702" height="976" rx="16"/></clipPath>',
    `<radialGradient id="shade" cx="0.5" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.4"/></radialGradient>`,
  );
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, FRAME_DARK, 'rx="34"'),
    // A pale hairline keeps the frame apart from the border, whatever the continent (Alharu's is black).
    rect(24, 24, 702, 976, tint, `rx="16" stroke="${PAPER}" stroke-width="2"`),
    `<g clip-path="url(#inside)">${naturalPattern(tint, ctx.seed)}<rect x="24" y="24" width="702" height="976" fill="url(#shade)"/></g>`,
  );
}

function arcaneFront(ctx: Ctx): void {
  const stats = arcaneStats(ctx.data);
  const rated = stats.power !== undefined || stats.toughness !== undefined;
  const { tint } = ctx;
  arcaneChrome(ctx);

  // The arrangement is Card's own: the continent badge sits in the title bar, the cost is a
  // row of pips at the head of the line under the picture, and power and toughness are two
  // named cells across the foot of the text.
  parchment(ctx, 46, 46, 658, 74, 14);
  badge(ctx, 664, 83, 23, true);
  text(ctx, displayName(ctx.data), { x: 70, y: 58, width: ctx.badge ? 556 : 610, size: 40, minSize: 24, weight: 700, serif: true });

  pictureWindow(ctx, 58, 134, 634, 388, FRAME_DARK, 4, true);
  ctx.parts.push(`<rect x="64" y="140" width="622" height="376" rx="3" fill="none" stroke="${ctx.edge}" stroke-width="1.5"/>`);

  // The line under the picture: the cost in pips, then what kind of nation it is.
  parchment(ctx, 46, 536, 658, 62, 14);
  const pips = stats.cost ?? 0;
  const pipR = 13;
  const pipsW = pips ? pips * (pipR * 2 + 6) + 8 : 0;
  for (let index = 0; index < pips; index++) {
    const cx = 70 + pipR + index * (pipR * 2 + 6);
    ctx.parts.push(
      `<circle cx="${cx}" cy="567" r="${pipR}" fill="${tint}" stroke="${FRAME_DARK}" stroke-width="3"/>`,
      `<ellipse cx="${cx - 3}" cy="562" rx="6" ry="3.4" fill="${WHITE}" opacity="0.5"/>`,
    );
  }
  text(ctx, stats.typeLine, { x: 70 + pipsW, y: 548, width: 612 - pipsW, size: 27, minSize: 18, weight: 700, serif: true });

  // The text: keywords, each with its reason, then the motto as flavour text.
  parchment(ctx, 58, 612, 634, 302, 6);
  let y = 630;
  for (const keyword of stats.keywords) {
    text(ctx, keyword.name, { x: 84, y, width: 582, size: 29, weight: 700, serif: true });
    y += 38;
    y += text(ctx, `(${keyword.reason}.)`, { x: 84, y, width: 582, size: 22, italic: true, fill: INK_MUTED, maxLines: 2, serif: true }) + 10;
  }
  if (!stats.keywords.length) {
    y += text(ctx, 'A nation of few extremes: no keyword yet.', { x: 84, y, width: 582, size: 23, italic: true, fill: INK_MUTED, serif: true }) + 10;
  }
  if (ctx.data.motto) {
    // A small flourish between the rules and the flavour text: a rule with a diamond on it.
    ctx.parts.push(
      `<line x1="150" y1="${n(y + 10)}" x2="600" y2="${n(y + 10)}" stroke="${INK_MUTED}" stroke-width="1"/>`,
      `<path d="M375 ${n(y + 4)}l7 6-7 6-7-6z" fill="${INK_MUTED}"/>`,
    );
    text(ctx, `“${ctx.data.motto}”`, { x: 84, y: y + 24, width: 582, size: 24, minSize: 17, maxLines: Math.max(1, Math.floor(((rated ? 826 : 896) - y - 24) / 31)), italic: true, serif: true });
  }

  // Power and toughness, each named, out of ten.
  if (rated) {
    const cell = (x: number, label: string, value: number | undefined): void => {
      ctx.parts.push(rect(x, 842, 284, 56, WHITE, `stroke="${FRAME_DARK}" stroke-width="3" rx="10"`));
      text(ctx, label, { x: x + 18, y: 855, width: 150, size: 22, fill: INK_MUTED, serif: true });
      text(ctx, value === undefined ? '—' : `${value} of 10`, { x: x + 130, y: 850, width: 138, size: 30, weight: 700, align: 'end', serif: true });
    };
    cell(84, 'Power', stats.power);
    cell(382, 'Toughness', stats.toughness);
  }
  // White on the near-black border.
  text(ctx, 'card.eurth.org', { x: 40, y: 1012, width: 300, size: 17, fill: WHITE, serif: true });
  text(ctx, [ctx.continentName, collected(ctx.data)].filter(Boolean).join(' · '), { x: 350, y: 1012, width: 360, size: 17, fill: WHITE, align: 'end', serif: true });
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

function back(ctx: Ctx, style: StyleId): void {
  const { edge, data } = ctx;
  const serif = style === 'arcane';
  let y: number;
  let bottom: number;
  if (style === 'arcane') {
    arcaneChrome(ctx);
    parchment(ctx, 46, 46, 658, 940, 10);
    text(ctx, 'card.eurth.org', { x: 40, y: 1012, width: 300, size: 17, fill: WHITE, serif: true });
    if (ctx.continentName) text(ctx, ctx.continentName, { x: 350, y: 1012, width: 360, size: 17, fill: WHITE, align: 'end', serif: true });
    badge(ctx, 660, 92, 26, true);
    text(ctx, displayName(data), { x: 70, y: 66, width: 540, size: 38, minSize: 24, weight: 700, serif: true });
    y = 132;
    bottom = 960;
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

  const heading = (label: string): void => {
    ctx.parts.push(`<line x1="60" y1="${n(y)}" x2="690" y2="${n(y)}" stroke="${edge}" stroke-width="3"/>`);
    text(ctx, label, { x: 60, y: y + 10, width: 630, size: 20, weight: 700, fill: INK_MUTED, serif, tracking: 0.06 });
    y += 46;
  };

  if (data.seats) {
    const chart = seatChart(data.seats);
    heading((data.seats.chamber ?? 'Seats').toUpperCase());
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
    heading((data.timeline.title ?? 'History').toUpperCase());
    for (const event of data.timeline.events) {
      if (y > bottom - 120) break;
      text(ctx, String(event.year), { x: 60, y, width: 96, size: 22, weight: 700, mono: true });
      y += Math.max(30, text(ctx, event.title, { x: 164, y, width: 500, size: 22, maxLines: 2, serif })) + 4;
    }
    y += 10;
  }

  const rest = facts(data).filter((fact) => !ON_FRONT.includes(fact.id));
  if (rest.length && y < bottom - 80) {
    heading('FACTS');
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
