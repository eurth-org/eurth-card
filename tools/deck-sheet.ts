// The game-card styles on one page, to look over by eye before any of it goes into the tool:
// every example nation in every style, front and back, tilting and flipping as it will, and one
// nation in all seven continent colours. Drawn by the tool's own engine (src/card/deck*.ts).
//
// Run: npm run deck. Writes out/card-styles.html: one file with everything in it, to open in a
// browser straight from disk. Nothing in it is loaded from anywhere else.
//
// The tilt is hover-tilt (Simon Goellner, MPL-2.0), unchanged, as its web component. The shine,
// the glare and the flip are Card's own CSS, written for this page: none of it is taken from
// pokemon-cards-css, which is GPL-3.0.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CONTINENTS, STYLES, type ContinentId, type StyleId } from '../src/card/deck.ts';
import { contrast, paletteOf, renderDeck } from '../src/card/deck-render.ts';
import { EXAMPLES } from '../src/card/examples.ts';
import { displayName, type CardData } from '../src/card/model.ts';
import { randomCard, seeded } from '../src/card/random.ts';
import { readCard } from '../src/card/read.ts';
import { dataAddress, escape } from '../src/card/render.ts';

const out = new URL('../out/', import.meta.url);
mkdirSync(out, { recursive: true });
const tilt = readFileSync(new URL('../node_modules/hover-tilt/dist/hover-tilt.js', import.meta.url), 'utf8');

// Each example nation on a continent of its own, so the page shows several colours at once.
const HOME: Record<string, ContinentId> = { calderwyn: 'EU', teland: 'MA', vantmoor: 'TH', hesperwick: 'AU' };

function card(data: CardData, style: StyleId, continent: ContinentId | undefined, seed?: number, caption?: string): string {
  const size = '';
  const name = displayName(data);
  const title = STYLES.find((entry) => entry.id === style)?.name ?? style;
  const place = CONTINENTS.find((entry) => entry.id === continent)?.name;
  const face = (side: 'front' | 'back'): string => dataAddress(renderDeck(data, { style, continent, side, seed }).svg);
  const label = `${name}, ${title} card${place ? `, ${place}` : ''}`;
  return `<figure class="slot ${size}">
  <hover-tilt class="tilt" tilt-factor="1.5" scale-factor="1.07" glare-intensity="0" shadow shadow-blur="28" exit-delay="120">
    <button type="button" class="card ${style}" aria-pressed="false" aria-label="${escape(label)}: the front. Press to turn it over.">
      <span class="flip">
        <span class="face front"><img src="${face('front')}" alt="" width="750" height="1050"><span class="iris"></span><span class="foil"></span><span class="sparkle"></span><span class="glare"></span><span class="sweep"></span></span>
        <span class="face back"><img src="${face('back')}" alt="" width="750" height="1050" loading="lazy"><span class="glare"></span></span>
      </span>
    </button>
  </hover-tilt>
  <figcaption>${caption ? escape(caption) : `${escape(name)}${place ? ` · ${escape(place)}` : ' · no continent'}`}</figcaption>
</figure>`;
}

