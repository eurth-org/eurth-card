# Card styles: the card as a game card

Stijn's decisions of 21 December 2026 (voice call). Status: **examples only, not in the tool yet, not live.** Stijn wants to see examples before anything goes live.

## What it is

Beside the fact card, the same card data dealt as a game card in one of three styles. Same data, a different skin. Each style is Eurth's own take on the *feel* of a well-known card game: never a copy of its frame, logo, symbols or wording.

| Id | Working title | The feel |
| --- | --- | --- |
| `holo` | Pokémon | A shiny monster card: life points, an ability, two moves, a holo shine when tilted. |
| `arcane` | Magic | A fantasy spell card: a cost in pips, a class line, keywords, one witty skill, the motto as italic flavour text, power and toughness; a frame for each continent. |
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

Every number is judged against **fixed marks**, the same for every card: one card can't know what the other cards on the table say, but it can know where Eurth's nations stand.

- Ratings run 1 to 10 by **where a number stands among Eurth's own nations**: a 1 is the lowest tenth, a 10 the highest. The nine marks between the tenths (`DECILES` in `deck.ts`) were read from the nations' statistics (the file an.eurth.org serves, 113 nations, 23 December 2026) and are fixed in the code: population, area, GDP for each person, GDP (people times GDP for each person), and active armed forces (only 21 nations give a count). A nation of 12.5 million is a 3. Eurth's statistics hold no life expectancy yet, so that one keeps a straight band, 50 to 86 years. Stijn asked for this on 23 December 2026: against the real wurld's sizes a nation of 12.5 million got a 6. The marks want reading again when the statistics have grown.
- Keywords from fixed thresholds, in this order: Wealthy (GDP per person $50,000 or more), Militarist (1% or more under arms), Dynasty (a ruling house and an heir), Populous (100 million or more), Vast lands (2 million km² or more), Crowded (500 or more per km²), Booming (5% growth or more), Long-lived (80 years or more), Wide open (fewer than 10 per km²), Small but proud (under 1 million people).
- `holo`: life points = twice the life expectancy, in tens. Ability = the first keyword. Moves: "Call to arms" (armed forces rating x 10) and "Market force" (GDP rating x 10); "Strength in numbers" (population) when one is missing. Along the foot: area, GDP per person, density.
- `arcane`: cost = 1 to 5 pips from the population rating. Power = armed forces and GDP; toughness = population and area, each with its sign, by name and out of ten. The line under the picture gives the nation's classes (`classesOf`: up to two, from fixed rules, "Bard" when nothing tells; "Legendary Nation" for a complete profile). The text box has up to three keywords with their signs, then one skill (`skillOf`), then the motto. The skill is a joke with a rule behind it (`standing`): a nation near the top of its bands gets a handicap, a poor or weak one gets something quietly unbeatable, and the rest get the skill of their first keyword. The same name always gets the same skill. Each continent has a frame of its own (the shape of the bars, the picture's window and the text box); Argis has a silver border and Aurelia a white one, the others near-black. The arrangement is Card's own.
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

## The wrappers, the gate and the foil's light (23 December 2026)

- **Wrapped.** A game card arrives in a wrapper, once per card dealt and per style. Each wrapper is one SVG drawn by `src/card/wrapper.ts`, shown as a picture: a sleeve for the foil style (a vortex in the continent's colour, "EURTH" at head and foot), a booster for the spell style (dark stone, an oval of bronze, seven gems for the seven continents with the nation's own larger and lit), a box for the numbers style (a slanted band like the card's, a sunburst, a burst seal, the six signs). Without a continent the wrapper is eurth-blue. With reduced motion there is no wrapper. The wrapper is part of the tool, not of the card: no download carries it.
- **The yurt on it** is `@eurth/style/assets/eurth-yurt.svg`, handed to the drawing whole and placed unchanged, in white, on a medallion: eurth-blue enamel, a gold rim, and the nation's name around it like the legend of a coin. It is an object with the yurt on it, as each tool's mark is, not the plain yurt on its blue disc (that one is Eurth's own).
- **Opening it.** A press on the wrapper, or **Open it** under the card, rips it in two along a ragged line from the top edge to the bottom edge: upright one time in three, slanted either way otherwise, from either end, never the same twice (`src/tool/tear.ts`). The halves hinge on the far end of the tear, show a pale rim of bare inside along the torn edge, and fall away with a few scraps. There are no words on the wrapper asking to be pressed.
- **Locked.** The three styles wait behind one question, asked in a dialog. It is a wink for people who know Eurth, not a lock: the answer is in the page. Nothing is stored, so it is asked on every visit; a link to a game card opens them.
- **The foil's light** is cut to its part of the card by masks (`src/tool/holo.ts`). The panel behind the flag and arms has upright beams of colour, with the flag's rectangle and the arms' own shape taken out. The edge has a criss-cross radiance. The hologram is the nation's own arms repeated (a plain shield where it has none yet), and it keeps to **the plate the words sit on**: the moves on the front, everything under the name on the back. Never the name, never the pictures. **A card at rest shows no hologram**; it comes up as the card is tilted (Stijn, 23 December 2026). Glitter follows the pointer and stays off the flag and arms. The light mixes with the card from the masked element itself: a masked element is a group of its own, so a blend mode on the light inside it mixes with nothing and lies flat over the words. That was the fault behind the cards Stijn could not read. The hologram multiplies soft colours, which can only darken: ink stays ink and the pale plate takes the colour.
- **Signs.** Power is two crossed swords, toughness a shield in two halves (one solid, one outlined), people are two figures, and money is the letters **A$**. On the backs every fact has a sign of its own (`FACT_ICON` in `deck-render.ts`).
- **Money is A$ once a nation has a continent.** A continent makes it a nation of Eurth, and Eurth counts in A$: every sum on the card, in its words and in its Markdown then reads A$ (`money` in `format.ts`, `onEurth` on the card's data). Without a continent it stays `$`. The wiki infobox is Wiki's own and is not changed. The GDP field's label follows.
- **The backs of the foil and spell cards.** The chamber is named once, in the heading, and the number of seats stands in the hollow of the horseshoe (`hollow` in `seats.ts`). The facts are tiles, two to a row, that grow with the room there is; where room is still left at the foot, the parts are set further apart. On the spell card's front a short text stands in the middle of its box.
- **The best number on a Top Trumps card** is ink on bright gold (`#ffd23f`, 11 to 1 and more), its row pale gold with a heavier ink edge. It no longer takes the theme's dark gold, on which ink could not be read.
- **Top Trumps, put together from three trials.** Gauges, Retro and Radar were drawn for Stijn to choose from; he took parts of each (23 December 2026). The front: a slanted near-black name band with a stripe of the continent's colour, a tinted ground, and six rows, each with its sign in a disc, the real number, a gauge of ten discs and the rating in a black disc at the row's end. The best row has a gold edge and a gold disc. The back, "Top facts": the best card to play in a starburst, "Did you know?" with the facts the front has no room for, the years on small flags down a line, and the seats as one bar with the middle marked. Years are white on near-black whatever the continent. `npm run trumps` writes a page with the card on all seven colours.
