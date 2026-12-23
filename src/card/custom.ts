// A card in a colour of the visitor's own choosing. Night and Light come from the suite's
// tokens; this third choice takes one colour for the card's ground and works out the rest, so
// that whatever is picked, every word on the card can still be read (WCAG: 4.5 to 1 for text,
// 3 to 1 for lines and the gold edge).

import { contrast } from './deck-render.ts';
import type { FixedTheme } from './formats.ts';
import { mix, type Theme } from './render.ts';

/** The colour "Custom" starts from: eurth-blue. */
export const DEFAULT_CUSTOM = '#2698d4';

/** A colour as "#rrggbb" in small letters, or undefined for anything else. */
export function colourOf(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
}

const BLACK = '#000000';
const WHITE = '#ffffff';

/**
 * The card's colours for a ground of the visitor's choosing. The text is the dark or the light
 * ink of the suite where that reads well (7 to 1), and otherwise plain black or white, whichever
 * stands out more: one of the two always reaches 4.5 to 1, on any colour there is.
 */
export function customTheme(colour: string, themes: Record<FixedTheme, Theme>): Theme {
  const ground = colourOf(colour) ?? DEFAULT_CUSTOM;
  const inks = [themes.light.text, themes.night.text].filter((ink) => contrast(ink, ground) >= 7);
  const text = inks[0] ?? (contrast(BLACK, ground) >= contrast(WHITE, ground) ? BLACK : WHITE);
  // The quieter ink: the text drawn towards the ground, as far as it stays readable.
  let muted = text;
  for (const share of [0.3, 0.25, 0.2, 0.15, 0.1, 0.05]) {
    const tried = mix(text, ground, share);
    if (contrast(tried, ground) >= 4.5) {
      muted = tried;
      break;
    }
  }
  // Lines: the ground drawn towards the text, until they show.
  let line = text;
  for (let share = 0.35; share < 1; share += 0.05) {
    const tried = mix(ground, text, share);
    if (contrast(tried, ground) >= 3) {
      line = tried;
      break;
    }
  }
  // The gold edge of a complete nation: whichever theme's gold shows here, or failing both the text.
  const gold = [themes.night.gold, themes.light.gold].sort((a, b) => contrast(b, ground) - contrast(a, ground))[0] ?? text;
  return { ground, text, muted, line, gold: contrast(gold, ground) >= 3 ? gold : text, sans: themes.night.sans, mono: themes.night.mono };
}
