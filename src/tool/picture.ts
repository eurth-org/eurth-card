// The card as a picture file, made in the browser at its exact size. The card itself is drawn
// from one SVG; the flag and the arms are laid over it as pictures of their own, because some
// browsers leave out pictures nested inside an SVG when it is painted on a canvas. Nothing a
// profile carries is ever put into the page as markup: every SVG here goes through an image.

import * as clean from '../card/clean.ts';
import { renderDeck, type DeckOptions } from '../card/deck-render.ts';
import type { Placed, PictureBox } from '../card/layout.ts';
import type { CardData, Picture } from '../card/model.ts';
import { render, type Theme } from '../card/render.ts';

export type PictureType = 'image/png' | 'image/webp';

/** An SVG with a stated size, which some browsers need before they will paint it on a canvas. */
function sized(svg: string, width: number, height: number): string {
  const open = svg.search(/<svg(?=[\s>/])/i);
  const close = svg.indexOf('>', open);
  if (open < 0 || close < 0) return svg;
  const tag = svg.slice(open, close);
  if (/\swidth\s*=/.test(tag) && /\sheight\s*=/.test(tag)) return svg;
  const bare = tag.replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/g, '');
  return `${svg.slice(0, open)}${bare} width="${Math.round(width)}" height="${Math.round(height)}"${svg.slice(close)}`;
}

async function image(svg: string): Promise<HTMLImageElement> {
  const address = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const picture = new Image();
    picture.decoding = 'async';
    picture.src = address;
    await picture.decode();
    return picture;
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Where a picture sits inside its box, whole and centred, whatever its own proportions. */
function contain(box: PictureBox, ratio: number): [number, number, number, number] {
  const width = Math.min(box.w, box.h * ratio);
  const height = width / ratio;
  return [box.x + (box.w - width) / 2, box.y + (box.h - height) / 2, width, height];
}

/** The card as a PNG or WebP of exactly the format's size. */
export async function cardPicture(placed: Placed, data: CardData, theme: Theme, type: PictureType = 'image/png'): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = placed.width;
  canvas.height = placed.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser has no canvas to draw on.');

  context.drawImage(await image(render(placed, data, theme, { pictures: false })), 0, 0, placed.width, placed.height);
  for (const box of placed.boxes) {
    if (box.kind !== 'picture') continue;
    const source = box.which === 'flag' ? data.flag : data.arms;
    if (!source) continue;
    const ratio = clean.svgRatio(source.svg) ?? source.ratio;
    const [x, y, width, height] = contain(box, ratio);
    // Drawn at twice its size on the card, so the browser has detail to spare when it scales.
    context.drawImage(await image(sized(source.svg, width * 2, height * 2)), x, y, width, height);
    if (box.which === 'flag') {
      context.strokeStyle = theme.line;
      context.lineWidth = 1;
      context.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    }
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), type, 0.92);
  });
}

/**
 * The flag or the arms alone, as a PNG for a wiki that was told to expect one: 1,200 wide, in
 * the picture's own proportions, see-through wherever the drawing leaves room.
 */
export async function lonePicture(source: Picture, width = 1200): Promise<Blob> {
  const ratio = clean.svgRatio(source.svg) ?? source.ratio;
  const height = Math.max(1, Math.round(width / ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser has no canvas to draw on.');
  context.drawImage(await image(sized(source.svg, width, height)), 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), 'image/png');
  });
}

/**
 * One side of a game card as a PNG or WebP, at twice the card's drawn size (1500 by 2100: a
 * playing card at 600 dots to the inch). The card first, then the flag and arms laid over it,
 * as the fact card is made.
 */
export async function deckPicture(data: CardData, options: DeckOptions, type: PictureType = 'image/png', scale = 2): Promise<Blob> {
  const drawn = renderDeck(data, { ...options, pictures: false });
  const canvas = document.createElement('canvas');
  canvas.width = drawn.width * scale;
  canvas.height = drawn.height * scale;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser has no canvas to draw on.');
  context.drawImage(await image(sized(drawn.svg, canvas.width, canvas.height)), 0, 0, canvas.width, canvas.height);
  for (const box of drawn.pictures) {
    const source = box.which === 'flag' ? data.flag : data.arms;
    if (!source) continue;
    const [x, y, width, height] = [box.x * scale, box.y * scale, box.w * scale, box.h * scale];
    context.drawImage(await image(sized(source.svg, width * 2, height * 2)), x, y, width, height);
    if (box.which === 'flag') {
      context.strokeStyle = '#c9ccd1';
      context.lineWidth = 1.5 * scale;
      context.strokeRect(x, y, width, height);
    }
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made.'))), type, 0.92);
  });
}

/** "png" or "webp", from what the browser actually made: not every browser writes WebP. */
export function extension(blob: Blob): string {
  return blob.type === 'image/webp' ? 'webp' : 'png';
}
