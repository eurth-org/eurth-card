// The browser's own measure of a line of text, for the layout. The card is drawn in the
// device's fonts, so only the device knows how wide a line is; the engine's estimate stands in
// until the page is awake, and wherever there is no browser.

import type { Measure } from '../card/text.ts';

/** A measure that asks a canvas, or undefined where there is none to ask. */
export function browserMeasure(sans: string, mono: string): Measure | undefined {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return undefined;
  const seen = new Map<string, number>();
  return (text, { size, weight = 400, mono: isMono = false, tracking = 0 }) => {
    // A device's own font is set wider, letter by letter, the smaller it is drawn, and the card
    // is shown at about half its size. So a line is measured near the size it will be seen at,
    // and never comes out wider on the card than it was measured here.
    const at = Math.max(8, Math.min(100, Math.round(size * 0.45)));
    const font = `${weight} ${at}px ${isMono ? mono : sans}`;
    const key = `${font}|${text}`;
    let width = seen.get(key);
    if (width === undefined) {
      if (seen.size > 4000) seen.clear();
      context.font = font;
      width = context.measureText(text).width;
      seen.set(key, width);
    }
    // Scaled to the size asked for, with a hair to spare for rounding in the drawing.
    return (width / at) * size * 1.01 + Array.from(text).length * tracking * size;
  };
}
