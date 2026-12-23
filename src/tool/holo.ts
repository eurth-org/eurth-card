// Where the foil style's three kinds of light fall. The card is a picture, so the light is laid
// over it in layers, and each layer is cut to its part of the card with a mask:
//   - the edge: the frame round the card;
//   - the window: the white panel behind the flag and the arms, but not the pictures themselves;
//   - the field: the plate the words sit on (the moves on the front, everything under the name
//     on the back). Never the name, and never the picture.
// The shapes follow the drawing in src/card/deck-render.ts (holoChrome and holoFront). A mask is
// a tiny SVG in the card's own 750 by 1050, stretched to the card whatever its size on screen.
//
// The nation's arms are used twice, both times as a picture and never as markup: cut out of the
// window's light, so the light stays behind them; and repeated across the words' plate as a
// hologram, which shows only while the card is tilted. The hologram keeps what is on the arms:
// their light parts hold the most light, their dark parts the least, and a fine line runs
// wherever two colours meet, so a chevron and three stars are still a chevron and three stars.

import { DECK_HEIGHT, DECK_WIDTH, HOLO_WORDS, type DeckPicture } from '../card/deck-render.ts';
import type { Picture } from '../card/model.ts';
import { dataAddress } from '../card/render.ts';

const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}H${x + w}V${y + h}H${x}z`;
/** A box with round corners, as the plates are drawn. */
const plate = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}z`;
/** The front's plate for the ability and the moves, and the back's plate from under the name down. */
const FRONT_WORDS = plate(...HOLO_WORDS.front);
const BACK_WORDS = plate(...HOLO_WORDS.back);
/** The card's own outline: its corners are round, and no light may show past them. */
const CARD = plate(0, 0, DECK_WIDTH, DECK_HEIGHT, 36);
/**
 * Where the frame ends and the plates begin, on both sides of the card: the edge's light fills
 * the whole frame up to here, round corners and all. (It once stopped at a square line part of
 * the way in, which cut across the frame's own round line and read as something showing through.)
 */
const INNER = plate(38, 36, 674, 976, 17);
const round = (value: number): number => Math.round(value * 100) / 100;
const image = (svg: string): string => `url("${dataAddress(svg)}")`;

/** A shape as a picture for a mask: what the path covers shows, the holes in it don't. */
function shape(path: string): string {
  return image(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DECK_WIDTH} ${DECK_HEIGHT}" preserveAspectRatio="none"><path fill-rule="evenodd" d="${path}"/></svg>`);
}

/** The declarations that cut an element to a mask, for a style attribute. */
function cut(images: string, more = ''): string {
  return `-webkit-mask-image:${images};mask-image:${images};${more}`;
}

const WHOLE = '-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;';

/**
 * The arms, over and over, in the staggered rows of a hologram: one tile holds two of them, the
 * second half a step along and a row down.
 */
function tile(arms: Pick<Picture, 'svg' | 'ratio'>): string {
  const width = 72;
  const height = width / arms.ratio;
  const row = height + 30;
  const href = dataAddress(arms.svg).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const one = (x: number, y: number): string => `<image href="${href}" x="${round(x)}" y="${round(y)}" width="${width}" height="${round(height)}" filter="url(#relief)"/>`;
  return image(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="${round(row * 2)}" viewBox="0 0 200 ${round(row * 2)}"><defs>${RELIEF}</defs>${one(14, 15)}${one(114, row + 15)}</svg>`,
  );
}

/**
 * Turns a picture into a mask that keeps its drawing. A mask only has more or less of itself, so
 * the picture's brightness becomes how much shows: a quarter everywhere the arms are, up to all
 * of it where they are lightest. Then the places where the colour changes (found by spreading
 * the picture and shrinking it, and taking one from the other) are drawn in full, as fine lines.
 */
const RELIEF =
  '<filter id="relief" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">' +
  // How light each part is, stretched about the middle: 0 for the darkest, 1 for the lightest.
  '<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.51 1.72 0.17 -1 0" result="light"/>' +
  // A quarter of the whole shape, so a dark shield is still a shield.
  '<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.24 0" result="shape"/>' +
  // Lines where two colours meet, and round the outside.
  '<feFlood flood-color="#000"/><feComposite in="SourceGraphic" operator="over" result="solid"/>' +
  '<feMorphology in="solid" operator="dilate" radius="0.7" result="wide"/>' +
  '<feMorphology in="solid" operator="erode" radius="0.7" result="thin"/>' +
  '<feBlend in="wide" in2="thin" mode="difference"/>' +
  '<feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3 3 3 0 -0.35" result="lines"/>' +
  '<feMerge><feMergeNode in="shape"/><feMergeNode in="light"/><feMergeNode in="lines"/></feMerge>' +
  '</filter>';

/** A plain shield, for a nation that has no arms yet: the hologram keeps its shape. */
const SHIELD: Pick<Picture, 'svg' | 'ratio'> = {
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 28"><path fill="#8a8f98" d="M2 2h20v12c0 7-4.5 10.5-10 12C6.500 24.500 2 21 2 14z"/></svg>',
  ratio: 24 / 28,
};

export interface HoloMasks {
  /** Style declarations for the frame round the card. */
  edge: string;
  /** For the panel behind the flag and the arms; empty on the back, which has none. */
  window: string;
  /** For the glitter: the card inside its frame, but not the flag, the arms or their panel. Empty on the back. */
  glitter: string;
  /** For the plate the words sit on: the only place the hologram shows. */
  field: string;
  /** For the hologram itself: the arms repeated, or a plain shield where the nation has none yet. */
  hologram: string;
}

/** The masks for one side of the card. */
export function holoMasks(side: 'front' | 'back', pictures: readonly DeckPicture[], arms?: Picture): HoloMasks {
  const edge = cut(shape(`${CARD}${INNER}`), WHOLE);
  const hologram = cut(tile(arms ?? SHIELD), '-webkit-mask-size:31% auto;mask-size:31% auto;-webkit-mask-repeat:repeat;mask-repeat:repeat;');
  if (side === 'back') return { edge, window: '', glitter: '', field: cut(shape(BACK_WORDS), WHOLE), hologram };

  // The flag is a rectangle: a hole in the shape. The arms are whatever shape they are, so their
  // own picture is taken out of the light instead (the two layers of the mask cancel there).
  const flag = pictures.find((picture) => picture.which === 'flag');
  const place = pictures.find((picture) => picture.which === 'arms');
  const panel = shape(`${box(54, 132, 642, 302)}${flag ? box(round(flag.x), round(flag.y), round(flag.w), round(flag.h)) : ''}`);
  let window = cut(panel, WHOLE);
  if (arms && place) {
    const size = `${round((place.w / DECK_WIDTH) * 100)}% ${round((place.h / DECK_HEIGHT) * 100)}%`;
    const at = `${round((place.x / (DECK_WIDTH - place.w)) * 100)}% ${round((place.y / (DECK_HEIGHT - place.h)) * 100)}%`;
    window = cut(
      `${image(arms.svg)},${panel}`,
      `-webkit-mask-size:${size},100% 100%;mask-size:${size},100% 100%;-webkit-mask-position:${at},0 0;mask-position:${at},0 0;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-composite:xor;mask-composite:exclude;`,
    );
  }
  return { edge, window, glitter: cut(shape(`${INNER}${box(38, 116, 674, 334)}`), WHOLE), field: cut(shape(FRONT_WORDS), WHOLE), hologram };
}
