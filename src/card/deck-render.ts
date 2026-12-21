// Drawing the game styles: a front and a back as SVG strings, 750 x 1050 (a playing card's
// 63 x 88 mm at 300 dpi). Every piece of text is escaped; the flag and arms go in as images by
// data address, never as markup, exactly as the fact card does it.
//
// Colour rules, so any continent colour keeps the text readable (WCAG AAA):
//   - the continent colour only ever fills frames, ribbons, pips and rules, never behind text;
//   - every word sits in ink on a pale panel, or in white on the near-black frame;
//   - the flag and arms sit on plain white, so the tint never changes their colours.

import {
  CONTINENTS,
  NO_CONTINENT_COLOUR,
  arcaneStats,
  holoStats,
  trumpRows,
  type ContinentId,
  type StyleId,
} from './deck.ts';
import { facts, type FactId } from './facts.ts';
import { complete, displayName, type CardData, type Picture } from './model.ts';
import { dataAddress, escape, mix } from './render.ts';
import { seatCaption, seatChart } from './seats.ts';
import { estimate, fit, type Measure } from './text.ts';

export const DECK_WIDTH = 750;
export const DECK_HEIGHT = 1050;

export interface DeckOptions {
  style: StyleId;
  continent?: ContinentId;
  side: 'front' | 'back';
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
  fill?: string;
  align?: 'start' | 'middle' | 'end';
  lineHeight?: number;
}

