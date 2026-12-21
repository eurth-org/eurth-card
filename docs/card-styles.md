# Card styles: the card as a game card

Stijn's decisions of 21 December 2026 (voice call). Status: **examples only, not in the tool yet, not live.** Stijn wants to see examples before anything goes live.

## What it is

Beside the fact card, the same card data dealt as a game card in one of three styles. Same data, a different skin. Each style is Eurth's own take on the *feel* of a well-known card game: never a copy of its frame, logo, symbols or wording.

| Id | Working title | The feel |
| --- | --- | --- |
| `holo` | Pokémon | A shiny monster card: life points, an ability, two moves, a holo shine when tilted. |
| `arcane` | Magic | A fantasy spell card: a cost in pips, a type line, keywords, the motto as italic flavour text, power and toughness. |
| `trumps` | Top Trumps | Six real numbers to read out; the bigger number wins the hand. |

The working titles are Stijn's. Each style needs a name of Eurth's own before it goes live (the game names are their makers' trademarks). They live in one place: `STYLES` in `src/card/deck.ts`.

## The card

- Upright, 750 x 1050 (a playing card's 63 x 88 mm at 300 dpi).
- **Front:** the flag and the coat of arms side by side at the top, on a neutral white panel (as at the top of a wiki page), so the tint never changes their colours. No big central picture. Then the name and the power stats.
- **Back:** the parliament seat chart, the timeline, and the facts the front has no room for.
- **Continent:** the whole card is tinted in its continent's colour, and a corner badge names the continent in two letters, so nobody has to tell continents apart by colour alone (red and green look alike to many people, Stijn among them).
  - AR Argis, AL Alharu, AU Aurelia, MA Marenesia, EU Europa, TH Thalassa, AN Antargis (nobody lives there).
  - The colours in `CONTINENTS` are **stand-ins**. Stijn brings the table of continent colours from the wiki.
  - The profile has no continent field, so the visitor picks it on the page and the link carries it.
- **Readable on any colour:** the continent colour only fills frames, ribbons, pips and rules. Every word is ink on a pale panel, or white on the near-black frame (WCAG AAA either way).
- **Motion:** the card tilts with the pointer in every style and flips to its back on a click, Enter or Space. Only the `holo` style gets the rainbow shine and glitter. Under reduced motion: no tilt, no shine; the flip still works.

## The numbers

Every number is judged on its own card, against **fixed bands**, never against other nations: one card can't know where it stands among the rest.

- Ratings run 1 to 10 between fixed ends, on a log scale for sizes (a nation of 100,000 still gets a 1): population 100,000 to 1 billion; GDP $1 billion to $20 trillion; GDP per person $1,000 to $100,000; area 1,000 to 10 million km²; armed forces 1,000 to 2 million; life expectancy 50 to 86 years (straight scale).
- Keywords from fixed thresholds, in this order: Wealthy (GDP per person $50,000 or more), Militarist (1% or more under arms), Dynasty (a ruling house and an heir), Populous (100 million or more), Vast lands (2 million km² or more), Crowded (500 or more per km²), Booming (5% growth or more), Long-lived (80 years or more), Wide open (fewer than 10 per km²), Small but proud (under 1 million people).
- `holo`: life points = twice the life expectancy, in tens. Ability = the first keyword. Moves: "Call to arms" (armed forces rating x 10) and "Market force" (GDP rating x 10); "Strength in numbers" (population) when one is missing. Along the foot: area, GDP per person, density.
- `arcane`: cost = 1 to 5 pips from the population rating. Power = armed forces and GDP; toughness = population and area. Keywords: the first two, each with its reason. Flavour text: the motto.
- `trumps`: always the same six rows, as real numbers: population, area, GDP, GDP per person, armed forces, life expectancy. A dash where the profile has none.

## Where it stands

- Engine: `src/card/deck.ts` (styles, continents, ratings, keywords, what each style prints) and `src/card/deck-render.ts` (front and back as SVG). Tests: `tests/deck.test.ts`.
- Examples: a private preview page, drawn by this engine from the four example nations, for Stijn to look at.
- Not done yet, and not to be done before Stijn has seen the examples: the choice of style in the tool (`src/tool/Card.svelte`), the continent picker, the style and continent in the link, PNG and WebP downloads of each side, and the styles' own names.

## Source

The tilt and the holo shine are inspired by Simon Goellner's [pokemon-cards-css](https://github.com/simeydotme/pokemon-cards-css) (demo: poke-holo.simey.me), the CSS showcase Stijn remembered. Its code is GPL-3.0 and Card is Apache-2.0, so Card writes its own, much smaller version: no code is copied. Credit it in "With thanks" when the styles ship.
