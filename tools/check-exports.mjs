// Does every format export at its exact size? This opens the built site in the Chrome on this
// machine, presses the PNG and WebP buttons for every layout and format, and reads each
// downloaded file's size from its own bytes. It also loads a full profile and opens a card
// from its link, to see the tool through from end to end.
//
//   npm run build && npm run exports
//
// Set CHROME to the browser's path if it isn't where Playwright looks.
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer as createVite } from 'vite';

const dist = 'dist';
if (!existsSync(join(dist, 'index.html'))) {
  console.error('No built site in dist/. Run "npm run build" first.');
  process.exit(2);
}

// The engine is TypeScript; Vite reads it for us, as it does for the site.
const vite = await createVite({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const { FORMATS, LAYOUTS } = await vite.ssrLoadModule('/src/card/formats.ts');
const { pictureSize } = await vite.ssrLoadModule('/src/card/picture-size.ts');
await vite.close();

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = createServer((request, response) => {
  let file = join(dist, decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const found = file.startsWith(dist) && existsSync(file);
  response.writeHead(found ? 200 : 404, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  if (found) createReadStream(file).pipe(response);
  else response.end();
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
const address = /** @type {import('node:net').AddressInfo} */ (server.address());
const home = `http://127.0.0.1:${address.port}`;

const folder = mkdtempSync(join(tmpdir(), 'card-exports-'));
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
let failures = 0;
const fail = (message) => {
  failures += 1;
  console.error(`  FAILED: ${message}`);
};

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

  const exportAll = async (label) => {
    let checked = 0;
    for (const layout of LAYOUTS) {
      await page.locator(`input[name="layout"][value="${layout.id}"]`).check({ force: true });
      for (const format of FORMATS) {
        await page.locator('#format').selectOption(format.id);
        for (const [button, type] of [['PNG', 'png'], ['WebP', 'webp']]) {
          const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button, exact: true }).click()]);
          const file = join(folder, download.suggestedFilename());
          await download.saveAs(file);
          const size = pictureSize(new Uint8Array(readFileSync(file)));
          checked += 1;
          const right = size && size.type === type && size.width === format.width && size.height === format.height;
          if (!right) fail(`${label}, ${layout.name}, ${format.name} as ${button}: wanted ${type} ${format.width} x ${format.height}, got ${size ? `${size.type} ${size.width} x ${size.height}` : 'no picture'} (${download.suggestedFilename()})`);
          if (!download.suggestedFilename().endsWith(`-card-${format.id}.${type}`)) fail(`an odd file name: ${download.suggestedFilename()}`);
        }
      }
    }
    console.log(`${label}: ${checked} pictures, ${LAYOUTS.length} layouts x ${FORMATS.length} formats x PNG and WebP, each at its exact size.`);
  };

  // 1. The example on the table when the page opens.
  await page.goto(`${home}/`, { waitUntil: 'networkidle' });
  if (!(await page.locator('#sections-title').textContent())?.includes('8 of 10')) fail('the example should show 8 of 10 sections');
  await exportAll('The example');

  // 2. A full profile, loaded as a visitor would: every section, the gold edge, the toast.
  const profile = fileURLToPath(new URL('../node_modules/@eurth/profile/examples/calderwyn.eurth.json', import.meta.url));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Load profile' }).first().click()]);
  await chooser.setFiles(profile);
  await page.locator('.eu-toast').filter({ hasText: 'A complete nation. The wurld salutes you.' }).waitFor({ timeout: 5000 }).catch(() => fail('no toast for a complete nation'));
  if (!(await page.locator('#sections-title').textContent())?.includes('10 of 10')) fail('a full profile should show 10 of 10 sections');
  if (!(await page.locator('#result-title').textContent())?.includes('Kingdom of Calderwyn')) fail('the card should carry the loaded nation\'s name');
  if (!new URL(page.url()).searchParams.get('c')?.startsWith('1.')) fail('the address should hold the card once a profile is loaded');
  await exportAll('A full profile');

  // The flag is in the exported picture, not just in the preview: look at a pixel of it.
  await page.locator('input[name="layout"][value="banner"]').check({ force: true });
  await page.locator('#format').selectOption('preview');
  const [flagged] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PNG', exact: true }).click()]);
  const flagFile = join(folder, 'flag-check.png');
  await flagged.saveAs(flagFile);
  // Calderwyn's flag is mostly one blue (#123a5a), and in the Banner layout it fills a good part
  // of a link preview: count how much of the picture is that blue.
  const share = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    let blue = 0;
    for (let at = 0; at < data.length; at += 4) {
      if (Math.abs(data[at] - 0x12) < 10 && Math.abs(data[at + 1] - 0x3a) < 10 && Math.abs(data[at + 2] - 0x5a) < 10) blue += 1;
    }
    return blue / (data.length / 4);
  }, readFileSync(flagFile).toString('base64'));
  if (share < 0.06) fail(`the flag is missing from the exported picture (only ${(share * 100).toFixed(1)}% of it is the flag's blue)`);
  else console.log(`The flag is in the exported picture (${(share * 100).toFixed(0)}% of it is the flag's blue).`);

  // Export: the card as text. The wiki infobox is the same wikitext Wiki writes, copied whole,
  // with the pictures under the names it asks for; Markdown comes first and ends with the link.
  const expected = readFileSync(fileURLToPath(new URL('../tests/fixtures/infobox/calderwyn.wiki', import.meta.url)), 'utf8').trimEnd();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const exported = page.locator('section[aria-labelledby="export-title"]');
  const text = exported.locator('textarea');
  const markdown = await text.inputValue();
  if (!markdown.startsWith('# Kingdom of Calderwyn\n')) fail('Export should open on Markdown, with the nation\'s name as its heading');
  if (!markdown.includes('| Capital | Haldermouth |')) fail('the Markdown should hold the facts as a table');
  if (!markdown.trimEnd().endsWith(`](${page.url()})`)) fail('the Markdown should end with the card\'s own link');
  await exported.locator('input[type="radio"][value="wikitext"]').check({ force: true });
  if ((await text.inputValue()) !== expected) fail('the wiki infobox on the page is not the one Wiki writes for the same profile');
  await exported.getByRole('button', { name: 'Copy text' }).click();
  await exported.getByRole('button', { name: 'Copied' }).waitFor({ timeout: 5000 }).catch(() => fail('Copy text should say it copied'));
  if ((await page.evaluate(() => navigator.clipboard.readText())) !== expected) fail('Copy text should put the whole infobox on the clipboard');
  const [wikitext] = await Promise.all([page.waitForEvent('download'), exported.getByRole('button', { name: 'Download as Wiki infobox' }).click()]);
  if (wikitext.suggestedFilename() !== 'kingdom-of-calderwyn-card.txt') fail(`the infobox should download as a text file, got "${wikitext.suggestedFilename()}"`);
  const wikitextFile = join(folder, wikitext.suggestedFilename());
  await wikitext.saveAs(wikitextFile);
  if (readFileSync(wikitextFile, 'utf8') !== expected) fail('the downloaded infobox should be the one on the page');
  for (const [button, name] of [['Flag', 'Flag of Calderwyn.svg'], ['Arms', 'Coat of arms of Calderwyn.svg']]) {
    const [download] = await Promise.all([page.waitForEvent('download'), exported.getByRole('button', { name: button, exact: true }).click()]);
    if (download.suggestedFilename() !== name) fail(`${button} for the wiki: wanted the file "${name}", got "${download.suggestedFilename()}"`);
    if (!expected.includes(`= ${name}\n`)) fail(`the infobox should ask for "${name}"`);
    const file = join(folder, download.suggestedFilename());
    await download.saveAs(file);
    if (!readFileSync(file, 'utf8').includes('<svg')) fail(`${button} for the wiki: the file should be the drawing itself`);
  }
  await exported.locator('input[type="radio"][value="json"]').check({ force: true });
  try {
    const data = JSON.parse(await text.inputValue());
    if (data.name !== 'Kingdom of Calderwyn' || data.sections.length !== 16) fail('the JSON should hold the card\'s name and its sixteen sections');
  } catch {
    fail('the JSON export should be JSON');
  }
  console.log(`Export: Markdown with the card's link, the wiki infobox as Wiki writes it (${expected.split('\n').length - 2} lines) with its flag and arms under its own names, and JSON.`);

  // 3. A card opened from its link, as someone following a shared link would.
  const link = page.url();
  const second = await context.newPage();
  await second.goto(link, { waitUntil: 'networkidle' });
  await second.locator('#result-title').filter({ hasText: 'Kingdom of Calderwyn' }).waitFor({ timeout: 5000 }).catch(() => fail('a card link should open its card'));
  if (!(await second.locator('#sections-title').textContent())?.includes('10 of 10')) fail('a card from a link should know its sections');
  if (!(await second.locator('input[name="layout"][value="banner"]').isChecked())) fail('a card from a link should keep its layout');
  // "Export" stands under the card, in a block that is pinned on a wide screen: the steps' bar
  // takes the visitor there, and this checks that it does.
  await second.locator('[data-steps-bar] a[href="#step-export"]').click();
  await second.waitForFunction(() => { const box = document.getElementById('step-export')?.getBoundingClientRect(); return box && box.top >= 0 && box.top < innerHeight / 2; }, null, { timeout: 5000 }).catch(() => fail('the steps\' bar should bring Export into view'));
  await second.locator('section[aria-labelledby="export-title"] input[type="radio"][value="wikitext"]').check({ force: true });
  if ((await second.locator('section[aria-labelledby="export-title"] textarea').inputValue()) !== expected) fail('a card from a link should write the same wiki infobox as its profile');
  console.log(`A card opens from its link (${link.length} characters), and writes the same infobox.`);
  await second.close();

  // 4. A link that holds nothing readable falls back to the example, and says so.
  const third = await context.newPage();
  await third.goto(`${home}/?c=1.nonsense`, { waitUntil: 'networkidle' });
  await third.locator('.eu-toast').filter({ hasText: "doesn't hold a card" }).waitFor({ timeout: 5000 }).catch(() => fail('no word about an unreadable link'));
  await third.close();

  // 5. Random: an invented nation straight away while there is nothing to lose. Once the
  // visitor's own words are on the card it asks first, and "Keep mine" keeps them.
  const fourth = await context.newPage();
  await fourth.goto(`${home}/`, { waitUntil: 'networkidle' });
  const heading = fourth.locator('#result-title');
  const example = await heading.textContent();
  await fourth.getByRole('button', { name: 'Random' }).click();
  await fourth.waitForFunction((was) => document.querySelector('#result-title')?.textContent !== was, example, { timeout: 5000 }).catch(() => fail('Random should deal a new card'));
  await fourth.waitForFunction(() => new URLSearchParams(location.search).has('c'), null, { timeout: 5000 }).catch(() => fail('a random card should be in the address'));
  await fourth.getByLabel('Country', { exact: true }).fill('Testland');
  await fourth.getByRole('button', { name: 'Random' }).click();
  await fourth.getByRole('button', { name: 'Keep mine' }).click();
  if (!(await heading.textContent())?.includes('Testland')) fail('"Keep mine" should keep the card as it was');
  await fourth.getByRole('button', { name: 'Random' }).click();
  await fourth.getByRole('button', { name: 'Replace it' }).click();
  await fourth.waitForFunction(() => !document.querySelector('#result-title')?.textContent?.includes('Testland'), null, { timeout: 5000 }).catch(() => fail('"Replace it" should deal a new card'));
  console.log('Random deals an invented nation, and asks before it replaces one the visitor has changed.');
  await fourth.close();

  // 6. No profile at all: facts typed in make the card, and a number that can't be read says so.
  const fifth = await context.newPage();
  await fifth.goto(`${home}/`, { waitUntil: 'networkidle' });
  await fifth.getByLabel('Country', { exact: true }).fill('Typedland');
  await fifth.locator('input[placeholder="48.2 million"]').fill('5 million');
  await fifth.getByLabel('Form of government', { exact: true }).fill('Republic');
  await fifth.getByRole('button', { name: 'Markdown' }).first().waitFor({ timeout: 5000 }).catch(() => {});
  const typedOut = await fifth.locator('section[aria-labelledby="export-title"] textarea').inputValue();
  if (!typedOut.includes('| Population | 5 million |') || !typedOut.includes('| Government | Republic |')) fail('typed facts should be on the card and in its Markdown');
  await fifth.locator('input[placeholder="48.2 million"]').fill('lots');
  await fifth.getByText("That isn't a number Card can read").waitFor({ timeout: 5000 }).catch(() => fail('a number that cannot be read should say so'));
  await fifth.locator('input[placeholder="48.2 million"]').fill('5 million');
  // Clear empties the card; Save profile then starts a new profile from what was typed.
  await fifth.getByRole('button', { name: 'Clear' }).click();
  if (!(await fifth.locator('#result-title').textContent())?.includes('Unnamed nation')) fail('Clear should leave an empty card');
  if (!(await fifth.getByRole('button', { name: 'Save profile' }).isDisabled())) fail('Save profile should wait for a name');
  await fifth.getByLabel('Country', { exact: true }).fill('Typedland');
  await fifth.getByLabel('Capital', { exact: true }).fill('Typeford');
  const [profileFile] = await Promise.all([fifth.waitForEvent('download'), fifth.getByRole('button', { name: 'Save profile' }).click()]);
  if (profileFile.suggestedFilename() !== 'typedland.eurth.json') fail(`Save profile should give typedland.eurth.json, got ${profileFile.suggestedFilename()}`);
  const savedTo = join(folder, profileFile.suggestedFilename());
  await profileFile.saveAs(savedTo);
  const savedProfile = JSON.parse(readFileSync(savedTo, 'utf8'));
  if (savedProfile.meta?.nation !== 'Typedland' || savedProfile.identity?.capital !== 'Typeford') fail('the saved profile should hold the typed name and capital');
  // A flag brought as a picture file goes on the card.
  const flagSvg = join(folder, 'flag.svg');
  writeFileSync(flagSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="#123a5a"/><circle cx="150" cy="100" r="50" fill="#f2c230"/></svg>');
  await fifth.locator('input[type="file"]').first().setInputFiles(flagSvg);
  await fifth.getByRole('button', { name: 'Take it off' }).waitFor({ timeout: 5000 }).catch(() => fail('an uploaded flag should be on the card'));
  if (!(await fifth.locator('.stage img.face').getAttribute('alt'))?.includes('its flag')) fail('the card in words should mention the uploaded flag');
  console.log('A card from typed facts alone: on the card, in its Markdown, and a bad number says so. Clear empties it, Save profile starts a new profile, and a flag can be brought as a file.');

  // 7. The game styles: each tilts on a real button, turns over by keyboard, and downloads
  // either side at 1500 x 2100; the link brings the style and the continent back.
  // The steps' bar: every step has a link, and the one jumped to is marked as the current one.
  const steps = fifth.locator('nav[data-steps-bar] a');
  if ((await steps.count()) < 6) fail('the bar should link to each of the six steps');
  await fifth.locator('nav[data-steps-bar] a[href="#step-share"]').click();
  await fifth.waitForFunction(() => document.querySelector('nav[data-steps-bar] a[aria-current]')?.getAttribute('href') === '#step-share', null, { timeout: 5000 }).catch(() => fail('the bar should mark Save & share after a jump to it'));
  // Copy picture sits with the picture's two downloads.
  const pictureRow = fifth.locator('#step-share .group').first();
  for (const label of ['PNG', 'WebP', 'Copy picture']) if (!(await pictureRow.getByRole('button', { name: label, exact: true }).count())) fail(`${label} should be in the picture's group of Save & share`);

  // They wait behind one question first: a wrong answer gets a joke, the right one opens them.
  if (await fifth.locator('input[name="style"][value="holo"]').count()) fail('the game styles should be locked at first');
  await fifth.getByRole('button', { name: 'Unlock more' }).click();
  await fifth.locator('#gate-answer').fill('Somewhere else');
  await fifth.keyboard.press('Enter');
  if (!(await fifth.locator('#gate-reply').textContent())?.includes('Try again')) fail('a wrong answer at the gate should ask to try again');
  if (await fifth.locator('input[name="style"][value="holo"]').count()) fail('a wrong answer should leave the game styles locked');
  await fifth.locator('#gate-answer').fill(' eurth ');
  await fifth.keyboard.press('Enter');
  await fifth.locator('input[name="style"][value="holo"]').waitFor({ state: 'attached', timeout: 5000 }).catch(() => fail('"Eurth" should open the game styles'));
  for (const style of ['holo', 'arcane', 'trumps']) {
    await fifth.locator(`input[name="style"][value="${style}"]`).check({ force: true });
    await fifth.locator('#continent').selectOption('EU');
    // Each style arrives wrapped; the wrapper opens by keyboard, and the card is under it.
    const wrapper = fifth.locator('button.pack');
    await wrapper.waitFor({ timeout: 5000 }).catch(() => fail(`${style}: the card should arrive wrapped`));
    if (!(await wrapper.locator('img').first().getAttribute('src'))?.startsWith('data:image/svg+xml')) fail(`${style}: the wrapper should be a picture`);
    // One opens from the button under the table, the others from the wrapper itself.
    if (style === 'holo') await fifth.getByRole('button', { name: 'Open it', exact: true }).click();
    else {
      await wrapper.focus();
      await fifth.keyboard.press('Enter');
    }
    await wrapper.waitFor({ state: 'detached', timeout: 5000 }).catch(() => fail(`${style}: the wrapper should open`));
    const game = fifth.locator('button.game');
    await game.waitFor({ timeout: 5000 }).catch(() => fail(`${style}: no game card on the table`));
    if ((await game.getAttribute('aria-pressed')) !== 'false') fail(`${style}: a card should start face up`);
    await game.focus();
    await fifth.keyboard.press('Enter');
    if ((await game.getAttribute('aria-pressed')) !== 'true') fail(`${style}: Enter should turn the card over`);
    for (const [button, type] of [['PNG', 'png'], ['WebP', 'webp']]) {
      const [download] = await Promise.all([fifth.waitForEvent('download'), fifth.getByRole('button', { name: button, exact: true }).click()]);
      const file = join(folder, download.suggestedFilename());
      await download.saveAs(file);
      const size = pictureSize(new Uint8Array(readFileSync(file)));
      if (!size || size.type !== type || size.width !== 1500 || size.height !== 2100) fail(`${style} back as ${button}: wanted ${type} 1500 x 2100, got ${size ? `${size.type} ${size.width} x ${size.height}` : 'no picture'}`);
      if (download.suggestedFilename() !== `typedland-card-${style}-back.${type}`) fail(`${style}: an odd file name: ${download.suggestedFilename()}`);
    }
    await game.focus();
    await fifth.keyboard.press('Space');
    if ((await game.getAttribute('aria-pressed')) !== 'false') fail(`${style}: Space should turn the card back`);
  }
  await fifth.waitForFunction(() => new URLSearchParams(location.search).has('c'), null, { timeout: 5000 });
  await fifth.waitForTimeout(400);
  const sixth = await context.newPage();
  await sixth.goto(fifth.url(), { waitUntil: 'networkidle' });
  if (!(await sixth.locator('input[name="style"][value="trumps"]').isChecked())) fail('a link should bring the card style back');
  if ((await sixth.locator('#continent').inputValue()) !== 'EU') fail('a link should bring the continent back');
  if (!(await sixth.locator('#result-title').textContent())?.includes('Typedland')) fail('a link should bring the typed name back');
  console.log("The steps' bar marks where the visitor is, and the picture's buttons sit together. The three game styles: locked until the question is answered, each unwrapped (one from Open it) and turned over by keyboard; each downloads its side at 1500 x 2100, and comes back from its link with its continent.");
  await sixth.close();
  await fifth.close();

  // 8. Several profile files of one nation: picked together they are one nation; one more, with
  // a nation loaded, is asked about (add or replace); dropped together they load as picked.
  const whole = JSON.parse(readFileSync(profile, 'utf8'));
  const part = (name) => ({ name: `calderwyn-${name}.eurth.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ meta: whole.meta, [name]: whole[name] })) });
  const seventh = await context.newPage();
  await seventh.goto(`${home}/`, { waitUntil: 'networkidle' });
  const choose = async (files) => {
    const [picker] = await Promise.all([seventh.waitForEvent('filechooser'), seventh.getByRole('button', { name: 'Load profile' }).first().click()]);
    if (!picker.isMultiple()) fail('Load profile should take several files at once');
    await picker.setFiles(files);
  };
  const chip = async (text, message) => seventh.waitForFunction((wanted) => document.querySelector('#sections-title')?.textContent?.includes(wanted), text, { timeout: 5000 }).catch(() => fail(message));
  await choose([part('identity'), part('flag'), part('government')]);
  await chip('3 of 10', 'three files picked together should make one nation with three sections');
  if (!(await seventh.locator('.gathered').textContent())?.includes('Gathered from 3 files into one nation')) fail('step 1 should say what was gathered');
  // One more file: Card asks, and "Add" keeps what is there.
  await choose([part('arms')]);
  const asked = seventh.getByRole('dialog', { name: /Add to .*, or replace it\?/ });
  await asked.waitFor({ timeout: 5000 }).catch(() => fail('a file loaded onto a nation should be asked about'));
  await asked.getByRole('button', { name: /^Add to / }).click();
  await chip('4 of 10', 'adding a file should keep the nation and add its part');
  if (!(await seventh.locator('.gathered').textContent())?.includes('coat of arms')) fail('step 1 should say what was added');
  // "Keep mine" changes nothing; "Replace it" starts again from the file.
  await choose([part('stats')]);
  await asked.getByRole('button', { name: 'Keep mine' }).click();
  await seventh.waitForTimeout(300);
  if (!(await seventh.locator('#sections-title').textContent())?.includes('4 of 10')) fail('Keep mine should leave the nation as it was');
  await choose([part('stats')]);
  await asked.getByRole('button', { name: 'Replace it' }).click();
  await chip('1 of 10', 'Replace it should start again from the file alone');
  // Dropped together, with one file that is no profile: the two load, the third is named.
  await seventh.getByRole('button', { name: 'Clear' }).first().click();
  await seventh.evaluate((files) => {
    const transfer = new DataTransfer();
    for (const [name, text] of files) transfer.items.add(new File([text], name, { type: 'application/json' }));
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, [...[part('identity'), part('seats')].map((file) => [file.name, file.buffer.toString()]), ['holiday.json', '[]']]);
  await chip('2 of 10', 'two files dropped together should make one nation');
  const told = (await seventh.locator('.gathered').textContent()) ?? '';
  if (!told.includes('Gathered from 2 files') || !told.includes('holiday.json')) fail('a dropped file that is no profile should be named, and the others loaded');
  console.log('Several profile files: picked together and dropped together they are one nation; a file onto a loaded nation is asked about, and adds, replaces or leaves it.');
  await seventh.close();

  if (errors.length) fail(`the page reported errors:\n    ${errors.join('\n    ')}`);
} finally {
  await browser.close();
  server.close();
  rmSync(folder, { recursive: true, force: true });
}

if (failures) {
  console.error(`\n${failures} ${failures === 1 ? 'check' : 'checks'} failed.`);
  process.exit(1);
}
console.log('\nEvery export is its exact size, and the tool works from end to end.');