/** Text fitted to its width, top at y. Returns the height it took. */
function text(ctx: Ctx, value: string, spec: TextSpec): number {
  if (!value) return 0;
  const weight = spec.weight ?? 400;
  const fitted = fit(value, {
    width: spec.width,
    size: spec.size,
    minSize: spec.minSize ?? spec.size,
    maxLines: spec.maxLines ?? 1,
    weight,
    mono: spec.mono,
    measure: ctx.measure,
  });
  const lineHeight = (spec.lineHeight ?? 1.25) * fitted.size;
  const align = spec.align ?? 'start';
  const x = align === 'start' ? spec.x : align === 'middle' ? spec.x + spec.width / 2 : spec.x + spec.width;
  const attributes = [
    `font-family="${escape(spec.mono ? ctx.mono : ctx.sans)}"`,
    `font-size="${n(fitted.size)}"`,
    `font-weight="${weight}"`,
    `fill="${spec.fill ?? INK}"`,
    align === 'start' ? '' : `text-anchor="${align}"`,
    spec.italic ? 'font-style="italic"' : '',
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
function pictureWindow(ctx: Ctx, x: number, y: number, w: number, h: number, border: string): void {
  ctx.parts.push(rect(x, y, w, h, WHITE, `stroke="${border}" stroke-width="6" rx="6"`));
  const pad = 28;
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
    text(ctx, 'No flag or arms yet', { x, y: y + h / 2 - 18, width: w, size: 28, fill: INK_MUTED, align: 'middle' });
  }
}

/** The continent badge: two letters on white, ringed in the continent's colour. */
function badge(ctx: Ctx, cx: number, cy: number, r: number): void {
  if (!ctx.badge) return;
  ctx.parts.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${WHITE}" stroke="${ctx.edge}" stroke-width="${n(r * 0.22)}"/>`);
  text(ctx, ctx.badge, { x: cx - r, y: cy - r * 0.62, width: r * 2, size: r * 0.9, weight: 700, align: 'middle', lineHeight: 1.4 });
}

/** A complete nation: two gold lines just inside the edge, told by their shape as well. */
function goldEdge(ctx: Ctx, inset: number, radius: number): void {
  if (!complete(ctx.data)) return;
  ctx.parts.push(
    `<rect x="${inset}" y="${inset}" width="${DECK_WIDTH - inset * 2}" height="${DECK_HEIGHT - inset * 2}" rx="${radius}" fill="none" stroke="${ctx.gold}" stroke-width="5"/>`,
    `<rect x="${inset + 9}" y="${inset + 9}" width="${DECK_WIDTH - (inset + 9) * 2}" height="${DECK_HEIGHT - (inset + 9) * 2}" rx="${Math.max(0, radius - 9)}" fill="none" stroke="${ctx.gold}" stroke-width="2"/>`,
  );
}

// ---------------------------------------------------------------------------------------------
// Fronts.

function holoFront(ctx: Ctx): void {
  const stats = holoStats(ctx.data);
  const { tint } = ctx;
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, tint, 'rx="36"'),
    rect(22, 22, DECK_WIDTH - 44, DECK_HEIGHT - 44, ctx.panel, `rx="18" stroke="${ctx.edge}" stroke-width="3"`),
  );
  // Name, life points and badge.
  const right = 698;
  const badgeR = 30;
  badge(ctx, right - badgeR, 76, badgeR);
  const hpText = stats.hp === undefined ? '' : `${stats.hp} HP`;
  const hpWidth = hpText ? ctx.measure(hpText, { size: 34, weight: 700 }) : 0;
  if (hpText) text(ctx, hpText, { x: right - badgeR * 2 - 14 - hpWidth - 4, y: 54, width: hpWidth + 4, size: 34, weight: 700, align: 'end' });
  text(ctx, displayName(ctx.data), { x: 52, y: 48, width: right - badgeR * 2 - 40 - hpWidth - 52, size: 44, minSize: 26, weight: 700 });

  pictureWindow(ctx, 46, 116, 658, 340, ctx.edge);

  // The ribbon under the picture.
  const ribbon = [ctx.data.government, ctx.continentName].filter(Boolean).join(' · ');
  ctx.parts.push(rect(86, 470, 578, 40, PAPER, `stroke="${ctx.edge}" stroke-width="3" rx="20"`));
  text(ctx, ribbon || 'A nation of Eurth', { x: 106, y: 474, width: 538, size: 21, italic: true, fill: INK_MUTED, align: 'middle' });

  let y = 530;
  if (stats.ability) {
    ctx.parts.push(rect(52, y + 4, 128, 36, tint, 'rx="8"'), rect(56, y + 8, 120, 28, WHITE, 'rx="5"'));
    text(ctx, 'Ability', { x: 56, y: y + 6, width: 120, size: 20, weight: 700, align: 'middle' });
    text(ctx, stats.ability.name, { x: 196, y, width: 500, size: 32, weight: 700 });
    text(ctx, stats.ability.reason, { x: 52, y: y + 46, width: 646, size: 22, fill: INK_MUTED });
    y += 92;
  }
  for (const move of stats.moves.slice(0, 2)) {
    ctx.parts.push(`<line x1="52" y1="${y}" x2="698" y2="${y}" stroke="${ctx.edge}" stroke-width="2"/>`);
    text(ctx, move.name, { x: 52, y: y + 14, width: 470, size: 34, weight: 700 });
    text(ctx, move.detail, { x: 52, y: y + 60, width: 470, size: 22, fill: INK_MUTED });
    text(ctx, String(move.damage), { x: 540, y: y + 22, width: 158, size: 54, weight: 700, align: 'end' });
    y += 106;
  }
  // Three figures along the foot.
  const footY = 866;
  const cells = stats.foot.slice(0, 3);
  if (cells.length) ctx.parts.push(`<line x1="52" y1="${footY}" x2="698" y2="${footY}" stroke="${ctx.edge}" stroke-width="2"/>`);
  const cellW = 646 / 3;
  cells.forEach((cell, index) => {
    const x = 52 + cellW * index;
    text(ctx, cell.label, { x, y: footY + 10, width: cellW - 10, size: 18, fill: INK_MUTED, align: 'middle' });
    text(ctx, cell.value, { x, y: footY + 36, width: cellW - 10, size: 22, minSize: 16, weight: 700, align: 'middle' });
  });
  // The motto as the line at the bottom, and the site.
  if (ctx.data.motto) text(ctx, `“${ctx.data.motto}”`, { x: 52, y: 940, width: 646, size: 21, minSize: 16, maxLines: 2, italic: true, fill: INK_MUTED });
  text(ctx, 'card.eurth.org', { x: 52, y: 990, width: 646, size: 16, fill: INK_MUTED, align: 'end' });
  goldEdge(ctx, 8, 30);
}

