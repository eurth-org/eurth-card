# Roadmap

Card turns a nation's profile file into one shareable country fact card, at card.eurth.org. It is door 15, the last door of Eurth's 2026 advent calendar, and opens on 24 December 2026 at 00:00 Europe/Brussels.

Three parts: what comes next, what each release added (newest first), and what's not planned. Points from reviews are in the [feedback log](docs/feedback-log.md).

## Where to pick up

**28 November 2026.** The tool is built, follows the handbook as it stands in @eurth/style 1.11.0, and its checks pass. It is not deployed, and won't be until its door. A new session starts at "Next". Read `CLAUDE.md` (the brief) and `node_modules/@eurth/style/HANDBOOK.md` first; the handbook wins on everything shared.

How it stands:

- `npm run check` (pages and components), `npm run build`, `npm test` (310 tests, the suite's own checks among them, the "adopted" ones included), `npm run axe` and `npm run smoke` pass, on @eurth/style 1.11.0 and @eurth/profile 1.0.1.
- `npm run exports` opens the built site in Chrome and presses every button: 72 pictures (3 layouts, 6 formats, PNG and WebP, for a part-filled and a full profile), each read back at its exact size; a full profile loaded from its file; Export's Markdown, wiki infobox (compared with what Wiki writes, copied, downloaded, its two pictures too) and JSON; a card opened from its link; Random, with and without something to lose.
- The door, rehearsed on 28 November 2026: the site built as it will be at 00:00 on 24 December (`EURTH_BUILD_TIME`, as the launch workflow sets it) passes the tests, axe and the export check. In that build the guide walks through all fifteen other tools, the list of sections links to each, Wiki's address reaches the tool so a design saved in Wiki is read, and no page links to GitHub. Built for 26 December, the footer gains its GitHub link.
- The handbook changed a good deal between 1.2 and 1.11, and eurth-card#1 listed what only this tool could do. All of it is done: a mark of its own, sections, Random, "Save & share" and "Export", written pages built from the shared parts with pictures, lines of its own in "With thanks", line-md icons on the downloads.
- The wiki infobox is Wiki's own writer, copied (`src/card/wiki/`, from eurth-wiki at commit 825aafe) and held to Wiki's output by `tests/fixtures/infobox/`. Stijn's word on where the shared code lives: in Card first. Since the rework it is a format in the Export card, no longer a format of the picture.
- The gold edge keeps `caution-text` (`#ffc673` at Night, `#7a4100` in light): Stijn's word on 16 November 2026. No `gold` token is asked of @eurth/style.
- Astro needs Node 22.23 or later. On Stijn's Mac the default `node` is older: put `/opt/homebrew/bin` first on the `PATH` (Node 26).

Waiting on Stijn:

1. **A look by eye.** The card is dealt and flips when a profile loads; the checks can tell that it works, not that it looks right. Open `npm run preview`, load a profile, press Random a few times, and say what to change. The mark (`src/assets/mark.svg`) is new and wants the same look.
2. **One paste on IIWiki, from Card.** Export, Wiki infobox, Calderwyn: the same text Wiki gave, but nobody has pasted it from here.

## Next

- **Branch `card-styles`, 22 December 2026: not pushed, not merged, waiting for Stijn.** Everything below is on the local branch only. A test version of the tool and a page of card examples are private artifacts for him to look at; `npm run preview` shows the same locally. Nothing goes to `main` before he says so, and the launch deploys whatever `main` holds at the door.
  - **The three game styles** ([docs/card-styles.md](docs/card-styles.md)): redrawn after his review of the first examples, and in the tool: a Card style choice, a continent picker (the wiki's seven colours), New pattern for the spell style's frame, the card tilting and turning over, each side as PNG or WebP at 1500 x 2100, and style, continent and pattern in the link. Still his: names of Eurth's own for the three (the working titles are other companies' trademarks and should not ship), and a word from hover-tilt's author on its licence (npm says MPL-2.0, GitHub says MIT).
  - **Facts typed in:** a second step, The facts, for who governs, the numbers and the money, so a card needs no file. Only the names and basics are saved to a profile; the rest lives in the card and its link.
  - **The profile file explained** in the tool, the guide and the questions.
  - **Second round, 23 December 2026 (still not pushed):**
    - The three game styles sit behind a **Locked** button: one question ("Name a worldbuilding and roleplay writing community you know?"), one right answer (Eurth), a joke for every other. Nothing is stored, so it is asked again on the next visit; a link to a game card opens them without asking.
    - Every game card **arrives wrapped**, once per card and style, and opens on a press: a foil pack, a booster, a box with a lid. Each carries the Eurth yurt, as it is.
    - **Foil style:** three kinds of light, each cut to its part of the card with a mask (`src/tool/holo.ts`): beams behind the flag and arms, a hologram made of the nation's own arms, a radiant edge.
    - **Magic style:** a frame per continent (`FRAMES` in `deck-render.ts`), a silver border for Argis and a white one for Aurelia, symbols for power, toughness, keywords and the back's headings, a class line ("Nation — Noble Sage") and one witty skill per nation (`skillOf` in `deck.ts`: a handicap for the mighty, a quiet wonder for the humble).
    - **Top Trumps:** three directions were drawn (Gauges, Retro, Radar) and Stijn put one card together from them: Retro's slanted name band, Radar's tinted ground, a gauge of ten discs per row with the rating in a black disc at its end (gold for the best), and Retro's "Top facts" back. That is now the style in the tool; the three trials and their option are gone. `npm run trumps` writes `out/trumps-versions.html`, the card on every continent's colour.
    - **On a phone** the card is not pinned; once it has scrolled away a small copy waits in the corner and a tap shows it large.
    - **Third round, 23 December 2026 (still not pushed):**
      - **New wrappers, drawn as pictures** (`src/card/wrapper.ts`): a sleeve with a vortex and "EURTH" at head and foot for the foil style, a dark booster with an oval of bronze and a gem for each continent for the spell style, a box with a slanted band and the six signs for the numbers style. The yurt sits in a medallion (white on eurth-blue enamel, gold rim, the nation's name around it). In the continent's colour; Eurth's blue without one. The old pack, its black tabs, its "Press to open" and the box's notch are gone.
      - **The wrapper rips** along a ragged line from top to bottom, upright or slanted, different every time (`src/tool/tear.ts`), with a pale torn rim and a few scraps. **Open it** under the card does the same.
      - **Ratings by Eurth's own tenths** (`DECILES` in `deck.ts`): a 1 is the lowest tenth of Eurth's nations, a 10 the highest, from the nations' statistics as they stood on 23 December 2026. A nation of 12.5 million is now a 3, not a 6. Life expectancy keeps a straight band: the statistics hold none yet. Read the marks again when the statistics have grown.
      - **A steps' bar that stays in view** (`src/tool/SectionBar.svelte`), as Governmint has: each step with its icon in its own colour, the current one bold and underlined in that colour. `@eurth/style` has no such bar (Governmint's is its own); worth proposing there, so the other tools get it.
      - **Save & share in three groups**: the picture (PNG, WebP, Copy picture), the link and the words, the profile file. Export's wiki pictures sit under a heading of their own.
    - **Fourth round, 23 December 2026 (still not pushed):**
      - **The foil card can be read again.** Its light was lying flat over the words (a blend mode inside a masked element mixes with nothing); it now mixes with the card. The hologram keeps to the plate the words sit on, shows only while the card is tilted, and is a plain shield where a nation has no arms. Glitter stays off the flag and arms.
      - **Money in A$** on every card, in its words and its Markdown, once the nation has a continent. Open: what A$ stands for, for the glossary; and whether the profile's GDP (kept as US dollars) is one to one with it.
      - **Signs:** crossed swords, a shield in two halves, two people (no more paw), A$ for money, and a sign for every fact on the backs.
      - **Backs of the foil and spell cards:** the seat count in the hollow of the horseshoe, the chamber named once, facts as tiles that fill the room.
      - **Top Trumps:** the best number is ink on bright gold; its back lists more facts where there is no history.
      - **On a phone, after Stijn tried the test version on his iPhone:** the steps' bar has its icons in Safari (the kit's `max-width: 100%` on pictures left them no width there; each icon now has a width of its own); groups of fields in The facts sit under a rule and a small heading in capitals, as do the groups in Save & share and Export; In the profile is three columns that hold on a narrow screen; the corner copy of the card is under half the screen wide instead of 72 pixels, carries a sign that it opens larger, and steps aside past the tool's last step.
      - Looked at in Safari on the Mac at a phone's width, and in Chrome. Still not on a real phone: with the keyboard up, the corner copy sits behind it on iOS.
    - Still to do here: the examples page (`npm run deck`) still shows the older foil light; the guide, glossary and examples pages don't show the game styles; Safari, Firefox and a real phone.
  - **After Stijn's look at the test version (23 December 2026):** the card pinned in view on a wide screen (not on a phone, where it would cover the field being typed in); six numbered steps; the card style, Turn it over and New pattern under the card; downloads in Save & share; Clear beside Random and Start again; a flag and arms brought as a picture file; Save profile for any card with a name; the continent as a list in step 1, in the order of the alphabet; a clearer mark for what is missing; and a far livelier foil style. The two profile buttons are Card's own here, so that they can carry icons: the lasting home for those icons is `ProfileButtons` in @eurth/profile, which is another repository.
  - **What the other tools write, checked on 22 December 2026** (their code on GitHub, against the schema and Card's reader). Most write exactly what Card reads. Fixed on Card's side: a monarch named by Dynasty now stands where Governmint only gives the office; a timeline made in Time keeps its own era. **For Stijn to pass on, since they are other repositories:**
    - Governmint writes offices, not people: `headOfState` is "Monarch" or "President", `headOfGovernment` "Prime minister", and `legislature` a description ("Elected representatives, two chambers"). The schema asks for the holder's name and the chamber's name.
    - Rank renames a loaded profile's nation to whatever its own nation field holds (`src/ui/Builder.svelte`, `saved`).
    - Time starts a new profile with an empty nation name, and keeps an old `startYear` and `endYear` when the new timeline has none.
    - Dynasty names a new profile after the house when no realm is given.
    - Calendar keeps an old `link` or `daysPerYear` when the new calendar writes none.
    - Wiki's five extra fields are still not in the schema (eurth-profile#3 is open).
    - The profile's schema has a seventeenth section, `seal`, since @eurth/profile 1.1. Card still counts sixteen and shows no seal: the shared example nation has none, so adding it now would take the gold edge from the one complete example. To do with the Seal tool's owner.

- **The launch holds its own door (5 December 2026).** GitHub starts scheduled runs hours late, so `launch.yml` is now scheduled every half hour from noon on 22 December to noon on 24 December, and the suite's doorkeeper (`@eurth/style` 1.16.0) lets the first run that arrives hold the door and open it at 00:00 on the minute. Nothing to do by hand on the night. Still to do once: a rehearsal, `gh workflow run launch.yml -f rehearsal=+4`, which walks the whole path with a pretend door and deploys nothing.
- **Keep the infobox alike in both tools.** `src/card/wiki/` is a copy of eurth-wiki's `src/wiki/` (fields, model, infobox, and the reading half of profile). When Wiki's changes, copy it again and remake the fixtures with Wiki's own code (how is at the top of `tests/infobox.test.ts`). Two copies are fine for two tools; if a third needs it, move it into @eurth/profile and have both import it. Ask Stijn first: that changes other repositories.
- **Wiki's design, before the door.** A profile saved in Wiki carries its whole infobox in `wiki.link`. Card reads it only from a link to Wiki's own address, and takes that address from the tools that have launched when the site is built, so a build before 23 December doesn't read it (the tests do, with the address given). Nothing to do: Card's door opens a day after Wiki's.
- **Firefox, and Safari on a phone.** The export check runs in Chrome. Safari 27.2 on the Mac was tried by hand on 28 November 2026: link preview, story and wide each came out at their exact size with the flag drawn, and a WebP asked for came back as a PNG, named `.png`, with a line saying so. Firefox and an iPhone have not been tried; do both before the door.
- **Phones.** Check the tool at phone width with a story card: the preview is held to most of the window's height.
- **The door.** The launch workflow starts at 22:30 UTC on 23 December and deploys at 00:00 Brussels on the 24th. If it hasn't started by 22:45 UTC, start it by hand. Afterwards delete `.github/workflows/launch.yml`.
- **After the door:** submit the sitemap, and post the card of a real Eurth nation on the forum, once its player agrees.

### Later (not in v1; ask Stijn before any of it)

- **Per-card link previews.** A Worker that draws the card's picture from the link alone and keeps nothing personal. Measured on 14 November 2026: it needs 58 to 105 ms of CPU a picture, and the Workers Free plan allows 10 (`tools/measure-preview/`). So not as things are; it must never cost money. A smaller step that would fit: the Worker rewrites only the preview's title and description for a card (a millisecond or so), keeping the generic picture. That still makes every visit to the start page count against the account's 100,000 Worker requests a day, so it needs a decision of its own.
- **eurth.org.** In v1 a card link previews in forum posts through Open Graph, with the generic picture, and the Share dialog opens a pre-filled new topic. Later, "Save to my nation": the card and its infobox into the member's factbook post, signed in with eurth.org. Two ways in: DiscourseConnect (eurth.org as the identity provider; it needs a setting and a secret on the forum, so a Worker to hold it) or Discourse user API keys (the member approves Card in the forum's own dialogue; the key stays in the page for the visit, and no server is needed). User API keys fit "nothing stored" better; either needs the forum's admins to allow it.
- **IIWiki.** In v1: copy the wikitext, upload the pictures by hand, with file names that already match; the map is the one picture the infobox asks for that no tool draws. Deeper integration (a one-click upload, a gadget, a shared template for cards) needs the IIWiki admins.
- **An SVG download of the card.** Left out because the card's fonts are the device's own, so the same file would look different elsewhere. It could come back with the text turned into outlines.

