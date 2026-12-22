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
  - The colours are the wiki's CSS colour words (Stijn, 21 December 2026): Alharu black, Antargis cyan, Argis white, Aurelia yellow, Europa purple, Marenesia blue, Thalassa red. Argis is drawn as silver, since a white card has no edge.
  - The wiki's colour fills the frame. `paletteOf` in `src/card/deck-render.ts` works out the rest for each: lines and rings deepened until they show on paper (3:1), and a pale panel on which every word keeps 7:1. The tests hold all seven, and a card with no continent, to both.
  - The profile has no continent field, so the visitor picks it on the page and the link carries it. A field in `@eurth/profile` is not asked for yet (Stijn: that changes another repository).
- **Readable on any colour:** the continent colour only fills frames, ribbons, pips and rules. Every word is ink on a pale panel, or white on the near-black frame (WCAG AAA either way).
- **Motion:** the card tilts with the pointer in every style and flips to its back on a click, Enter or Space. Only the `holo` style gets the rainbow shine and glitter. Under reduced motion: no tilt, no shine; the flip still works.

## The numbers

Every number is judged on its own card, against **fixed bands**, never against other nations: one card can't know where it stands among the rest.

- Ratings run 1 to 10 between fixed ends, on a log scale for sizes (a nation of 100,000 still gets a 1): population 100,000 to 1 billion; GDP $1 billion to $20 trillion; GDP per person $1,000 to $100,000; area 1,000 to 10 million km²; armed forces 1,000 to 2 million; life expectancy 50 to 86 years (straight scale).
- Keywords from fixed thresholds, in this order: Wealthy (GDP per person $50,000 or more), Militarist (1% or more under arms), Dynasty (a ruling house and an heir), Populous (100 million or more), Vast lands (2 million km² or more), Crowded (500 or more per km²), Booming (5% growth or more), Long-lived (80 years or more), Wide open (fewer than 10 per km²), Small but proud (under 1 million people).
- `holo`: life points = twice the life expectancy, in tens. Ability = the first keyword. Moves: "Call to arms" (armed forces rating x 10) and "Market force" (GDP rating x 10); "Strength in numbers" (population) when one is missing. Along the foot: area, GDP per person, density.
- `arcane`: cost = 1 to 5 pips from the population rating. Power = armed forces and GDP; toughness = population and area, each shown by name and out of ten. Keywords: the first two, each with its reason. Flavour text: the motto. The arrangement is Card's own: the badge in the title bar, the pips at the head of the line under the picture, power and toughness as two labelled cells.
- `trumps`: always the same six rows, as real numbers: population, area, GDP, GDP per person, armed forces, life expectancy. A dash where the profile has none.

## Where it stands

- Engine: `src/card/deck.ts` (styles, continents, ratings, keywords, what each style prints) and `src/card/deck-render.ts` (front and back as SVG). Tests: `tests/deck.test.ts`.
- Examples: `npm run deck` writes `out/card-styles.html`, one file to open from disk: the four example nations in each style, one nation in all seven continent colours, three random nations, and the table of colours with their contrast. Each card tilts, shines (Pokémon only) and flips as it will in the tool. It replaces the earlier private preview.
- Stijn's answers of 21 December 2026: the styles go live before the door, once he has approved them; the working titles stay until he renames them; the shine and the fancier look are an exception to the handbook's "flat" rule for these three styles only, and the fact card stays the default and stays within the handbook; hover-tilt is bundled.
- Random nations now have armed forces and growth, so their game cards have both moves.
- **22 December 2026:** redrawn after Stijn's review (a foil frame, rays and tokens for the monster style; a natural pattern picked by a number, a book face and parchment for the spell style; a banner, six rows and a star on the strongest number for the numbers style), and put into the tool on this branch: the style choice, the continent picker, New pattern, the tilt and the turn, both sides as pictures, and style, continent and pattern in the link. Not pushed.
- Was listed as not done before that: the choice of style in the tool (`src/tool/Card.svelte`), the continent picker, the style and continent in the link, PNG and WebP downloads of each side, and the styles' own names.

## Source

- **The tilt** is Simon Goellner's [hover-tilt](https://hover-tilt.simey.me) (`hover-tilt` on npm, 1.0.0), bundled unchanged. It gives the tilt, the spring, the lift and the shadow, and hands down where the pointer is; Card's own CSS draws the light from that. Its licence: npm and its README say MPL-2.0, GitHub lists the repository as MIT, and the package ships no licence file. Either may be bundled in an Apache-2.0 site as long as it is unchanged and credited; ask its author which it is before the styles ship.
- **The shine** is inspired by his [pokemon-cards-css](https://github.com/simeydotme/pokemon-cards-css) (demo: poke-holo.simey.me), the showcase Stijn remembered. That code is GPL-3.0 and Card is Apache-2.0, so Card's foil, glitter and glare are written from scratch: no code is copied.
- Credit both in "With thanks" when the styles ship, linking to the projects' own sites: no page links to GitHub before 25 December 2026.