function arcaneFront(ctx: Ctx): void {
  const stats = arcaneStats(ctx.data);
  const rated = stats.power !== undefined || stats.toughness !== undefined;
  const { tint } = ctx;
  const parchment = ctx.panel;
  ctx.parts.push(
    rect(0, 0, DECK_WIDTH, DECK_HEIGHT, FRAME_DARK, 'rx="34"'),
    // A pale hairline keeps the band apart from the dark frame, whatever the continent (Alharu's is black).
    rect(26, 26, DECK_WIDTH - 52, DECK_HEIGHT - 84, tint, `rx="14" stroke="${PAPER}" stroke-width="2"`),
    rect(40, 40, DECK_WIDTH - 80, DECK_HEIGHT - 112, mix(tint, FRAME_DARK, 0.25), `rx="8" stroke="${FRAME_DARK}" stroke-width="2"`),
  );
  // The arrangement is Card's own: the continent badge sits in the title bar, the cost is a
  // row of pips at the head of the line under the picture, and power and toughness are two
  // labelled cells across the foot of the text panel.
  ctx.parts.push(rect(52, 52, 646, 70, parchment, `stroke="${FRAME_DARK}" stroke-width="3" rx="35"`));
  badge(ctx, 662, 87, 24);
  text(ctx, displayName(ctx.data), { x: 80, y: 64, width: ctx.badge ? 540 : 590, size: 38, minSize: 24, weight: 700 });

  pictureWindow(ctx, 62, 134, 626, 390, FRAME_DARK);

  // The line under the picture: the cost in pips, then what kind of nation it is.
  ctx.parts.push(rect(52, 536, 646, 62, parchment, `stroke="${FRAME_DARK}" stroke-width="3" rx="31"`));
  const pips = stats.cost ?? 0;
  const pipR = 13;
  const pipsW = pips ? pips * (pipR * 2 + 6) + 8 : 0;
  for (let index = 0; index < pips; index++) {
    const cx = 80 + pipR + index * (pipR * 2 + 6);
    ctx.parts.push(`<circle cx="${cx}" cy="567" r="${pipR}" fill="${tint}" stroke="${FRAME_DARK}" stroke-width="3"/>`);
  }
  text(ctx, stats.typeLine, { x: 80 + pipsW, y: 548, width: 590 - pipsW, size: 26, minSize: 18, weight: 700 });

  // Rules text: keywords, then the motto as flavour text.
  ctx.parts.push(rect(62, 610, 626, 300, parchment, `stroke="${FRAME_DARK}" stroke-width="3" rx="6"`));
  let y = 628;
  for (const keyword of stats.keywords) {
    text(ctx, keyword.name, { x: 86, y, width: 578, size: 28, weight: 700 });
    y += 36;
    y += text(ctx, `(${keyword.reason}.)`, { x: 86, y, width: 578, size: 21, italic: true, fill: INK_MUTED, maxLines: 2 }) + 12;
  }
  if (!stats.keywords.length) {
    y += text(ctx, 'A nation of few extremes: no keyword yet.', { x: 86, y, width: 578, size: 22, italic: true, fill: INK_MUTED }) + 12;
  }
  if (ctx.data.motto) {
    ctx.parts.push(`<line x1="120" y1="${y + 6}" x2="630" y2="${y + 6}" stroke="${INK_MUTED}" stroke-width="1"/>`);
    text(ctx, ctx.data.motto, { x: 86, y: y + 18, width: 578, size: 23, minSize: 17, maxLines: Math.max(1, Math.floor(((rated ? 826 : 892) - y - 18) / 29)), italic: true });
  }

  // Power and toughness, each named, out of ten.
  if (rated) {
    const cell = (x: number, label: string, value: number | undefined): void => {
      ctx.parts.push(rect(x, 838, 280, 56, WHITE, `stroke="${FRAME_DARK}" stroke-width="3" rx="10"`));
      text(ctx, label, { x: x + 18, y: 852, width: 170, size: 21, fill: INK_MUTED });
      text(ctx, value === undefined ? '—' : `${value} of 10`, { x: x + 130, y: 846, width: 134, size: 30, weight: 700, align: 'end' });
    };
    cell(86, 'Power', stats.power);
    cell(384, 'Toughness', stats.toughness);
  }
  // White on the near-black frame.
  text(ctx, 'card.eurth.org', { x: 52, y: 1000, width: 400, size: 17, fill: WHITE });
  if (ctx.continentName) text(ctx, ctx.continentName, { x: 400, y: 1000, width: 298, size: 17, fill: WHITE, align: 'end' });
  goldEdge(ctx, 6, 30);
}