## 24 December 2026: 1.0.0, at the door

The first version, as it stands in the repository.

- **A card from a profile.** Load a profile file (the picker, or dropped anywhere on the page). The card fills from whatever the sixteen sections hold: flag, arms, name and motto; the six key facts (capital, population, government, head of state, GDP, currency) and up to eight more where there is room; a seat chart; a timeline. Nothing is left as an empty box: a name alone makes a card.
- **What's missing, and where to get it.** A list of the sixteen sections says which are on the card and, for each that isn't, links to the tool that fills it, once that tool has launched.
- **Random.** An invented nation, dealt as a card: a name put together from syllables, a flag, and each other part of a profile more often than not, so no two are filled alike. About one in twelve has everything and earns the gold edge. It asks once before it replaces a nation the visitor brought or changed.
- **Six formats, three layouts, two themes.** Link preview 1200 x 630, square 1080 x 1080, portrait 1080 x 1350, story 1080 x 1920, pin 1000 x 1500 and wide 1600 x 900; Classic, Banner and Ledger; Night and Light. A card shows as much as fits, draws things closer before it drops a key fact, and says less larger.
- **In-world.** The card carries no Eurth logo, only the line "card.eurth.org".
- **Taking a card away.** The picture, as PNG and WebP at the format's exact size, beside the card. "Save & share": Copy link, the Share dialog with a forum topic already written, Copy picture, Copy description, Copy Markdown, and the profile file, with the name, capital and motto typed here written to `identity` and nothing else touched. "Export": the card as text, to read, copy or download: Markdown (the facts as a table, the seats, the history, the link), the wiki infobox and JSON.
- **The wiki infobox.** In the Export card: `{{Infobox country}}` wikitext for IIWiki, the same as wiki.eurth.org writes for the same profile, to the character. A loaded profile is read as Wiki reads it, the design it saved there included, so the infobox holds fields the card has no room for; a card from a link writes the infobox from what the card knows. Beside it, the flag and arms as files under the names the infobox asks for (the drawing itself for a name ending in .svg, a PNG otherwise). Whatever a profile holds stays inside its own parameter.
- **Sharing without storage.** The link holds a compressed copy of just the card's data (`?c=1.…`), about 1,400 characters for a full nation. Past 2,000 the tool says the link is long; past 8,000 it says the card is too big for a link and offers one without the arms or the flag.
- **Someone else's input.** A profile and a link go through one reader that trusts neither. Text is always escaped; the flag and arms only ever go into an image.
- **The card in words.** A written description of every card, as the picture's alternative text and for copying.
- **Delight.** The card is dealt onto the table and flips, with a soft sound if sound is on and nothing for reduced motion. A profile with all sixteen sections filled earns a gold edge, the count "16 of 16", and "A complete nation. The wurld salutes you."
- **Pages.** The card maker, in numbered sections; a guide to filling a profile tool by tool, with a contents column and cards drawn at each stage; a glossary of 26 terms, ten of them with a picture; and four example nations as tiles. Every picture is drawn when the site is built, by the maker's own code, and opens in the maker.
- **A mark of its own.** A gold-edged fact card, dealt over another, flying the Eurth yurt: in front of the name on every page, and as the favicon, the home-screen icon and the mark on the sharing image.
- **About, in Card's own words.** The About window that comes with every page (@eurth/style 1.15) says what Card does in two paragraphs written for it (`about` in `eurth.config.mjs`), where the search description stood in before. Card has no keyboard shortcuts of its own, so the window lists only the suite's two. Added on 2 December 2026.
- **Link previews** use the site's generic picture: drawing one for each card costs ten times what the Workers Free plan allows.

## Not planned

- **Storing cards, accounts, or a gallery.** A card lives in its link, its picture or the profile file. Nothing is kept anywhere.
- **Editing other tools' sections.** Card reads everything and writes only `identity`. To change the flag, open the tool that made it; the list on the page links to each tool.
- **A gold token of the card's own.** The gold edge uses the kit's `caution-text`, in both themes. Decided on 16 November 2026: it reads as gold on the card, and one colour fewer in the kit is one fewer to keep in step.
- **The Eurth logo on the card.** The card is in-world material. It carries only the line "card.eurth.org".
- **Anything that could bill.** No paid Workers plan, no image service, no storage. If per-card previews don't fit the Free plan, they don't ship.