const css = `
:root{color-scheme:light dark;--ground:#f2f1ee;--ink:#1c1d21;--muted:#4a4e57;--line:#c9ccd1;--raised:#fff}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--ground:#002b36;--ink:#fcf6e1;--muted:#bac1b5;--line:#476068;--raised:#0d353f}}
:root[data-theme="dark"]{--ground:#002b36;--ink:#fcf6e1;--muted:#bac1b5;--line:#476068;--raised:#0d353f}
*{box-sizing:border-box}
body{margin:0;padding:24px 20px 80px;background:var(--ground);color:var(--ink);font:17px/1.5 system-ui,Arial,sans-serif}
main{max-width:1240px;margin:0 auto}
h1{font-size:34px;line-height:1.15;margin:0 0 8px}
h2{font-size:24px;margin:56px 0 4px;padding-top:20px;border-top:1px solid var(--line)}
p{margin:0 0 12px;max-width:70ch}
.note{color:var(--muted)}
kbd{font:inherit;border:1px solid var(--line);border-radius:6px;padding:0 6px;background:var(--raised)}
.row{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:36px 28px;margin-top:20px}
.row.seven{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:28px 18px}
.slot{margin:0}
figcaption{margin-top:12px;font-size:15px;color:var(--muted);text-align:center}
table{border-collapse:collapse;margin-top:12px;font-size:15px}
th,td{text-align:left;padding:6px 14px 6px 0;border-bottom:1px solid var(--line)}
.chip{display:inline-block;width:22px;height:22px;border-radius:4px;border:1px solid var(--ink);vertical-align:middle;margin-right:6px}

/* The card: a real button, so a click, Enter or Space turns it over. */
.tilt{display:block;perspective:900px;border-radius:4.8% / 3.4%}
.card{display:block;width:100%;padding:0;border:0;background:none;cursor:pointer;border-radius:4.8% / 3.4%;aspect-ratio:750/1050;position:relative;transform-style:preserve-3d;-webkit-tap-highlight-color:transparent}
.card:focus-visible{outline:3px solid var(--ink);outline-offset:6px}
.flip{position:absolute;inset:0;display:block;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.2,.8,.25,1.1)}
.card[aria-pressed="true"] .flip{transform:rotateY(180deg)}
.face{position:absolute;inset:0;display:block;overflow:hidden;border-radius:4.8% / 3.4%;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.face.back{transform:rotateY(180deg)}
.face img{display:block;width:100%;height:100%}
.face>span{position:absolute;inset:0;pointer-events:none;opacity:0}

/* hover-tilt hands down where the pointer is (0 to 1 each way) and how far the card has woken
   up (0 to 1). Everything below is drawn from those three numbers. */
.card{--x:var(--hover-tilt-x,.5);--y:var(--hover-tilt-y,.5);--on:var(--hover-tilt-opacity,0)}

/* Every style: a soft light that follows the pointer, as on a card under a lamp. */
.glare{background:radial-gradient(circle at calc(var(--x)*100%) calc(var(--y)*100%),rgb(255 255 255/.55) 0%,rgb(255 255 255/.18) 22%,rgb(0 0 0/.22) 90%);mix-blend-mode:overlay;opacity:calc(var(--on)*.85)!important}
.face.back .glare{transform:scaleX(-1)}

/* The Pokemon style only: four layers. iris, a soft rainbow multiplied into the pale plates;
   foil, saturated bars and fine lines dodged into the colour; sparkle, glitter where the light
   falls; sweep, a glint that crosses the card while nobody is touching it. */
.holo .iris{background:linear-gradient(calc(110deg + (var(--x) - .5)*60deg),hsl(340 100% 82%),hsl(40 100% 80%),hsl(90 90% 80%),hsl(170 90% 78%),hsl(220 100% 84%),hsl(280 100% 85%),hsl(340 100% 82%));background-size:220% 220%;background-position:calc(var(--x)*100%) calc(var(--y)*100%);mix-blend-mode:multiply;opacity:calc(.1 + var(--on)*.6)!important}
.holo .foil{background-image:repeating-linear-gradient(0deg,rgb(255 255 255/.14) 0 1px,transparent 1px 4px),repeating-linear-gradient(calc(120deg + (var(--x) - .5)*50deg),hsl(350 100% 60%) 0%,hsl(35 100% 58%) 8%,hsl(60 100% 60%) 16%,hsl(140 90% 50%) 24%,hsl(190 100% 55%) 32%,hsl(250 100% 68%) 40%,hsl(300 100% 62%) 46%,hsl(350 100% 60%) 52%);background-size:100% 100%,300% 300%;background-position:0 0,calc(10% + var(--x)*80%) calc(10% + var(--y)*80%);background-blend-mode:overlay;mix-blend-mode:color-dodge;filter:brightness(.75) contrast(1.6) saturate(1.4);opacity:calc(.1 + var(--on)*.46)!important}
.holo .sparkle{background-image:radial-gradient(circle,rgb(255 255 255/.95) 0 1.2px,transparent 1.8px),radial-gradient(circle,rgb(255 255 255/.85) 0 .9px,transparent 1.4px),radial-gradient(circle,rgb(255 255 255/.95) 0 1.7px,transparent 2.4px);background-size:23px 29px,17px 13px,41px 37px;background-position:calc(var(--x)*18px) calc(var(--y)*18px),calc(var(--x)*-26px) calc(var(--y)*22px),calc(var(--y)*30px) calc(var(--x)*-16px);-webkit-mask-image:radial-gradient(circle at calc(var(--x)*100%) calc(var(--y)*100%),#000 0%,rgb(0 0 0/.4) 34%,transparent 68%);mask-image:radial-gradient(circle at calc(var(--x)*100%) calc(var(--y)*100%),#000 0%,rgb(0 0 0/.4) 34%,transparent 68%);mix-blend-mode:color-dodge;opacity:var(--on)!important}
.holo .face>.glare{opacity:var(--on)!important}
.holo .sweep{background:linear-gradient(105deg,transparent 42%,rgb(255 255 255/.6) 50%,transparent 58%);background-size:260% 100%;background-repeat:no-repeat;mix-blend-mode:overlay;opacity:calc(1 - var(--on))!important;animation:sweep 6s ease-in-out infinite}
@keyframes sweep{0%,55%{background-position:140% 0}100%{background-position:-40% 0}}

/* No tilt, no shine, an instant flip: for anyone who has asked for less motion. */
@media (prefers-reduced-motion:reduce){.flip{transition:none}.face>span{display:none}}
`;

