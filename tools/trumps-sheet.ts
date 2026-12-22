// The Top Trumps style as Stijn put it together from three trials (23 December 2026), front
// and back, on every continent's colour. Writes out/trumps-versions.html, a page that needs
// nothing else.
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

function pair(data: CardData, continent: ContinentId): string {
  const name = displayName(data);
  const place = CONTINENTS.find((entry) => entry.id === continent)?.name ?? '';
  const face = (side: 'front' | 'back'): string =>
    `<img src="${dataAddress(renderDeck(data, { style: 'trumps', side, continent }).svg)}" alt="${escape(`${name}, the ${side}`)}" width="750" height="1050" loading="lazy">`;
  return `<figure class="pair"><div class="faces">${face('front')}${face('back')}</div><figcaption>${escape(name)} · ${escape(place)}</figcaption></figure>`;
}

const row = (cards: readonly (readonly [CardData, ContinentId])[]): string => `<div class="pairs">\n${cards.map(([data, continent]) => pair(data, continent)).join('\n')}\n</div>`;

const sections = `<section>
<h2>Three nations</h2>
<p>One with every section filled, one half filled, one with almost nothing.</p>
${row([[full, 'EU'], [half, 'AU'], [thin, 'AL']])}
</section>
<section>
<h2>The other continents</h2>
<p>The same nation on the four colours not shown above. Argis is white on the wiki and silver here.</p>
${row([[full, 'AN'], [full, 'AR'], [full, 'MA'], [full, 'TH']])}
</section>`;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Top Trumps: the combined version</title>
<meta name="claude:search" content="The Top Trumps card style of Card, Eurth\'s country fact card maker, combined from three trial designs: a slanted name band, a tinted ground, six rows with a gauge of ten discs and a rating disc, and a Top facts back. Shown front and back for three nations and on all seven continents\' colours. For review.">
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
<h1>Top Trumps: the combined version</h1>
<p>Put together from the three trials as asked: the slanted name band of the second, the tinted ground of the third, the gauges of the first as rows of discs, each row’s rating in a black disc at its end, and the second’s “Top facts” back on the third’s ground. The best number has a gold edge and a gold disc.</p>
<p class="note">This is now the Top Trumps style in the test version of the tool; the three trials are gone from the code.</p>
${sections}
</main>
</body>
</html>
`;
writeFileSync(new URL('trumps-versions.html', out), html);
console.log(`out/trumps-versions.html written: ${(html.length / 1e6).toFixed(1)} MB.`);
