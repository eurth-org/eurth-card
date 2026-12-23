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
// hologram, which shows only while the card is tilted.

import { DECK_HEIGHT, DECK_WIDTH, type DeckPicture } from '../card/deck-render.ts';
import type { Picture } from '../card/model.ts';
import { dataAddress } from '../card/render.ts';

const INNER = 'M24 24H726V1026H24z';
const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}H${x + w}V${y + h}H${x}z`;
/** A box with round corners, as the plates are drawn. */
const plate = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}z`;
/** The front's plate for the ability and the moves, and the back's plate from under the name down. */
const FRONT_WORDS = plate(38, 508, 674, 326, 18);
const BACK_WORDS = plate(38, 118, 674, 894, 18);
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
  const width = 62;
  const height = width / arms.ratio;
  const row = height + 34;
  const href = dataAddress(arms.svg).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const one = (x: number, y: number): string => `<image href="${href}" x="${round(x)}" y="${round(y)}" width="${width}" height="${round(height)}"/>`;
  return image(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="${round(row * 2)}" viewBox="0 0 200 ${round(row * 2)}">${one(19, 17)}${one(119, row + 17)}</svg>`,
  );
}

/** A plain shield, for a nation that has no arms yet: the hologram keeps its shape. */
const SHIELD: Pick<Picture, 'svg' | 'ratio'> = {
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 28"><path d="M2 2h20v12c0 7-4.5 10.5-10 12C6.5 24.5 2 21 2 14z"/></svg>',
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
  const edge = cut(shape(`${box(0, 0, DECK_WIDTH, DECK_HEIGHT)}${INNER}`), WHOLE);
  const hologram = cut(tile(arms ?? SHIELD), '-webkit-mask-size:27% auto;mask-size:27% auto;-webkit-mask-repeat:repeat;mask-repeat:repeat;');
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
