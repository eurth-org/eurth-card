// What a game card arrives in, as a picture: a sleeve for the foil style, a booster for the spell
// style, a box for the numbers style. Each is drawn here as one SVG, 750 x 1050 like the card it
// hides, in the continent's colour (Eurth's own blue when there is none).
//
// The Eurth yurt is on all three, set into a medallion: an enamel disc in eurth-blue with a gold
// rim, and the nation's name around it like the legend of a coin. The yurt itself is the suite's
// own file, handed in and placed as it is; nothing here redraws it.
//
// A wrapper is part of the tool, not of the card: no download carries it. The only words a
// profile brings are the nation's name, escaped.
import { CONTINENTS, type ContinentId, type StyleId } from './deck.ts';
import { ICONS } from './deck-render.ts';
import { escape, mix } from './render.ts';

export const WRAPPER_WIDTH = 750;
export const WRAPPER_HEIGHT = 1050;
/** Eurth's own blue, which never changes: the medallion's enamel, and the wrapper of a nation without a continent. */
export const EURTH_BLUE = '#2698d4';

export interface WrapperOptions {
  style: StyleId;
  /** The nation's continent, for the wrapper's colour. */
  continent?: ContinentId | undefined;
  /** The nation's name, for the medallion's legend. */
  name: string;
  /** The Eurth yurt: the whole of `@eurth/style/assets/eurth-yurt.svg`, as it is. */
  yurt: string;
}

const INK = '#16181d';
const WHITE = '#ffffff';
const NIGHT = '#0b1220';
const CX = WRAPPER_WIDTH / 2;
const CY = WRAPPER_HEIGHT / 2;
const SANS = "'Arial Black','Arial Bold','Helvetica Neue',Arial,sans-serif";
const SERIF = "'Palatino Linotype',Palatino,'Book Antiqua','URW Palladio L',Georgia,'Times New Roman',serif";

const n = (value: number): string => String(Math.round(value * 10) / 10);
const at = (cx: number, cy: number, r: number, degrees: number): [number, number] => [cx + r * Math.cos((degrees * Math.PI) / 180), cy + r * Math.sin((degrees * Math.PI) / 180)];

