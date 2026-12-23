// Pictures for the written pages, drawn when the site is built by the same code the maker
// runs, so a page always shows what the maker would make. Each comes with the words that
// describe it and the link that opens it in the maker. Build time only.

import { describe } from '../card/describe.ts';
import { EXAMPLES } from '../card/examples.ts';
import { DEFAULT_FORMAT, DEFAULT_LAYOUT, DEFAULT_THEME, formatOf, type FormatId, type LayoutId, type FixedTheme } from '../card/formats.ts';
import { layout } from '../card/layout.ts';
import { cardLink } from '../card/link.ts';
import type { CardData, SectionName } from '../card/model.ts';
import { readCard } from '../card/read.ts';
import { dataAddress, render } from '../card/render.ts';
import { cardThemes } from './build.ts';

export interface CardArt {
  /** The card as a picture, for an <img>. */
  src: string;
  /** The card in words. */
  alt: string;
  /** The card in the maker: the start page with the card in its link. */
  href: string;
  width: number;
  height: number;
}

export interface CardLook {
  format?: FormatId;
  layout?: LayoutId;
  theme?: FixedTheme;
}

const themes = cardThemes();

/** A card as a picture, with its description and its way into the maker. */
export async function cardArt(data: CardData, look: CardLook = {}): Promise<CardArt> {
  const format = look.format ?? DEFAULT_FORMAT;
  const style = look.layout ?? DEFAULT_LAYOUT;
  const theme = look.theme ?? DEFAULT_THEME;
  const size = formatOf(format);
  const link = await cardLink({ data, format, layout: style, theme }, 'https://card.eurth.org/');
  return {
    src: dataAddress(render(layout(data, { format, layout: style }), data, themes[theme])),
    alt: describe(data),
    href: `/${new URL(link.url).search}`,
    width: size.width,
    height: size.height,
  };
}

/** An example nation's profile. Never shown itself: only the cards read from it are. */
export function exampleProfile(id: string): Record<string, unknown> {
  const found = EXAMPLES.find((example) => example.id === id);
  if (!found) throw new Error(`There is no example called ${id}`);
  return found.profile as Record<string, unknown>;
}

/** An example nation's card. */
export const exampleCard = (id: string): CardData => readCard(exampleProfile(id));

/**
 * An example nation with only some of its sections: the card a profile makes part of the way
 * there, or a card that shows one thing large.
 */
export function partCard(id: string, sections: readonly SectionName[]): CardData {
  const profile = exampleProfile(id);
  const part: Record<string, unknown> = { meta: profile.meta };
  for (const section of sections) part[section] = profile[section];
  return readCard(part);
}