function trumpsFront(ctx: Ctx): void {
  const { tint } = ctx;
  ctx.parts.push(rect(0, 0, DECK_WIDTH, DECK_HEIGHT, tint, 'rx="30"'), rect(22, 22, DECK_WIDTH - 44, DECK_HEIGHT - 44, WHITE, `rx="14" stroke="${ctx.edge}" stroke-width="3"`));
  // Header: the badge large in the corner, as the deck's group code.
  ctx.parts.push(rect(22, 22, DECK_WIDTH - 44, 112, ctx.panel, 'rx="14"'));
  if (ctx.badge) {
    ctx.parts.push(rect(600, 38, 110, 80, WHITE, `stroke="${ctx.edge}" stroke-width="6" rx="8"`));
    text(ctx, ctx.badge, { x: 600, y: 48, width: 110, size: 46, weight: 700, align: 'middle' });
  }
  text(ctx, displayName(ctx.data), { x: 48, y: 44, width: ctx.badge ? 536 : 654, size: 44, minSize: 26, weight: 700 });
  text(ctx, ctx.continentName ?? '', { x: 48, y: 96, width: 536, size: 20, fill: INK_MUTED });

  pictureWindow(ctx, 46, 152, 658, 320, ctx.edge);

  // The six numbers.
  const rows = trumpRows(ctx.data);
  const top = 494;
  const rowH = 80;
  rows.forEach((row, index) => {
    const y = top + index * rowH;
    if (index % 2 === 0) ctx.parts.push(rect(46, y, 658, rowH, ctx.stripe, 'rx="6"'));
    text(ctx, row.label, { x: 70, y: y + 18, width: 330, size: 30 });
    text(ctx, row.value, { x: 400, y: y + 16, width: 280, size: 34, minSize: 22, weight: 700, align: 'end' });
  });
  text(ctx, 'card.eurth.org', { x: 46, y: 990, width: 658, size: 16, fill: INK_MUTED, align: 'end' });
  goldEdge(ctx, 8, 26);
}

// ---------------------------------------------------------------------------------------------
// The back: the same plan for every style, in the style's frame. Seats, history, then the
// facts the front has no room for.

/** The facts the fronts already carry as power stats. */
const ON_FRONT: readonly FactId[] = ['population', 'gdp', 'area', 'forces', 'lifeExpectancy', 'gdpPerPerson', 'density', 'gdpGrowth'];

