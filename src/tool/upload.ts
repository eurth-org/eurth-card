// A flag or a coat of arms brought as a picture file, for a nation that has no profile to
// carry one. An SVG is taken as it is; a PNG, JPEG or WebP is made small enough to travel and
// set inside an SVG, since a card's pictures are SVG throughout. Either way the result goes
// through the engine's own reader, as a profile's pictures do, and is only ever shown as an
// image, never put into the page as markup.

import type { Picture } from '../card/model.ts';
import { readCard } from '../card/read.ts';

/** The longest side a raster picture keeps: enough for a card at twice its size. */
const LONGEST = 720;
/** A picture's text may be half a megabyte at most (the profile's own limit for an SVG). */
const ROOM = 500_000;

export type UploadResult = { ok: true; picture: Picture } | { ok: false; why: string };

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The file's picture as the card's reader passes it, or nothing if the reader turns it away. */
function through(kind: 'flag' | 'arms', svg: string): Picture | undefined {
  return readCard({ [kind]: { svg } })[kind];
}

async function raster(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(bitmap, 0, 0, width, height);
  // PNG keeps clear corners (a shield's); if that is too big to travel, a JPEG on white will do.
  let address = canvas.toDataURL('image/png');
  if (address.length > ROOM) {
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    address = canvas.toDataURL('image/jpeg', 0.82);
  }
  if (address.length > ROOM) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><image href="${escape(address)}" width="${width}" height="${height}"/></svg>`;
}

/** A picture file as a flag or arms for the card. Never throws: says why when it can't. */
export async function pictureFromFile(file: File, kind: 'flag' | 'arms'): Promise<UploadResult> {
  const what = kind === 'flag' ? 'flag' : 'coat of arms';
  try {
    if (file.size > 8_000_000) return { ok: false, why: `That file is too large for a ${what}. Pick one under 8 MB.` };
    const isSvg = /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';
    const svg = isSvg ? await file.text() : await raster(file);
    const picture = svg ? through(kind, svg) : undefined;
    if (picture) return { ok: true, picture };
    return { ok: false, why: isSvg ? `That SVG can't be used as a ${what}. It may be too large (over 500 KB) or not a plain SVG.` : `That picture couldn't be made small enough for a ${what}. Try an SVG, or a simpler picture.` };
  } catch {
    return { ok: false, why: `That file isn't a picture Card can read. Pick an SVG, PNG, JPEG or WebP.` };
  }
}