/** A small number from a name, so that each nation's wrapper differs a little, and always the same way. */
function seedOf(name: string): number {
  let seed = 7;
  for (const letter of name) seed = (seed * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  return seed;
}

/** A four-pointed glint. */
const glint = (cx: number, cy: number, r: number, fill = WHITE, opacity = 0.9): string =>
  `<path d="M${n(cx)} ${n(cy - r)}Q${n(cx)} ${n(cy)} ${n(cx + r)} ${n(cy)}Q${n(cx)} ${n(cy)} ${n(cx)} ${n(cy + r)}Q${n(cx)} ${n(cy)} ${n(cx - r)} ${n(cy)}Q${n(cx)} ${n(cy)} ${n(cx)} ${n(cy - r)}z" fill="${fill}" opacity="${opacity}"/>`;

/** What every wrapper's medallion is made of. */
const SHARED = `<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".3" stop-color="#e9bb45"/><stop offset=".62" stop-color="#9c6a16"/><stop offset="1" stop-color="#f6d977"/></linearGradient>
<linearGradient id="gold2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".4" stop-color="#d9a531"/><stop offset="1" stop-color="#8a5c10"/></linearGradient>
<radialGradient id="enamel" cx=".36" cy=".28" r=".9"><stop offset="0" stop-color="#7fd0f7"/><stop offset=".42" stop-color="${EURTH_BLUE}"/><stop offset="1" stop-color="#0c577f"/></radialGradient>
<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="soft" filterUnits="userSpaceOnUse" x="0" y="0" width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}"><feGaussianBlur stdDeviation="12"/></filter>`;

/** The name around the medallion: capitals, cut short only when no arc could hold it. */
function legend(name: string, radius: number, scale: number): { words: string; size: number; sweep: number } {
  const full = name.trim().toUpperCase() || 'A NATION OF EURTH';
  const wide = 0.8; // of the size, for one capital with its spacing
  const half = Math.PI * radius * 0.9;
  const size = Math.min(26 * scale, half / (full.length * wide));
  if (size >= 15 * scale) return { words: full, size, sweep: 172 };
  // A long name runs most of the way round.
  const most = 2 * Math.PI * radius * (320 / 360) * 0.96;
  const small = Math.max(11.5 * scale, Math.min(15 * scale, most / (full.length * wide)));
  const room = Math.floor(most / (small * wide));
  return { words: full.length > room ? `${full.slice(0, room - 1).trimEnd()}…` : full, size: small, sweep: 320 };
}

/**
 * The medallion: a gold rim, a dark band with the nation's name, and the yurt in white on
 * eurth-blue enamel under a gloss.
 */
function medallion(options: WrapperOptions, cx: number, cy: number, r: number): string {
  const scale = r / 170;
  const outer = r * 0.89;
  const inner = r * 0.6;
  const disc = inner - 7 * scale;
  const words = legend(options.name, inner + 14 * scale, scale);
  const baseline = inner + (outer - inner - words.size * 0.72) / 2;
  const [sx, sy] = at(cx, cy, baseline, -90 - words.sweep / 2);
  const [ex, ey] = at(cx, cy, baseline, -90 + words.sweep / 2);
  const box = disc * 1.74;
  const yurt = (dx: number, dy: number, colour: string, opacity: number): string =>
    `<svg x="${n(cx - box / 2 + dx)}" y="${n(cy - box / 2 + dy)}" width="${n(box)}" height="${n(box)}" viewBox="0 0 257.2 257.2" color="${colour}" opacity="${opacity}">${options.yurt}</svg>`;
  // Three small stars close the band under a short name.
  const stars = words.sweep < 200 ? [58, 90, 122].map((angle) => glint(...at(cx, cy, (inner + outer) / 2, angle), angle === 90 ? 9 * scale : 6 * scale, '#f6d977', 1)).join('') : '';
  return `<g>
<circle cx="${n(cx)}" cy="${n(cy + r * 0.1)}" r="${n(r * 1.02)}" fill="#000" opacity=".5" filter="url(#soft)"/>
<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="url(#gold)"/>
<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r - 5 * scale)}" fill="none" stroke="#fff7d6" stroke-opacity=".8" stroke-width="${n(2 * scale)}"/>
<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(outer)}" fill="#101c2c" stroke="#7a5210" stroke-width="${n(2 * scale)}"/>
<path id="legend" d="M${n(sx)} ${n(sy)}A${n(baseline)} ${n(baseline)} 0 ${words.sweep > 180 ? 1 : 0} 1 ${n(ex)} ${n(ey)}" fill="none"/>
<text font-family="${SANS}" font-weight="700" font-size="${n(words.size)}" letter-spacing="${n(words.size * 0.12)}" fill="${WHITE}" text-anchor="middle"><textPath href="#legend" startOffset="50%">${escape(words.words)}</textPath></text>
${stars}
<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(inner)}" fill="url(#gold2)"/>
<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(disc)}" fill="url(#enamel)"/>
<clipPath id="disc"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(disc)}"/></clipPath>
${yurt(0, 5 * scale, '#083b57', 0.55)}
${yurt(0, 0, WHITE, 1)}
<ellipse cx="${n(cx)}" cy="${n(cy - disc * 0.52)}" rx="${n(disc * 0.78)}" ry="${n(disc * 0.5)}" fill="url(#gloss)" clip-path="url(#disc)"/>
<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(disc)}" fill="none" stroke="#063049" stroke-opacity=".5" stroke-width="${n(2 * scale)}"/>
</g>`;
}

/** "EURTH" in heavy outlined capitals, its middle at x 375 and its foot at y. */
function wordmark(y: number, size: number, length: number, fill: string, rim: string, edge: string, family = SANS, weight = 900): string {
  const common = `x="${CX}" y="${y}" text-anchor="middle" font-family="${family}" font-weight="${weight}" font-size="${size}" textLength="${length}" lengthAdjust="spacingAndGlyphs"`;
  const outline = (colour: string, width: number, extra = ''): string => `<text ${common} fill="none" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round"${extra}>EURTH</text>`;
  return `${outline(edge, size * 0.2, ' transform="translate(0 9)" opacity=".55"')}${outline(edge, size * 0.19)}${outline(rim, size * 0.075)}<text ${common} fill="${fill}">EURTH</text>`;
}

/** One arm of the vortex, wound out from the middle. */
function arm(phase: number, turns: number, from: number, to: number): string {
  const steps = 56;
  let path = '';
  for (let step = 0; step <= steps; step++) {
    const part = step / steps;
    const angle = phase + turns * 2 * Math.PI * part;
    const radius = from + (to - from) * part ** 1.55;
    path += `${step ? 'L' : 'M'}${n(CX + radius * Math.cos(angle))} ${n(CY + radius * Math.sin(angle) * 1.34)}`;
  }
  return path;
}

/** The foil style's sleeve: a vortex in the continent's colour, the word at head and foot, the medallion in its eye. */
function sleeve(options: WrapperOptions, tint: string): string {
  const deep = mix(tint, NIGHT, 0.62);
  const phase = (seedOf(options.name) % 360) * (Math.PI / 180);
  const arms = (count: number, shift: number, turns: number, from: number, widths: readonly number[], colour: string, opacity: number): string =>
    Array.from({ length: count }, (_, index) => `<path d="${arm(phase + shift + (index * 2 * Math.PI) / count, turns, from, 780)}" stroke="${colour}" stroke-width="${widths[index % widths.length]}" stroke-opacity="${opacity}"/>`).join('');
  const glints = [
    [118, 330, 16],
    [640, 300, 11],
    [90, 720, 10],
    [662, 742, 17],
    [236, 842, 8],
    [520, 196, 8],
  ] as const;
  return `<defs>${SHARED}
<radialGradient id="field" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="${mix(tint, WHITE, 0.62)}"/><stop offset=".38" stop-color="${mix(tint, WHITE, 0.08)}"/><stop offset="1" stop-color="${mix(tint, NIGHT, 0.7)}"/></radialGradient>
<radialGradient id="eye" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".55" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="cream" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffe7a1"/></linearGradient>
<filter id="haze" filterUnits="userSpaceOnUse" x="0" y="0" width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}"><feGaussianBlur stdDeviation="15"/></filter>
<filter id="mist" filterUnits="userSpaceOnUse" x="0" y="0" width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="wisp" filterUnits="userSpaceOnUse" x="0" y="0" width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}"><feGaussianBlur stdDeviation="2"/></filter>
<clipPath id="inside"><rect x="36" y="36" width="678" height="978" rx="20"/></clipPath></defs>
<rect width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}" rx="38" fill="${deep}"/>
<rect x="12" y="12" width="726" height="1026" rx="28" fill="none" stroke="${mix(tint, WHITE, 0.45)}" stroke-opacity=".55" stroke-width="2.5"/>
<g clip-path="url(#inside)">
<rect x="36" y="36" width="678" height="978" fill="url(#field)"/>
<g fill="none" stroke-linecap="round" filter="url(#haze)">${arms(5, 0, 0.92, 70, [96, 70, 84], deep, 0.5)}</g>
<g fill="none" stroke-linecap="round" filter="url(#mist)">${arms(7, 0.4, 0.86, 60, [52, 28, 64, 22, 44, 34, 58], WHITE, 0.62)}</g>
<g fill="none" stroke-linecap="round" filter="url(#wisp)">${arms(11, 0.15, 1.08, 120, [4, 7, 3, 9, 5], WHITE, 0.7)}</g>
<ellipse cx="${CX}" cy="${CY}" rx="290" ry="300" fill="url(#eye)"/>
${glints.map(([x, y, r]) => glint(x, y, r)).join('')}
</g>
<rect x="36" y="36" width="678" height="978" rx="20" fill="none" stroke="${NIGHT}" stroke-opacity=".5" stroke-width="3"/>
<g transform="rotate(-3 ${CX} 190) translate(${CX} 220) skewX(-9) translate(${-CX} -220)">${wordmark(220, 144, 486, 'url(#cream)', '#e9bb45', deep)}</g>
<g transform="rotate(180 ${CX} ${CY})"><g transform="rotate(-3 ${CX} 190) translate(${CX} 220) skewX(-9) translate(${-CX} -220)">${wordmark(220, 144, 486, 'url(#cream)', '#e9bb45', deep)}</g></g>
${medallion(options, CX, CY, 176)}`;
}

/** The gems from left to right, with Europa in the middle (Stijn's order, 23 December 2026). */
export const GEM_ORDER: readonly ContinentId[] = ['AR', 'AL', 'AU', 'EU', 'MA', 'TH', 'AN'];

/** The spell style's booster: dark stone, an oval of bronze, the word in a book face, and a gem for each continent. */
function booster(options: WrapperOptions, tint: string): string {
  const stone = mix(tint, '#1c130c', 0.66);
  const my = 548;
  // Seven gems on an arc under the medallion, one for each continent. The nation's own is larger
  // and lit: told apart by its size and its halo, not by its colour alone.
  const gems = GEM_ORDER.map((id, index) => {
    const continent = CONTINENTS.find((entry) => entry.id === id) ?? CONTINENTS[0];
    const [x, y] = at(CX, my, 232, 144 - index * 18);
    const own = continent.id === options.continent;
    const r = own ? 23 : 14;
    const colour = continent.id === 'AL' ? '#30343c' : continent.colour;
    return `${own ? `<circle cx="${n(x)}" cy="${n(y)}" r="46" fill="url(#halo)"/>` : ''}<circle cx="${n(x)}" cy="${n(y)}" r="${r + 5}" fill="url(#gold)" stroke="#3a2608" stroke-width="1.5"/><circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${colour}" stroke="${INK}" stroke-width="1.5"/><circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="url(#facet)"/><ellipse cx="${n(x - r * 0.3)}" cy="${n(y - r * 0.38)}" rx="${n(r * 0.36)}" ry="${n(r * 0.22)}" fill="#fff" opacity=".8"/>`;
  }).join('');
  const corner = (flip: string): string =>
    `<g transform="${flip}" fill="none" stroke="url(#gold)" stroke-linecap="round"><path d="M62 190V96a34 34 0 0 1 34-34h94" stroke-width="5"/><path d="M82 168V112a30 30 0 0 1 30-30h56" stroke-width="2.5"/><path d="M62 214v26M214 62h26" stroke-width="5"/></g>`;
  const corners = ['', `translate(${WRAPPER_WIDTH} 0) scale(-1 1)`, `translate(0 ${WRAPPER_HEIGHT}) scale(1 -1)`, `translate(${WRAPPER_WIDTH} ${WRAPPER_HEIGHT}) scale(-1 -1)`].map(corner).join('');
  const rays = Array.from({ length: 36 }, (_, index) => {
    const [x, y] = at(CX, my, 420, index * 10);
    return `<path d="M${CX} ${my}L${n(x)} ${n(y)}" stroke="#fff" stroke-opacity="${index % 2 ? 0.1 : 0.05}" stroke-width="${index % 2 ? 5 : 12}"/>`;
  }).join('');
  return `<defs>${SHARED}
<filter id="grain" filterUnits="userSpaceOnUse" x="0" y="0" width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}"><feTurbulence type="fractalNoise" baseFrequency=".014 .02" numOctaves="4" seed="${seedOf(options.name) % 90}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .88  0 0 0 0 .7  1.6 1.6 1.6 0 -2.15"/></filter>
<radialGradient id="shade" cx=".5" cy=".5" r=".72"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient>
<radialGradient id="well" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="${mix(tint, WHITE, 0.3)}"/><stop offset=".5" stop-color="${mix(tint, NIGHT, 0.35)}"/><stop offset="1" stop-color="${mix(tint, '#05070c', 0.82)}"/></radialGradient>
<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<radialGradient id="facet" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
<clipPath id="inside"><rect x="30" y="30" width="690" height="990" rx="22"/></clipPath>
<clipPath id="oval"><ellipse cx="${CX}" cy="${CY}" rx="282" ry="402"/></clipPath></defs>
<rect width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}" rx="38" fill="#15110d"/>
<g clip-path="url(#inside)">
<rect x="30" y="30" width="690" height="990" fill="${stone}"/>
<rect x="30" y="30" width="690" height="990" filter="url(#grain)" opacity=".5"/>
<rect x="30" y="30" width="690" height="990" fill="url(#shade)"/>
</g>
<rect x="30" y="30" width="690" height="990" rx="22" fill="none" stroke="url(#gold)" stroke-width="3"/>
<rect x="42" y="42" width="666" height="966" rx="14" fill="none" stroke="url(#gold)" stroke-opacity=".55" stroke-width="1.5"/>
${corners}
<ellipse cx="${CX}" cy="${CY}" rx="306" ry="426" fill="#120d09" stroke="url(#gold)" stroke-width="4"/>
<ellipse cx="${CX}" cy="${CY}" rx="294" ry="414" fill="none" stroke="url(#gold2)" stroke-width="12"/>
<g clip-path="url(#oval)"><rect x="80" y="110" width="590" height="830" fill="url(#well)"/>${rays}</g>
<ellipse cx="${CX}" cy="${CY}" rx="282" ry="402" fill="none" stroke="#120d09" stroke-width="3"/>
${wordmark(318, 104, 372, 'url(#gold)', '#fff3c4', '#120d09', SERIF, 700)}
<path d="M250 346h250" stroke="url(#gold)" stroke-width="2.5"/>${glint(CX, 346, 12, '#f6d977', 1)}
${medallion(options, CX, my, 150)}
${gems}
<text x="${CX}" y="872" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="27" fill="#f3e7c4">A nation of the wurld</text>`;
}

/** The numbers style's box: a slanted band like the card's own, a sunburst, a burst seal and the six signs. */
function box(options: WrapperOptions, tint: string): string {
  const my = 560;
  const light = mix(tint, WHITE, 0.2);
  const dark = mix(tint, INK, 0.28);
  const rays = Array.from({ length: 18 }, (_, index) => {
    const [ax, ay] = at(CX, my, 1100, index * 20 - 4);
    const [bx, by] = at(CX, my, 1100, index * 20 + 6);
    return `<path d="M${CX} ${my}L${n(ax)} ${n(ay)}L${n(bx)} ${n(by)}z" fill="${light}"/>`;
  }).join('');
  const burst = Array.from({ length: 40 }, (_, index) => at(CX, my, index % 2 ? 196 : 222, index * 9).map(n).join(',')).join(' ');
  const signs = (['people', 'land', 'coin', 'growth', 'swords', 'heart'] as const)
    .map((sign, index) => {
      const x = 110 + index * 106;
      return `<circle cx="${x}" cy="884" r="40" fill="${WHITE}" stroke="${INK}" stroke-width="4"/><g transform="translate(${x - 23} 861) scale(1.917)" fill="${INK}" font-family="${SANS}">${ICONS[sign]}</g>`;
    })
    .join('');
  return `<defs>${SHARED}
<linearGradient id="sides" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset=".07" stop-color="#000" stop-opacity="0"/><stop offset=".93" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient>
<linearGradient id="lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34363d"/><stop offset="1" stop-color="#15161a"/></linearGradient>
<clipPath id="face"><rect x="20" y="20" width="710" height="1010" rx="18"/></clipPath></defs>
<rect width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}" rx="30" fill="${INK}"/>
<g clip-path="url(#face)">
<rect x="20" y="20" width="710" height="1010" fill="${dark}"/>
${rays}
<path d="M20 20H730V214L20 262z" fill="url(#lid)"/>
<path d="M20 262L730 214v22L20 284z" fill="${WHITE}"/>
<path d="M20 284L730 236v10L20 294z" fill="#000" opacity=".28"/>
<path d="M20 966H730V1030H20z" fill="url(#lid)"/>
<path d="M20 958H730v10H20z" fill="${WHITE}"/>
<rect x="20" y="20" width="710" height="1010" fill="url(#sides)"/>
</g>
<rect x="20" y="20" width="710" height="1010" rx="18" fill="none" stroke="${WHITE}" stroke-opacity=".85" stroke-width="3"/>
<g transform="rotate(-3.87 ${CX} 150)"><text x="56" y="176" font-family="${SANS}" font-weight="900" font-size="128" textLength="430" lengthAdjust="spacingAndGlyphs" fill="${WHITE}">EURTH</text><text x="696" y="118" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="30" letter-spacing="4" fill="${WHITE}">NATIONS</text><text x="696" y="162" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="30" letter-spacing="4" fill="#f6d977">ONE CARD</text></g>
<polygon points="${burst}" fill="#000" opacity=".3" transform="translate(0 10)"/>
<polygon points="${burst}" fill="${WHITE}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
${medallion(options, CX, my, 172)}
${signs}
<text x="${CX}" y="1010" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="26" letter-spacing="5" fill="${WHITE}">SIX NUMBERS TO PLAY</text>`;
}

/** The wrapper for a style, as one SVG. */
export function wrapperArt(options: WrapperOptions): string {
  const tint = CONTINENTS.find((continent) => continent.id === options.continent)?.colour ?? EURTH_BLUE;
  const art = options.style === 'holo' ? sleeve(options, tint) : options.style === 'arcane' ? booster(options, tint) : box(options, tint);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WRAPPER_WIDTH} ${WRAPPER_HEIGHT}" width="${WRAPPER_WIDTH}" height="${WRAPPER_HEIGHT}">${art}</svg>`;
}