const script = `
for (const card of document.querySelectorAll('.card')) {
  card.addEventListener('click', () => {
    const turned = card.getAttribute('aria-pressed') !== 'true';
    card.setAttribute('aria-pressed', String(turned));
    card.setAttribute('aria-label', card.getAttribute('aria-label').replace(turned ? ': the front.' : ': the back.', turned ? ': the back.' : ': the front.'));
  });
}
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  for (const tilt of document.querySelectorAll('hover-tilt')) { tilt.setAttribute('tilt-factor', '0'); tilt.setAttribute('scale-factor', '1'); tilt.removeAttribute('shadow'); }
}
`;

const nations = EXAMPLES.map((example) => ({ id: example.id, data: readCard(example.profile) }));
const full = nations[0]!.data;
const random = [11, 42, 77].map((seed) => randomCard(seeded(seed)));

let html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Card style examples</title>
<meta name="claude:search" content="A review page of trading-card styles for a country fact card maker. It shows invented nations as upright game cards in three styles and seven continent colours. Move the pointer over a card to tilt it and click to turn it over; one style has a holographic foil shine. A contact sheet of card designs, with a table of colour contrast.">
<style>${css}</style>
<main>
<h1>Card styles: examples for review</h1>
<p>Three game-card styles for Card, drawn by the tool's own engine on the branch <code>card-styles</code>. Not in the tool yet, and not live. The names are Stijn's working titles.</p>
<p><strong>Try:</strong> move the pointer over a card to tilt it. Click it, or tab to it and press <kbd>Enter</kbd> or <kbd>Space</kbd>, to turn it over. Only the Pokemon style has the rainbow shine and glitter. With reduced motion switched on, nothing tilts or shines and the flip is instant.</p>`;

for (const style of STYLES) {
  html += `<h2>${escape(style.name)}</h2><p class="note">${escape(style.about)}</p><div class="row">`;
  for (const nation of nations) html += card(nation.data, style.id, HOME[nation.id]);
  html += '</div>';
}

html += `<h2>The Magic frame, dealt again</h2><p class="note">The frame of the Magic style carries a natural pattern in the continent's colour: leaves, veins, ripples, pebbles or bark. A number picks it, so the same card always looks the same; in the tool a button will deal a new one and the link will remember it. Here is one nation with eight of them.</p><div class="row">`;
for (const [index, continent] of (['EU', 'MA', 'TH', 'AU', 'AN', 'AL', 'AR', 'EU'] as const).entries()) html += card(nations[2]!.data, 'arcane', continent, index + 1, `Pattern ${index + 1}`);
html += '</div>';

html += `<h2>The seven continents</h2><p class="note">One nation, Calderwyn, in each continent's colour from the wiki, and with none chosen. The two letters in the badge say which continent it is, so the colour is never the only cue.</p>`;
for (const style of STYLES) {
  html += `<p><strong>${escape(style.name)}</strong></p><div class="row seven">`;
  for (const continent of CONTINENTS) html += card(full, style.id, continent.id);
  html += card(full, style.id, undefined);
  html += '</div>';
}

html += `<h2>Random nations</h2><p class="note">What the Random button deals: invented nations, some with little in their profile. Each on Alharu (black), Argis (silver) or Antargis (cyan), the three hardest colours.</p><div class="row">`;
random.forEach((data, index) => {
  for (const style of STYLES) html += card(data, style.id, (['AL', 'AR', 'AN'] as const)[index]);
});
html += '</div>';

html += `<h2>How each colour is made readable</h2><p class="note">The wiki's colour fills the frame. Lines and rings use a deepened version where the colour is too pale to show on paper, and words sit on a pale panel. The numbers are contrast ratios: words need 7 or more, lines 3 or more.</p>
<table><tr><th>Continent</th><th>Wiki colour</th><th>Frame</th><th>Lines</th><th>Panel</th><th>Words on panel</th><th>Lines on panel</th></tr>`;
for (const continent of CONTINENTS) {
  const palette = paletteOf(continent.colour);
  const chip = (colour: string): string => `<span class="chip" style="background:${colour}"></span>${colour}`;
  html += `<tr><td>${continent.id} ${escape(continent.name)}</td><td>${continent.word}</td><td>${chip(palette.fill)}</td><td>${chip(palette.edge)}</td><td>${chip(palette.panel)}</td>` +
    `<td>${contrast('#3b4048', palette.panel).toFixed(1)}</td><td>${contrast(palette.edge, palette.panel).toFixed(1)}</td></tr>`;
}
html += `</table>
</main>
<script type="module">${tilt.replace(/<\/script/g, '<\\/script')}</script>
<script type="module">${script}</script>
</html>`;

writeFileSync(new URL('card-styles.html', out), html);
console.log(`out/card-styles.html written: ${(html.length / 1024 / 1024).toFixed(1)} MB, ${nations.length * STYLES.length + STYLES.length * (CONTINENTS.length + 1) + random.length * STYLES.length} cards.`);
