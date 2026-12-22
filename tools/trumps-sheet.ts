// Three directions for the Top Trumps style, side by side, for Stijn to choose from and build
// on (23 December 2026). Each is drawn by the card engine (DeckOptions.variant); none is in the
// tool yet. Writes out/trumps-versions.html, a page that needs nothing else.
//
//   npm run trumps

import { mkdirSync, writeFileSync } from 'node:fs';
import { CONTINENTS, type ContinentId } from '../src/card/deck.ts';
import { renderDeck } from '../src/card/deck-render.ts';
import { EXAMPLES } from '../src/card/examples.ts';
import { displayName, type CardData } from '../src/card/model.ts';
import { readCard } from '../src/card/read.ts';
import { dataAddress, escape } from '../src/card/render.ts';

const out = new URL('../out/', import.meta.url);
mkdirSync(out, { recursive: true });

const nations = EXAMPLES.map((entry) => readCard(entry.profile));
const full = nations[0]!;
const half = nations[1] ?? full;
const thin = nations[nations.length - 1] ?? full;

const VERSIONS = [
  {
    variant: 1,
    name: 'Gauges',
    front: 'A dark card. Each number sits on its own plate with a symbol and a gauge of ten steps, so strength shows at a glance. A star marks the best number.',
    back: 'Three tiles: the seats as a hemicycle, the history as a line of years from left to right, the facts two to a row.',
  },
  {
    variant: 2,
    name: 'Retro',
    front: 'A white card with a slanted name band and a sunburst behind the pictures. Each row has a medallion and its rating in a disc; the best one is gold.',
    back: '"Top facts": the best card to play in a starburst, "Did you know?" with the facts, the years on flags down a line, and the seats as one bar with the majority marked.',
  },
  {
    variant: 3,
    name: 'Radar',
    front: 'An overall score in a shield (every rating averaged, out of 100), then six tiles, three to a row, each with its rating large. The best tile has a gold edge.',
    back: 'A six-sided chart of the nation’s strengths, the further out the stronger, then the seats as a bar and the history as a list.',
  },
] as const;

function pair(data: CardData, variant: 1 | 2 | 3, continent: ContinentId): string {
  const name = displayName(data);
  const place = CONTINENTS.find((entry) => entry.id === continent)?.name ?? '';
  const face = (side: 'front' | 'back'): string =>
    `<img src="${dataAddress(renderDeck(data, { style: 'trumps', side, continent, variant }).svg)}" alt="${escape(`${name}, version ${variant}, the ${side}`)}" width="750" height="1050" loading="lazy">`;
  return `<figure class="pair"><div class="faces">${face('front')}${face('back')}</div><figcaption>${escape(name)} · ${escape(place)}</figcaption></figure>`;
}

const sections = VERSIONS.map(
  (version) => `<section>
<h2>${version.variant}. ${version.name}</h2>
<p><strong>Front.</strong> ${escape(version.front)}</p>
<p><strong>Back.</strong> ${escape(version.back)}</p>
<div class="pairs">
${pair(full, version.variant, 'EU')}
${pair(half, version.variant, 'AU')}
${pair(thin, version.variant, 'AL')}
</div>
</section>`,
).join('\n');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Top Trumps: three versions</title>
<meta name="claude:search" content="Three design directions for the Top Trumps card style of Card, Eurth's country fact card maker: Gauges, Retro and Radar. Each shown front and back for a full profile, a half-filled one and a nearly empty one, on three continents' colours. For review; none is in the tool yet.">
<style>
:root{color-scheme:light dark;--ground:#f2f1ee;--ink:#1c1d21;--muted:#4a4e57;--line:#c9ccd1}
@media (prefers-color-scheme:dark){:root{--ground:#002b36;--ink:#fcf6e1;--muted:#bac1b5;--line:#476068}}
*{box-sizing:border-box}
body{margin:0;padding:24px 20px 80px;background:var(--ground);color:var(--ink);font:17px/1.5 system-ui,Arial,sans-serif}
main{max-width:1280px;margin:0 auto}
h1{font-size:34px;line-height:1.15;margin:0 0 8px}
h2{font-size:26px;margin:52px 0 8px;padding-top:20px;border-top:1px solid var(--line)}
p{margin:0 0 10px;max-width:75ch}
.note{color:var(--muted)}
.pairs{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:32px 28px;margin-top:20px}
.pair{margin:0}
.faces{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.faces img{display:block;width:100%;height:auto;border-radius:4.8% / 3.4%}
figcaption{margin-top:10px;font-size:15px;color:var(--muted);text-align:center}
</style>
</head>
<body>
<main>
<h1>Top Trumps: three versions</h1>
<p>Three directions to choose from and build on, each with a front and a back of its own. All three are drawn by Card’s own engine from the same profile; none is in the tool yet.</p>
<p class="note">Each version is shown three times: a nation with every section filled (Europa’s purple), one half filled (Aurelia’s yellow) and one with almost nothing (Alharu’s black). The six numbers and their order are the same in all of them. Tell me which to take further, or which parts to combine.</p>
${sections}
</main>
</body>
</html>
`;
writeFileSync(new URL('trumps-versions.html', out), html);
console.log(`out/trumps-versions.html written: ${(html.length / 1e6).toFixed(1)} MB.`);