function back(ctx: Ctx, style: StyleId): void {
  const { tint, data } = ctx;
  if (style === 'arcane') {
    ctx.parts.push(
      rect(0, 0, DECK_WIDTH, DECK_HEIGHT, FRAME_DARK, 'rx="34"'),
      rect(26, 26, DECK_WIDTH - 52, DECK_HEIGHT - 84, tint, `rx="14" stroke="${PAPER}" stroke-width="2"`),
      rect(40, 40, DECK_WIDTH - 80, DECK_HEIGHT - 112, ctx.panel, `rx="8" stroke="${FRAME_DARK}" stroke-width="2"`),
    );
    text(ctx, 'card.eurth.org', { x: 52, y: 1000, width: 400, size: 17, fill: WHITE });
  } else {
    ctx.parts.push(
      rect(0, 0, DECK_WIDTH, DECK_HEIGHT, tint, `rx="${style === 'holo' ? 36 : 30}"`),
      rect(22, 22, DECK_WIDTH - 44, DECK_HEIGHT - 44, style === 'holo' ? ctx.panel : WHITE, `rx="16" stroke="${ctx.edge}" stroke-width="3"`),
    );
    text(ctx, 'card.eurth.org', { x: 52, y: 990, width: 646, size: 16, fill: INK_MUTED, align: 'end' });
  }
  const bottom = style === 'arcane' ? 920 : 960;

  badge(ctx, 668, 86, 30);
  text(ctx, displayName(data), { x: 60, y: 58, width: 560, size: 38, minSize: 24, weight: 700 });
  let y = 124;
  const heading = (label: string): void => {
    ctx.parts.push(`<line x1="60" y1="${y}" x2="690" y2="${y}" stroke="${ctx.edge}" stroke-width="3"/>`);
    text(ctx, label, { x: 60, y: y + 10, width: 630, size: 20, weight: 700, fill: INK_MUTED });
    y += 46;
  };

  if (data.seats) {
    const chart = seatChart(data.seats);
    heading((data.seats.chamber ?? 'Seats').toUpperCase());
    const width = Math.min(440, 210 / chart.aspect);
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
      text(ctx, `${group.name} ${group.seats}`, { x: x0 + width + 54, y: ly, width: 630 - width - 54, size: 20 });
      ly += 34;
    }
    y += Math.max(width * chart.aspect, ly - y) + 8;
    y += text(ctx, seatCaption(data.seats, chart), { x: 60, y, width: 630, size: 19, fill: INK_MUTED }) + 14;
  }

  if (data.timeline?.events.length && y < bottom - 160) {
    heading((data.timeline.title ?? 'History').toUpperCase());
    for (const event of data.timeline.events) {
      if (y > bottom - 120) break;
      text(ctx, String(event.year), { x: 60, y, width: 96, size: 22, weight: 700, mono: true });
      y += Math.max(30, text(ctx, event.title, { x: 164, y, width: 500, size: 22, maxLines: 2 })) + 4;
    }
    y += 10;
  }

  const rest = facts(data).filter((fact) => !ON_FRONT.includes(fact.id));
  if (rest.length && y < bottom - 80) {
    heading('FACTS');
    for (const fact of rest) {
      if (y > bottom - 40) break;
      text(ctx, fact.label, { x: 60, y, width: 230, size: 21, fill: INK_MUTED });
      y += Math.max(30, text(ctx, fact.value, { x: 300, y, width: 390, size: 21, weight: 700, maxLines: 2 })) + 4;
    }
  }

  if (!data.seats && !data.timeline && !rest.length) {
    text(ctx, 'The back fills from the profile: seats, history and the other facts.', { x: 60, y: y + 20, width: 600, size: 24, maxLines: 3, fill: INK_MUTED });
  }
  goldEdge(ctx, style === 'arcane' ? 6 : 8, 30);
}

/** One side of a game card as an SVG document. */
export function renderDeck(data: CardData, options: DeckOptions): DeckCard {
  const continent = CONTINENTS.find((entry) => entry.id === options.continent);
  const palette = paletteOf(continent?.colour ?? NO_CONTINENT_COLOUR);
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
    parts: [],
    placed: [],
  };
  const name = displayName(data);
  const label = `${name}, ${options.side} of a ${options.style} card${continent ? `, ${continent.name}` : ''}`;
  if (options.side === 'back') back(ctx, options.style);
  else if (options.style === 'holo') holoFront(ctx);
  else if (options.style === 'arcane') arcaneFront(ctx);
  else trumpsFront(ctx);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${DECK_WIDTH}" height="${DECK_HEIGHT}" viewBox="0 0 ${DECK_WIDTH} ${DECK_HEIGHT}" role="img" aria-label="${escape(label)}">`,
    ...ctx.parts,
    '</svg>',
  ].join('');
  return { svg, pictures: ctx.placed, width: DECK_WIDTH, height: DECK_HEIGHT };
}
