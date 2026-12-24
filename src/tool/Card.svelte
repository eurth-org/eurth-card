<script lang="ts">
  /*
   * The tool: load a nation's profile, get its card. One Svelte component, woken on the start
   * page. The engine in src/card does the thinking; this shows it and lets the visitor take it
   * away.
   *   - Nothing is stored. A card lives in its link (?c=…), its picture or the profile file.
   *   - A profile and a link are someone else's input: both go through the engine's reader.
   *   - The profile's flag and arms only ever appear through an image, never as markup.
   *   - Card writes one section of the profile, "identity", and only what was typed here.
   *   - Settings that belong together share a card under a heading with an icon; the two that
   *     are steps carry a number. The result leaves in two cards, "Save & share" and "Export".
   *   - The wiki infobox is wikitext to copy: it is shown as text, never run as markup.
   *   - Colours, tools and the example arrive as props: browser code never imports
   *     eurth.config.mjs or the list of tools.
   */
  import { faMarkdown, faWikipediaW } from '@fortawesome/free-brands-svg-icons';
  import { faAddressCard, faBoltLightning, faCheck, faChevronDown, faCircleCheck, faEraser, faFileCode, faFileExport, faFloppyDisk, faFolderOpen, faIdCard, faImage, faLandmark, faLayerGroup, faLeaf, faBoxOpen, faListCheck, faLock, faPenToSquare, faRotate, faRotateLeft, faShareNodes, faSliders, faRankingStar, faUpRightAndDownLeftFromCenter, faWandMagicSparkles, faXmark } from '@fortawesome/free-solid-svg-icons';
  import { createProfile, downloadProfile, getSection, setSection, type EurthProfile, type ProfileError } from '@eurth/profile';
  import { gather, gatherNote } from '../card/gather.ts';
  import { pickProfiles, profilesDrop, type Picked } from './files.ts';
  import { calm, copyPicture, download, fileSlug, markdownText, pictureFilename, playTones, toast } from '@eurth/style';
  import ExportPanel, { type ExportFormat } from '@eurth/style/components/ExportPanel.svelte';
  import Icon from '@eurth/style/components/Icon.svelte';
  import Line from '@eurth/style/components/Line.svelte';
  import RandomButton from '@eurth/style/components/RandomButton.svelte';
  import ShareButtons from '@eurth/style/components/ShareButtons.svelte';
  import { lineConfirm, lineDownloadOutline, lineImage } from '@eurth/style/line';
  import { onMount, untrack } from 'svelte';
  import { CONTINENTS, STYLES, type CardStyle, type ContinentId } from '../card/deck.ts';
  import { DEFAULT_CUSTOM, customTheme } from '../card/custom.ts';
  import { patternKind, renderDeck, type DeckOptions } from '../card/deck-render.ts';
  import { describe, summary, title } from '../card/describe.ts';
  import { EDIT_GROUPS, hasEdits, identityOf, identityWith, profileWith, shown, typedSections, unread, withEdits, type Edits, type FormField } from '../card/edit.ts';
  import { facts } from '../card/facts.ts';
  import { EURTH_MONEY, moneyUnit } from '../card/format.ts';
  import { DEFAULT_FORMAT, DEFAULT_LAYOUT, DEFAULT_THEME, FORMATS, LAYOUTS, THEME_CHOICES, type FixedTheme, type FormatId, type LayoutId, type ThemeId } from '../card/formats.ts';
  import { infobox, isSvgName, pngName, type WikiFile } from '../card/infobox.ts';
  import { layout } from '../card/layout.ts';
  import { LINK_PARAM, MAX_PATTERN, cardLink, readLink, type CardLink } from '../card/link.ts';
  import { json, markdown } from '../card/markdown.ts';
  import { CARD_SECTIONS, SECTION_LABEL, complete, counted, displayName, type CardData, type Picture, type SectionName } from '../card/model.ts';
  import { randomCard } from '../card/random.ts';
  import { readCard } from '../card/read.ts';
  import { dataAddress, render, type Theme } from '../card/render.ts';
  import type { Measure } from '../card/text.ts';
  import { browserMeasure } from './measure.ts';
  import GameCard from './GameCard.svelte';
  import SectionBar, { type Step } from './SectionBar.svelte';
  import { holoMasks } from './holo.ts';
  import { allowance, scrollFor } from './reveal.ts';
  import { cardPicture, deckPicture, lonePicture, type PictureType } from './picture.ts';
  import { pictureFromFile } from './upload.ts';

  let {
    siteName,
    siteUrl,
    themes,
    tools,
    wikiSite = null,
    sample,
  }: {
    siteName: string;
    siteUrl: string;
    /** The card's colours and fonts, from the suite's tokens. */
    themes: Record<FixedTheme, Theme>;
    /** For each section, the tool that fills it, if it has launched. */
    tools: Partial<Record<SectionName, { name: string; href: string }>>;
    /** Wiki's address, once its door has opened: what a profile saved there is checked against. */
    wikiSite?: string | null;
    /** The card on the table before the visitor brings their own. */
    sample: CardData;
  } = $props();

  // Where the card on the table came from.
  let origin = $state<'sample' | 'blank' | 'random' | 'link' | 'profile'>('sample');
  let profile = $state.raw<EurthProfile | null>(null);
  // The example is only where the table starts: the props are read once, on purpose.
  let source = $state.raw<CardData>(untrack(() => sample));
  let edits = $state<Edits>({});
  // A flag or arms brought as a picture file, laid over whatever the profile has.
  let added = $state.raw<{ flag?: Picture; arms?: Picture }>({});
  let format = $state<FormatId>(DEFAULT_FORMAT);
  let layoutId = $state<LayoutId>(DEFAULT_LAYOUT);
  let theme = $state<ThemeId>(DEFAULT_THEME);
  // "Custom": one colour of the visitor's own for the card, and the text follows it.
  let custom = $state(DEFAULT_CUSTOM);
  // The unit the nation's sums are written in, as typed. A nation with a continent counts in A$.
  let unit = $state('');
  // The fact card, or the same card as a game card: its continent, the pattern of its frame,
  // and which side is up.
  let style = $state<CardStyle>('fact');
  let continent = $state<ContinentId | ''>('');
  let pattern = $state<number | undefined>(undefined);
  let turned = $state(false);
  // A game card arrives wrapped (a pack, a booster or a box): once for each card dealt, in
  // each style. This lists the styles whose wrapper has been opened for the card on the table.
  // The steps, for the bar that stays in view: each with its own icon and colour.
  const STEPS: Step[] = [
    // On a narrow screen the card comes first, and gets a link of its own.
    { id: 'step-result', name: 'Your card', icon: faIdCard, swatch: 'var(--cat-grey)', narrowOnly: true },
    { id: 'step-nation', name: 'Your nation', icon: faLandmark, swatch: 'var(--cat-teal)' },
    { id: 'step-facts', name: 'The facts', icon: faPenToSquare, swatch: 'var(--cat-sky)' },
    { id: 'step-card', name: 'The card', icon: faSliders, swatch: 'var(--cat-red)' },
    { id: 'step-profile', name: 'In the profile', icon: faListCheck, swatch: 'var(--cat-amber)' },
    // On a wide screen these two stand under the card, beside the other steps.
    { id: 'step-share', name: 'Save & share', icon: faShareNodes, swatch: 'var(--cat-green)', aside: true },
    { id: 'step-export', name: 'Export', icon: faFileExport, swatch: 'var(--cat-vermilion)', aside: true },
  ];
  // A sign for each kind of card, on its button.
  const STYLE_ICON = { fact: faAddressCard, holo: faBoltLightning, arcane: faWandMagicSparkles, trumps: faRankingStar } as const;
  let opened = $state<string[]>([]);
  let table = $state<{ open: () => void }>();
  const sealed = $derived(!opened.includes(style));
  // The three game styles wait behind a question (see ask): only its answer opens them. Nothing
  // is kept, so they are locked again on the next visit; a link to a game card opens them too.
  let unlocked = $state(false);
  let gate = $state<HTMLDialogElement>();
  let guess = $state('');
  let reply = $state('');
  // On a phone the card scrolls away while the visitor types. A small copy of it then waits in
  // the corner, and a tap shows it large.
  let stage = $state<HTMLElement>();
  let away = $state(false);
  // Past the tool's last step the copy steps aside, so it never lies over the page's foot.
  let end = $state<HTMLElement>();
  let past = $state(false);
  let large = $state<HTMLDialogElement>();
  // On a wide screen the card and the two steps under it are pinned as one block, taller than
  // most windows. It must not come loose while the card is still being shaped, so the room it
  // is pinned in is made long enough: the card stays whole until step 3 has gone by.
  let tool = $state<HTMLElement>();
  let controls = $state<HTMLElement>();
  let after = $state<HTMLElement>();
  $effect(() => {
    if (!tool || !controls || !after || typeof ResizeObserver === 'undefined') return;
    const [room, steps, under] = [tool, controls, after];
    const fit = () => {
      const shaped = document.getElementById('step-card');
      if (!shaped) return;
      const gap = parseFloat(getComputedStyle(steps).rowGap) || 0;
      const reach = shaped.getBoundingClientRect().bottom - steps.getBoundingClientRect().top + gap + under.offsetHeight;
      room.style.setProperty('--loose', `${Math.ceil(reach)}px`);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(steps);
    watch.observe(under);
    fit();
    return () => watch.disconnect();
  });

  let ready = $state(false);
  let measure = $state.raw<Measure | undefined>(undefined);
  // Each new card is dealt: the key remakes the element, the flag says whether it may move.
  let dealt = $state(0);
  let moving = $state(false);

  // A nation with a continent is a nation of Eurth: every sum of money on its card reads A$.
  // Any other counts in the unit typed for it, or in dollars.
  const sign = $derived(moneyUnit(unit));
  const unitWrong = $derived(Boolean(unit.trim()) && !sign);
  const data = $derived<CardData>({ ...withEdits(source, edits), ...added, ...(continent ? { onEurth: true } : {}), ...(sign ? { moneyUnit: sign } : {}) });
  // The card's colours: one of the two themes, or the ones worked out from the visitor's colour.
  const palette = $derived(theme === 'custom' ? customTheme(custom, themes) : themes[theme]);
  // Number fields holding something that isn't a number, and the sections that hold typed facts.
  const bad = $derived(unread(edits));
  const typed = $derived(typedSections(edits));
  const size = $derived(FORMATS.find((entry) => entry.id === format) ?? FORMATS[0]);
  const placed = $derived(layout(data, { format, layout: layoutId, measure }));
  const svg = $derived(render(placed, data, palette));
  const picture = $derived(dataAddress(svg));
  const description = $derived(describe(data));
  const name = $derived(displayName(data));
  const gold = $derived(complete(data));
  const filled = $derived(counted(data).length);
  // The visitor's own nation is on the table: Random would replace it, so Random asks first.
  const mine = $derived(origin === 'profile' || origin === 'link' || hasEdits(edits) || Boolean(added.flag || added.arms));
  // Nothing of the visitor's is on the table yet: the address stays plain.
  const pristine = $derived(
    origin === 'sample' && !hasEdits(edits) && !added.flag && !added.arms && format === DEFAULT_FORMAT && layoutId === DEFAULT_LAYOUT && theme === DEFAULT_THEME && style === 'fact' && !continent && !pattern && !sign,
  );

  // A game card: both sides drawn by the engine, as pictures.
  const game = $derived(style === 'fact' ? null : STYLES.find((entry) => entry.id === style) ?? null);
  const deck = $derived<DeckOptions | null>(
    style === 'fact' ? null : { style, continent: continent || undefined, seed: pattern, side: 'front', sans: themes.light.sans, mono: themes.light.mono, gold: themes.light.gold, measure },
  );
  const drawn = $derived(deck ? { front: renderDeck(data, deck), back: renderDeck(data, { ...deck, side: 'back' }) } : null);
  const faces = $derived(drawn ? { front: dataAddress(drawn.front.svg), back: dataAddress(drawn.back.svg) } : null);
  // Where the foil style's light falls, and the arms it makes its hologram from.
  const masks = $derived(drawn && style === 'holo' ? { front: holoMasks('front', drawn.front.pictures, data.arms), back: holoMasks('back', [], data.arms) } : undefined);

  // The link is made off to one side (compressing takes a moment) and the address bar follows.
  let link = $state.raw<CardLink>(untrack(() => ({ url: `${siteUrl}/`, length: siteUrl.length + 1, verdict: 'fine' })));
  let turn = 0;
  $effect(() => {
    const state = { data, format, layout: layoutId, theme, style, continent: continent || undefined, pattern, custom: theme === 'custom' ? custom : undefined, unit: sign };
    const here = ready ? `${location.origin}${location.pathname}` : `${siteUrl}/`;
    const plain = pristine;
    const now = ++turn;
    cardLink(state, here)
      .then((made) => {
        if (now !== turn) return;
        link = made;
        if (!ready) return;
        const address = plain ? here : made.verdict === 'too-long' ? (made.lighter?.url ?? here) : made.url;
        history.replaceState(history.state, '', address);
      })
      .catch(() => {
        // A browser too old to compress: the picture and the profile file still work.
      });
  });
  const shareUrl = $derived(link.verdict === 'too-long' ? (link.lighter?.url ?? `${siteUrl}/`) : link.url);
  const leftOut = $derived(link.lighter?.without.map((which) => (which === 'arms' ? 'the coat of arms' : 'the flag')).join(' and '));

  onMount(async () => {
    measure = browserMeasure(themes.night.sans, themes.night.mono);
    if (new URLSearchParams(location.search).has(LINK_PARAM)) {
      // A link is someone else's input: readLink never throws, and cleans every value.
      const arrived = await readLink(location.search);
      if (arrived) {
        source = arrived.data;
        format = arrived.format;
        layoutId = arrived.layout;
        theme = arrived.theme;
        custom = arrived.custom ?? DEFAULT_CUSTOM;
        unit = arrived.unit ?? '';
        style = arrived.style ?? 'fact';
        if (style !== 'fact') unlocked = true;
        continent = arrived.continent ?? '';
        pattern = arrived.pattern;
        origin = 'link';
        deal(arrived.data);
      } else {
        toast("That link doesn't hold a card that can be read. Here is an example instead.");
      }
    }
    ready = true;
  });

  // The signature touch: the card is dealt onto the table and flips face up.
  function deal(card: CardData) {
    dealt++;
    turned = false;
    opened = [];
    moving = !calm();
    if (moving) playTones([[196, 0, 0.03], [294, 0.3, 0.035]], { length: 0.09 });
    // The easter egg: a nation with every section a card counts.
    toast(complete(card) ? 'A complete nation. The wurld salutes you.' : `${displayName(card)} is on the table.`);
  }

  // What the last load did with its files, when it was more than loading one: said in step 1.
  let gathered = $state('');
  // Files that arrived while a nation was loaded, waiting for "add" or "replace".
  let held = $state<Picked | null>(null);
  let choice = $state<HTMLDialogElement>();

  function loaded(next: EurthProfile, said = '') {
    profile = next;
    source = readCard(next);
    edits = {};
    added = {};
    gathered = said;
    origin = 'profile';
    deal(source);
  }

  // One file is a nation. Several are one nation too: a file from each tool that saved without
  // loading first. They are gathered into one profile, the newer of any part that comes twice.
  // With `onto`, they are added to the nation that is loaded, and what was typed here stays.
  function place(picked: Picked, onto?: EurthProfile) {
    const result = gather(picked.profiles, onto);
    if (!result) return;
    const said = gatherNote(result, picked.refused, onto ? name : undefined);
    if (!onto) return loaded(result.profile, said);
    profile = result.profile;
    source = readCard(result.profile);
    gathered = said;
    deal(data);
  }

  function took(picked: Picked) {
    if (!picked.profiles.length) return refused(picked.refused.map(({ message }) => ({ path: '', message })));
    // A nation is loaded already: more of the same nation, or another one? Only the person knows.
    if (origin === 'profile' && profile) {
      held = picked;
      choice?.showModal();
      return;
    }
    place(picked);
  }

  function decide(add: boolean) {
    const picked = held;
    choice?.close();
    if (picked) place(picked, add && profile ? profile : undefined);
  }

  const refused = (errors: ProfileError[]) => toast(errors[0]?.message ?? "That file isn't a nation profile. Pick one that ends in .eurth.json.");

  // The first step has a Load profile of its own: loading is where a card begins. It opens the
  // same picker as the one in "Save & share".
  async function load() {
    const picked = await pickProfiles();
    if (picked) took(picked);
  }

  // Random: an invented nation, in the format, layout and colours already chosen.
  function roll() {
    profile = null;
    source = randomCard();
    edits = {};
    added = {};
    unit = '';
    origin = 'random';
    deal(source);
  }

  // Clear: an empty card, for a nation typed in from nothing. The format, the style and the
  // continent stay as they are: they are about the card, not the nation.
  function clear() {
    profile = null;
    source = readCard({});
    edits = {};
    added = {};
    unit = '';
    turned = false;
    origin = 'blank';
    toast('An empty card. Type a name to begin.');
  }

  $effect(() => {
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver((entries) => (away = !entries[0]?.isIntersecting));
    watch.observe(stage);
    // Read on scroll, not watched: a jump straight past the foot crosses nothing to be told of.
    let waiting = 0;
    const read = () => {
      waiting = 0;
      if (end) past = end.getBoundingClientRect().top < innerHeight;
    };
    const ask = () => (waiting ||= requestAnimationFrame(read));
    read();
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(waiting);
      removeEventListener('scroll', ask);
      removeEventListener('resize', ask);
    };
  });

  // A button in the two steps under the card, reached with the Tab key while the block is
  // pinned and the button is below the window: the page goes to where it shows (reveal.ts).
  function reveal(event: FocusEvent) {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !matchMedia('(min-width: 861px)').matches) return;
    const box = target.getBoundingClientRect();
    const top = allowance();
    if (box.top >= top && box.bottom <= innerHeight) return;
    const under = Math.max(top, Math.min(innerHeight * 0.4, innerHeight - box.height - 24));
    scrollTo({ top: scrollFor(target, under), behavior: calm() ? 'instant' : 'smooth' });
  }

  // The gate before the game styles. It is a wink, not a lock: one question, one right answer.
  function ask() {
    guess = '';
    reply = '';
    gate?.showModal();
  }

  const WRONG = [
    "Nice, I'll take a look. But that isn't the one. Try again?",
    'Never heard of it, and I get around. Try again?',
    "A fine place, I'm sure. Not the answer, though. Try again?",
    'Close, if you squint at the map from very far away. Try again?',
  ];
  let misses = 0;

  function answer(event: SubmitEvent) {
    event.preventDefault();
    const given = guess.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (!given) {
      reply = 'Type a name first.';
    } else if (given === 'eurth' || given === 'eurthorg') {
      unlocked = true;
      gate?.close();
      toast('Welcome back to Eurth. Three more card styles are yours.');
    } else {
      reply = WRONG[misses++ % WRONG.length] ?? '';
    }
  }

  // A flag or a coat of arms from a picture file.
  async function addPicture(kind: 'flag' | 'arms', input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const result = await pictureFromFile(file, kind);
    if (!result.ok) return toast(result.why);
    added = { ...added, [kind]: result.picture };
    toast(kind === 'flag' ? 'The flag is on the card.' : 'The arms are on the card.');
  }

  function removePicture(kind: 'flag' | 'arms') {
    const { [kind]: _gone, ...rest } = added;
    added = rest;
  }

  // A profile file dropped anywhere on the page loads, as in every Eurth tool. Here several
  // dropped together load as one nation.
  $effect(() => profilesDrop(window, took));

  function saveProfile() {
    if (!saved) return;
    const result = downloadProfile(saved);
    if (!result.ok) refused(result.errors);
    else toast(`${displayName(data)} is saved as a profile file, with your downloads.`);
  }

  function startAgain() {
    profile = null;
    source = sample;
    edits = {};
    added = {};
    format = DEFAULT_FORMAT;
    layoutId = DEFAULT_LAYOUT;
    theme = DEFAULT_THEME;
    custom = DEFAULT_CUSTOM;
    unit = '';
    style = 'fact';
    continent = '';
    pattern = undefined;
    turned = false;
    origin = 'sample';
    toast('A clear table.');
  }

  // What "Save profile" writes. A loaded profile comes out as it went in, with "identity"
  // changed only by what was typed here. With no profile loaded (a card typed in, from a link,
  // random, or the example), a new one is started: the nation's name and its names and basics,
  // which is all of a profile that is Card's to write. Null only while there is no name.
  const saved = $derived.by(() => {
    if (profile) {
      if (!hasEdits(edits)) return profile;
      const identity = identityWith(getSection(profile, 'identity') as Record<string, unknown> | undefined, edits);
      return setSection(profile, 'identity', identity as never);
    }
    const nation = data.commonName ?? data.name;
    return nation ? setSection(createProfile(nation), 'identity', identityOf(data) as never) : null;
  });

  // The infobox is Wiki's own writing. A loaded profile is read as Wiki reads it, typed changes
  // included; a card from a link, a random one or the example speaks for itself.
  const wiki = $derived(infobox(data, { profile: origin === 'profile' ? profileWith(profile, edits) : undefined, wikiSite }));

  // The card as text, for the Export panel: Markdown first (the forum takes it), then the
  // infobox for IIWiki, then JSON.
  const formats: ExportFormat[] = [
    { id: 'markdown', label: 'Markdown', icon: faMarkdown, extension: 'md', type: 'text/markdown', help: 'For a post on the Eurth forum or a wiki that takes Markdown: the facts as a table, the seats, the history and the link.', make: () => markdown(data, shareUrl) },
    { id: 'wikitext', label: 'Wiki infobox', icon: faWikipediaW, extension: 'txt', type: 'text/plain', help: 'For your nation’s page on IIWiki: the infobox as wikitext. Paste it at the top of the page.', make: () => wiki.wikitext },
    { id: 'json', label: 'JSON', icon: faFileCode, extension: 'json', type: 'application/json', help: 'For other tools and spreadsheets: the card’s facts, seats and events as data, with its link.', make: () => json(data, shareUrl) },
  ];

  // A picture for the wiki, under the name the infobox asks for: the drawing itself when that
  // name ends in .svg, a PNG of it otherwise.
  async function saveFile(file: WikiFile) {
    if (isSvgName(file.name)) return download(file.picture.svg, file.name, 'image/svg+xml');
    try {
      download(await lonePicture(file.picture), pngName(file.name));
    } catch {
      toast("That picture couldn't be drawn here. Another browser may manage it.");
    }
  }

  // A new pattern for a game card's frame: any number will do, and the link remembers it.
  // New pattern: another number, and always another kind of pattern than the one showing.
  function repattern() {
    const now = patternKind(pattern, displayName(data));
    let next = pattern;
    for (let tries = 0; tries < 60; tries += 1) {
      next = 1 + Math.floor(Math.random() * MAX_PATTERN);
      if (patternKind(next) !== now) break;
    }
    pattern = next;
  }

  // The picture to hand over: the fact card, or the side of the game card that is showing.
  const makePicture = (type: PictureType = 'image/png'): Promise<Blob> =>
    deck ? deckPicture(data, { ...deck, side: turned ? 'back' : 'front' }, type) : cardPicture(placed, data, palette, type);

  // Copy picture sits with the picture's downloads. Handed over as a promise, within the click:
  // Safari asks for that.
  let copiedPicture = $state(false);
  async function copyThePicture() {
    const ok = await copyPicture(makePicture());
    toast(ok ? 'Picture copied, at its full size.' : "That didn't copy. Your browser may not allow it here.");
    if (!ok) return;
    copiedPicture = true;
    setTimeout(() => (copiedPicture = false), 2000);
  }

  // The file is named for what the browser made: one that can't write WebP hands back a PNG.
  async function save(type: PictureType) {
    try {
      const blob = await makePicture(type);
      const which = deck ? `${style}-${turned ? 'back' : 'front'}` : format;
      const file = pictureFilename(`${fileSlug(name, 'nation')}-card-${which}`, blob, type);
      download(blob, file.filename);
      if (file.note) toast(file.note);
    } catch {
      toast("The picture couldn't be made here. Another browser may manage it; the link and the profile file still work.");
    }
  }

  const forumBody = $derived(
    [
      `**${markdownText(name)}**${data.motto ? `\n*${markdownText(data.motto)}*` : ''}`,
      facts(data)
        .slice(0, 6)
        .map((fact) => `- ${fact.label}: ${markdownText(fact.value)}`)
        .join('\n'),
      shareUrl,
    ]
      .filter(Boolean)
      .join('\n\n'),
  );
</script>

{#snippet fields(list: readonly FormField[])}
  <div class="pair">
    {#each list as field (field.id)}
      {@const wrong = bad.includes(field.id)}
      <label class="eu-field">
        <!-- Once the nation has a continent, its money is Eurth's: the field says so too. -->
        <span class="eu-label">{field.id === 'gdpUsd' && (continent || sign) ? `GDP in ${continent ? EURTH_MONEY : sign}` : field.label}</span>
        {#if field.kind === 'choice'}
          <select class="eu-select" id="fact-{field.id}" value={edits[field.id] ?? shown(source, field.id)} onchange={(event) => (edits[field.id] = event.currentTarget.value)}>
            <option value="">Not said</option>
            {#each field.options ?? [] as answer (answer)}
              <option value={answer}>The {answer}</option>
            {/each}
          </select>
        {:else}
          <input
            class="eu-input"
            value={edits[field.id] ?? shown(source, field.id)}
            oninput={(event) => (edits[field.id] = event.currentTarget.value)}
            maxlength={field.kind === 'text' ? field.max : field.kind === 'list' ? 240 : 40}
            placeholder={field.placeholder}
            autocomplete="off"
            aria-invalid={wrong}
          />
        {/if}
        {#if wrong}
          <span class="eu-error">That isn't a number Card can read. Try something like {field.placeholder}.</span>
        {:else if field.help}
          <span class="eu-help">{field.help}</span>
        {/if}
      </label>
      {#if field.id === 'gdpUsd'}
        <!-- The unit the sums are written in. Eurth counts in A$, so a continent settles it. -->
        <label class="eu-field">
          <span class="eu-label">Currency unit</span>
          <input
            class="eu-input"
            id="money-unit"
            value={continent ? EURTH_MONEY : unit}
            oninput={(event) => (unit = event.currentTarget.value)}
            maxlength="6"
            placeholder="$"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            disabled={Boolean(continent)}
            aria-invalid={!continent && unitWrong}
            aria-describedby="money-unit-help"
          />
          {#if continent}
            <span class="eu-help" id="money-unit-help">A nation of Eurth counts in A$, the Adapton Solidus.</span>
          {:else if unitWrong}
            <span class="eu-error" id="money-unit-help">Up to six letters or currency signs, such as €, kr or Fr.</span>
          {:else}
            <span class="eu-help" id="money-unit-help">The sign the card's sums carry: €, £, kr. Empty means dollars. The card's link keeps it.</span>
          {/if}
        </label>
      {/if}
    {/each}
  </div>
{/snippet}

{#snippet upload(kind: 'flag' | 'arms', label: string)}
  {@const has = Boolean(added[kind])}
  <div class="eu-row">
    <label class="eu-btn" data-click="bounce">
      <Icon icon={faImage} />
      {has ? `Change the ${label}` : data[kind] ? `Replace the ${label}` : `Add a ${label}`}
      <input class="eu-visually-hidden" type="file" accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp" onchange={(event) => addPicture(kind, event.currentTarget)} />
    </label>
    {#if has}
      <button type="button" class="eu-btn eu-btn--quiet" onclick={() => removePicture(kind)}><Icon icon={faXmark} /> Take it off</button>
    {/if}
  </div>
{/snippet}

<div class="card-tool" bind:this={tool}>
  <SectionBar steps={STEPS} />
  <div class="controls" bind:this={controls}>
    <div class="eu-row">
      <RandomButton onrandom={roll} guard={mine} what="card" tip="An invented nation" />
      <button type="button" class={['eu-btn', mine && 'eu-btn--risky']} data-click="pop" data-tip={mine ? 'Empties the card, to type your own' : 'An empty card, to type your own'} onclick={clear}>
        <Icon icon={faEraser} /> Clear
      </button>
      <button type="button" class={['eu-btn', !pristine && 'eu-btn--risky']} data-click="spin" data-tip={pristine ? undefined : 'Clears the table and brings the example back'} onclick={startAgain}>
        <Icon icon={faRotateLeft} /> Start again
      </button>
    </div>

    <section class="eu-card" id="step-nation" aria-labelledby="nation-title">
      <h2 class="eu-card-title" id="nation-title"><span class="eu-step">1</span><Icon icon={faLandmark} /> Your nation</h2>
      <p class="eu-help">
        {#if origin === 'sample'}
          This is {sample.name}, an example. Load your nation's profile, or drop its file anywhere on this page; several files of one nation can go in together. No file? Press Clear and type your own.
        {:else if origin === 'blank'}
          An empty card. Type a name to begin: every fact you add shows on the card at once.
        {:else if origin === 'random'}
          This nation is invented. Press Random for another, Clear to type your own, or load your nation's profile.
        {:else if origin === 'link'}
          This card came from its link. The link holds the card, not the whole profile, so load the profile file to bring its other parts along.
        {:else}
          Your profile is loaded. Nothing is kept in this browser: the card lives in its link, its picture and your profile file. Load another file and Card
          asks whether to add it to this nation.
        {/if}
      </p>
      {#if origin === 'profile' && gathered}
        <p class="eu-help gathered"><Icon icon={faLayerGroup} /> {gathered}</p>
      {/if}
      <div class="eu-row">
        <button type="button" class="eu-btn eu-btn--primary" data-click="bounce" onclick={load}><Icon icon={faFolderOpen} /> Load profile</button>
      </div>
      <details class="words">
        <summary class="eu-btn"><span class="chevron"><Icon icon={faChevronDown} /></span> What is a profile file?</summary>
        <div class="eu-muted explain">
          <p>
            One small file, named after your nation and ending in <span class="eu-data">.eurth.json</span>. Every Eurth tool can open it, and each adds its own part:
            the flag, the government, the numbers.
          </p>
          <p>
            <strong>To get one,</strong> press Save profile in any Eurth tool. The file lands with your downloads. <strong>To use it here,</strong> press Load
            profile and pick it, or drag it onto this page. It is read on your own device and sent nowhere.
          </p>
          <p>
            <strong>One file for the whole nation.</strong> In each tool, load your file first, make that tool's part, then save. The file you get back holds
            everything it had, with the new part added; nothing is overwritten but that tool's own part. Your browser may call it
            <span class="eu-data">teland (1).eurth.json</span>: the newest is the one to keep.
          </p>
          <p>
            <strong>Saved without loading first?</strong> Then you have a separate file with only that tool's part. Bring them all here: pick the files together
            in Load profile, or drop them on this page together, and Card makes one nation of them. Where two files hold the same part, the newer one is kept.
            Save profile then gives you the one file.
          </p>
          <p><strong>No file?</strong> You don't need one. Type what you know below, and that is a card.</p>
        </div>
      </details>

      {@render fields(EDIT_GROUPS[0]?.fields ?? [])}
      <label class="eu-field">
        <span class="eu-label">Continent</span>
        <select class="eu-select" id="continent" bind:value={continent} aria-describedby="continent-help">
          <option value="">Not chosen</option>
          {#each CONTINENTS as entry (entry.id)}
            <option value={entry.id}>{entry.name} ({entry.id})</option>
          {/each}
        </select>
        <span class="eu-help" id="continent-help">
          A game card takes its continent's colour and carries its two letters in the corner. A profile has no place for a continent yet, so the card's link keeps it.
        </span>
      </label>
      <p class="eu-help">Save profile keeps the five fields above the continent in your profile file.</p>
    </section>

    <section class="eu-card" id="step-facts" aria-labelledby="facts-title">
      <h2 class="eu-card-title" id="facts-title"><span class="eu-step">2</span><Icon icon={faPenToSquare} /> The facts</h2>
      <p class="eu-help">
        Type what you know, or make each part in its own tool and load the profile. What you add here goes on the card, into its link and its picture. It isn't
        written to your profile file: those parts belong to the tools that make them.
      </p>
      <div class="options set" role="group" aria-labelledby="set-pictures">
        <h3 class="eu-kicker" id="set-pictures">Flag and coat of arms</h3>
        {@render upload('flag', 'flag')}
        {@render upload('arms', 'coat of arms')}
        <p class="eu-help">
          An SVG is best; a PNG, JPEG or WebP works too. The file is read on your own device.
          {#if tools.flag}<a href={tools.flag.href} data-same-tab>Or draw the flag in {tools.flag.name}</a>{/if}{#if tools.flag && tools.arms}{', '}{/if}{#if tools.arms}<a href={tools.arms.href} data-same-tab>{tools.flag ? 'and' : 'Or draw'} the arms in {tools.arms.name}</a>{/if}{#if tools.flag || tools.arms}.{/if}
        </p>
      </div>
      {#each EDIT_GROUPS.slice(1) as group (group.section)}
        {@const tool = tools[group.section]}
        <div class="options set" role="group" aria-labelledby="set-{group.section}">
          <h3 class="eu-kicker" id="set-{group.section}">{group.title}</h3>
          {@render fields(group.fields)}
          {#if tool}
            <p class="eu-help"><a href={tool.href} data-same-tab>Or make it in {tool.name}</a>, and it travels in your profile.</p>
          {/if}
        </div>
      {/each}
    </section>

    <section class="eu-card" id="step-card" aria-labelledby="shape-title">
      <h2 class="eu-card-title" id="shape-title"><span class="eu-step">3</span><Icon icon={faSliders} /> The card</h2>
      {#if game}
        <p class="eu-help">
          {game.about} A game card is upright, 63 by 88 mm, with a front and a back: press the card to turn it over. Its style is chosen under the card, and its
          colour comes from the continent in step 1.
        </p>
      {:else}
        <label class="eu-field">
          <span class="eu-label">Format</span>
          <select class="eu-select" id="format" bind:value={format} aria-describedby="format-help">
            {#each FORMATS as entry (entry.id)}
              <option value={entry.id}>{entry.name} · {entry.width} × {entry.height}</option>
            {/each}
          </select>
          <span class="eu-help" id="format-help">Where the card is going decides its shape. For a wiki, the infobox is under Export.</span>
        </label>

        <fieldset class="options">
          <legend class="eu-label">Layout</legend>
          <div class="eu-row">
            {#each LAYOUTS as entry (entry.id)}
              <label class="eu-pill" data-tip={entry.about}>
                <input type="radio" name="layout" value={entry.id} bind:group={layoutId} />
                <span class="eu-check"><Icon icon={faCheck} /></span>
                {entry.name}
              </label>
            {/each}
          </div>
        </fieldset>

        <fieldset class="options">
          <legend class="eu-label">Card colours</legend>
          <div class="eu-row">
            {#each THEME_CHOICES as entry (entry.id)}
              <label class="eu-pill">
                <input type="radio" name="theme" value={entry.id} bind:group={theme} />
                <span class="eu-check"><Icon icon={faCheck} /></span>
                {entry.name}
              </label>
            {/each}
          </div>
          {#if theme === 'custom'}
            <label class="colour">
              <input type="color" bind:value={custom} aria-describedby="colour-help" />
              <span class="eu-label">Card colour</span>
              <span class="eu-data">{custom}</span>
            </label>
            <span class="eu-help" id="colour-help">Pick any colour: the card's text turns dark or light, whichever reads well on it.</span>
          {/if}
        </fieldset>
      {/if}
    </section>

    <section class="eu-card" id="step-profile" aria-labelledby="sections-title">
      <h2 class="eu-card-title" id="sections-title">
        <span class="eu-step">4</span><Icon icon={faListCheck} /> In the profile <span class="eu-count">{filled} of {CARD_SECTIONS.length}{gold ? ', the full set' : ''}</span>
      </h2>
      <p class="eu-help">
        The parts of a profile that a card shows, and where each one comes from. A green tick is there; a dotted ring is still missing. A profile's other parts
        (its naming language, calendar, passport, ranks, cities and anthem) are read too, and go into the Markdown and the wiki infobox.
      </p>
      <ul class="sections">
        {#each CARD_SECTIONS as section (section)}
          {@const there = data.filled.includes(section)}
          {@const tool = tools[section]}
          {@const here = typed.includes(section) || (section === 'flag' && added.flag) || (section === 'arms' && added.arms)}
          <li class:missing={!there && !here}>
            {#if there || here}
              <span class="mark"><Icon icon={faCircleCheck} /></span>
            {:else}
              <span class="ring" aria-hidden="true"></span>
            {/if}
            <span class="what">{SECTION_LABEL[section]}</span>
            <span class="state eu-muted">
              {#if there}
                on the card
              {:else if here}
                added here
              {:else if section === 'identity'}
                type it in step 1
              {:else if tool}
                <!-- The ring says it is missing; the words say so to a screen reader. -->
                <span class="eu-visually-hidden">missing:</span>
                <a href={tool.href} data-same-tab>Make it in {tool.name}</a>
              {:else}
                missing
              {/if}
            </span>
          </li>
        {/each}
      </ul>
    </section>
  </div>

  <!-- The card itself, and under it the two steps that take it away. On a wide screen the three
       stay in view beside the other steps while those scroll; on a phone the card comes first
       and these two steps last. -->
  <div class="side">
  <div class="stage" bind:this={stage}>
    <section class="eu-card" id="step-result" aria-labelledby="result-title">
      {#if game && faces}
        <h2 class="eu-card-title" id="result-title">
          <Icon icon={faIdCard} /> {name}: {game.name} card, the {turned ? 'back' : 'front'} <span class="eu-count">1500 × 2100</span>
        </h2>
        <div class="table game-table">
          <GameCard front={faces.front} back={faces.back} style={game.id} {name} words={description} still={ready && calm()} {masks} continent={continent || undefined} bind:this={table} bind:turned bind:sealed={() => sealed, (still) => { if (!still) opened = [...opened, style]; }} />
        </div>
      {:else}
        <h2 class="eu-card-title" id="result-title">
          <Icon icon={faIdCard} /> {name}: {size.name.toLowerCase()} <span class="eu-count">{size.width} × {size.height}</span>
        </h2>
        <div class="table">
          {#key dealt}
            <div class="dealt" class:deal={moving && dealt > 0} style:--ratio={size.width / size.height}>
              <img class="face" src={picture} alt={description} width={size.width} height={size.height} />
              <div class="back" aria-hidden="true"></div>
            </div>
          {/key}
        </div>
      {/if}

      <!-- What kind of card it is, right under the card; and, for a game card, its two buttons. -->
      <fieldset class="options">
        <legend class="eu-label">Card style</legend>
        <div class="eu-row">
          <label class="eu-pill" data-tip="The country fact card: flat, in six sizes and three layouts." data-tip-side="top">
            <input type="radio" name="style" value="fact" bind:group={style} />
            <span class="eu-check"><Icon icon={faCheck} /></span>
            <Icon icon={STYLE_ICON.fact} /> Fact card
          </label>
          {#if unlocked}
            {#each STYLES as entry (entry.id)}
              <label class="eu-pill" data-tip={entry.about} data-tip-side="top">
                <input type="radio" name="style" value={entry.id} bind:group={style} />
                <span class="eu-check"><Icon icon={faCheck} /></span>
                <Icon icon={STYLE_ICON[entry.id]} /> {entry.name}
              </label>
            {/each}
          {:else}
            <button type="button" class="eu-btn" aria-haspopup="dialog" data-tip="Three more card styles, for those who know the answer." data-tip-side="top" onclick={ask}><Icon icon={faLock} /> Unlock more</button>
          {/if}
        </div>
      </fieldset>
      {#if game}
        <div class="eu-row">
          {#if sealed && !(ready && calm())}
            <button type="button" class="eu-btn eu-btn--primary" onclick={() => table?.open()}><Icon icon={faBoxOpen} /> Open it</button>
          {:else}
            <button type="button" class="eu-btn" data-click="spin" onclick={() => (turned = !turned)}><Icon icon={faRotate} /> Turn it over</button>
          {/if}
          {#if style === 'arcane'}
            <button type="button" class="eu-btn" data-click="tumble" data-tip="Another natural pattern for the frame" data-tip-side="top" onclick={repattern}><Icon icon={faLeaf} /> New pattern</button>
          {/if}
        </div>
      {/if}

      <dialog class="eu-dialog" bind:this={gate} aria-labelledby="gate-title">
        <div class="eu-dialog-top">
          <h2 id="gate-title"><Icon icon={faLock} /> Three more card styles</h2>
          <button type="button" class="eu-btn eu-btn--quiet eu-btn--icon" aria-label="Close" onclick={() => gate?.close()}><Icon icon={faXmark} /></button>
        </div>
        <form class="eu-stack gate" onsubmit={answer}>
          <div class="eu-field">
            <label class="eu-label" for="gate-answer">Name a worldbuilding and roleplay writing community you know?</label>
            <input class="eu-input" id="gate-answer" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={guess} aria-describedby="gate-reply" />
            <p class="eu-help" id="gate-reply" role="status">{reply}</p>
          </div>
          <div class="eu-row">
            <button type="submit" class="eu-btn eu-btn--primary">Answer</button>
          </div>
        </form>
      </dialog>

      <details class="words">
        <summary class="eu-btn"><span class="chevron"><Icon icon={faChevronDown} /></span> The card in words</summary>
        <p class="eu-muted description">{description}</p>
      </details>
    </section>
  </div>
  <div class="after" bind:this={after} onfocusin={reveal}>
  <!-- Two cards, as the suite has it: "Save & share" keeps the card or passes it on; "Export"
       hands it over as text, in the formats other places take. -->
  <section class="eu-card" id="step-share" aria-labelledby="share-title">
    <h2 class="eu-card-title" id="share-title"><span class="eu-step">5</span><Icon icon={faShareNodes} /> Save &amp; share</h2>
    <!-- Three groups, each under its own small heading: the picture, the link and the words,
         the profile file. -->
    <div class="group">
      <h3 class="eu-kicker">{game ? 'This side of the card, as a picture' : 'The picture'}</h3>
      <div class="eu-row">
        <button type="button" class="eu-btn" data-click="bounce" onclick={() => save('image/png')}><Line icon={lineDownloadOutline} /> PNG</button>
        <button type="button" class="eu-btn" data-click="bounce" onclick={() => save('image/webp')}><Line icon={lineDownloadOutline} /> WebP</button>
        <button type="button" class="eu-btn" onclick={copyThePicture}><Line icon={copiedPicture ? lineConfirm : lineImage} /> {copiedPicture ? 'Copied' : 'Copy picture'}</button>
      </div>
    </div>
    <div class="group">
      <h3 class="eu-kicker">The link and the words</h3>
      <ShareButtons
        url={shareUrl}
        title={title(data)}
        text={`${summary(data)} Made with ${siteName}.`}
        {forumBody}
        description={() => description}
        markdown={() => markdown(data, shareUrl)}
        heading={`Share ${name}`}
        said={{ link: 'Link copied: the whole card is in it.' }}
      />
    </div>
    <div class="group">
      <h3 class="eu-kicker">The profile file</h3>
      <!-- The profile's two buttons, as every Eurth tool has them, here with their icons. -->
      <div class="eu-row">
        <button type="button" class="eu-btn" onclick={load}><Icon icon={faFolderOpen} /> Load profile</button>
        <button type="button" class="eu-btn" onclick={saveProfile} disabled={!saved} data-tip={saved ? undefined : 'Give the nation a name first'}><Icon icon={faFloppyDisk} /> Save profile</button>
      </div>
    </div>

    {#if link.verdict === 'too-long'}
      <p class="eu-help">
        This card is too big for a link ({link.length.toLocaleString('en-GB')} characters; the most that travels well is 8,000).
        {#if link.lighter}
          Copy link gives a link without {leftOut}; everything else is in it.
        {:else}
          Copy link gives the plain address.
        {/if}
        The picture and the profile file carry the whole card. Nothing is kept in this browser.
      </p>
    {:else if link.verdict === 'long'}
      <p class="eu-help">
        This card's link is long ({link.length.toLocaleString('en-GB')} characters). It works, but some apps cut long links short; the picture always arrives
        whole, and the profile file carries your nation from one Eurth tool to the next. Nothing is kept in this browser.
      </p>
    {:else}
      <p class="eu-help">The link holds the whole card, so it brings this card back exactly. The profile file carries your nation from one Eurth tool to the next. Nothing is kept in this browser.</p>
    {/if}
    {#if profile === null && saved}
      <p class="eu-help">Save profile starts a new profile file with this nation's names and basics. The other tools add their parts to it.</p>
    {/if}
  </section>

  <section class="eu-card" id="step-export" aria-labelledby="export-title">
    <h2 class="eu-card-title" id="export-title"><span class="eu-step">6</span><Icon icon={faFileExport} /> Export</h2>
    <ExportPanel name={`${fileSlug(name, 'nation')}-card`} {formats} />

    {#if wiki.named && (wiki.files.length || wiki.wanted.length)}
      <div class="group">
        <h3 class="eu-kicker">{wiki.files.length ? 'Pictures for the wiki' : 'For the wiki'}</h3>
        {#if wiki.files.length}
          <div class="eu-row">
            {#each wiki.files as file (file.kind)}
              <button type="button" class="eu-btn" data-click="bounce" onclick={() => saveFile(file)}>
                <Line icon={lineDownloadOutline} />
                {file.kind === 'flag' ? 'Flag' : 'Arms'}
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <p class="eu-help">
        {#if wiki.files.length}
          The wiki infobox asks for its pictures by name. {wiki.files.length === 1 ? 'This download carries its name' : 'These downloads carry their names'}, such as “{wiki.files[0]?.name}”: upload {wiki.files.length === 1 ? 'it to IIWiki as it is' : 'them to IIWiki as they are'}.
        {/if}
        {#if wiki.wanted.length}
          It also asks for {wiki.wanted.map((file) => `“${file}”`).join(' and ')}: upload a picture of your own under {wiki.wanted.length === 1 ? 'that name' : 'each name'}, or take {wiki.wanted.length === 1 ? 'its' : 'their'} lines out.
        {/if}
        {#if tools.wiki}
          <a href={tools.wiki.href} data-same-tab>{tools.wiki.name} writes the rest of the page.</a>
        {/if}
      </p>
    {/if}
  </section>
  </div>
  </div>
  <!-- A phone only: the card in small, in the corner, once the card itself has scrolled away. -->
  {#if away && !past}
    <button type="button" class="peek" aria-haspopup="dialog" aria-label={`Show ${name}'s card large`} onclick={() => large?.showModal()}>
      <img src={faces ? (turned ? faces.back : faces.front) : picture} alt="" />
      <span class="grow" aria-hidden="true"><Icon icon={faUpRightAndDownLeftFromCenter} /></span>
    </button>
  {/if}
  <dialog class="eu-dialog" bind:this={choice} aria-labelledby="ask-title" onclose={() => (held = null)}>
    <div class="eu-stack">
      <h2 id="ask-title">Add to {name}, or replace it?</h2>
      <p>
        {name} is loaded. <strong>Add</strong> and {held?.profiles.length === 1 ? "the file's parts join" : `the ${held?.profiles.length ?? ''} files' parts join`} the ones
        you have: where both hold the same part, the newer one is kept, and what you typed here stays. <strong>Replace</strong> and the card starts again from
        {held?.profiles.length === 1 ? 'the file' : 'the files'} alone.
      </p>
      <div class="eu-row">
        <button type="button" class="eu-btn eu-btn--primary" onclick={() => decide(true)}><Icon icon={faLayerGroup} /> Add to {name}</button>
        <button type="button" class="eu-btn" onclick={() => decide(false)}><Icon icon={faFolderOpen} /> Replace it</button>
        <button type="button" class="eu-btn" onclick={() => choice?.close()}>Keep mine</button>
      </div>
    </div>
  </dialog>
  <dialog class="eu-dialog look" bind:this={large} aria-label={`${name}'s card`}>
    <div class="eu-dialog-top">
      <h2><Icon icon={faIdCard} /> {name}</h2>
      <button type="button" class="eu-btn eu-btn--quiet eu-btn--icon" aria-label="Close" onclick={() => large?.close()}><Icon icon={faXmark} /></button>
    </div>
    <img src={faces ? (turned ? faces.back : faces.front) : picture} alt={description} />
  </dialog>
  <span class="end" bind:this={end}></span>
</div>

<style>
  .card-tool {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
    gap: var(--space-6);
    align-items: start;
  }

  .card-tool {
    /* How tall the steps' bar is: the card and every jump to a step stop under it. */
    --steps-bar: 3rem;
  }

  .controls {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  /* A few buttons that belong together, under a small heading of their own. */
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .group h3,
  .set h3 {
    margin: 0;
  }

  /* A group of fields in a step: a rule above it and a small heading in capitals, so it reads
     as a heading and not as one more field's label. */
  .set {
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--line);
  }

  .sections {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0 var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* The mark, the part's name, and what there is to say about it: three columns, the last one
     set to the right and never broken, so every row reads the same on a phone. */
  .sections li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--space-2);
    min-height: var(--size-target);
    border-top: 1px solid var(--line);
  }

  .sections .what {
    font-weight: 700;
  }

  .sections .state {
    text-align: right;
    white-space: nowrap;
  }

  .sections a {
    display: inline-flex;
    align-items: center;
    min-height: var(--size-target);
  }

  /* There: a green tick. Filled or not is told by the icon's shape and by the words beside it
     as well, never by the colour alone. */
  .mark {
    display: inline-flex;
    color: var(--success-text);
  }

  /* Still missing: an empty dotted ring where the tick would be, and quieter words. */
  .ring {
    flex: none;
    width: 1em;
    height: 1em;
    border: 2px dotted var(--ink-muted);
    border-radius: var(--radius-full);
    box-sizing: border-box;
  }

  .sections .missing .what {
    font-weight: 400;
    color: var(--ink-muted);
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: var(--space-4);
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }

  /* A legend brings two pixels of its own to the left, and takes no part in the gap. */
  .options > legend {
    margin-bottom: var(--space-2);
    padding: 0;
  }

  /* The card, with "Save & share" and "Export" under it, stays in view beside the steps on a
     wide screen: one block, pinned by its top. Its room (--loose, measured in the script) is
     long enough to keep the card whole until step 3 has gone by; then the block scrolls on. */
  @media (min-width: 861px) {
    .card-tool {
      grid-template-rows: auto minmax(var(--loose, 0px), auto);
    }
  }

  .side {
    position: sticky;
    /* Below the name's line, which the shell keeps at the top of the window, and the steps' bar. */
    top: calc(var(--eu-sticky-top, 0px) + var(--steps-bar) + var(--space-4));
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .stage {
    min-width: 0;
  }

  .after {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  /* The card's own colour: the browser's picker, the size of a button, and the colour in words. */
  .colour {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    align-self: flex-start;
    min-height: var(--size-target);
    cursor: pointer;
  }

  .colour input {
    flex: none;
    width: calc(var(--size-target) * 1.25);
    height: var(--size-target);
    padding: 2px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-sm);
    background: var(--surface);
    cursor: pointer;
  }

  .colour input:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }

  /* The table the card is dealt onto. */
  .table {
    display: flex;
    justify-content: center;
    padding: var(--space-4);
    border-radius: var(--radius-md);
    background: var(--surface);
    perspective: 1600px;
    overflow: hidden;
  }

  /* As wide as the column, but never taller than most of the window: a story is a tall card. */
  .dealt {
    position: relative;
    width: min(100%, calc(min(52vh, 40rem) * var(--ratio)));
    aspect-ratio: var(--ratio);
    transform-style: preserve-3d;
  }

  .face,
  .back {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    backface-visibility: hidden;
  }

  .face {
    display: block;
    outline: 1px solid var(--line);
  }

  .back {
    transform: rotateY(180deg);
    background: var(--surface);
    border: 1px solid var(--line-strong);
    box-sizing: border-box;
  }

  .deal {
    animation: deal 460ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
  }

  @keyframes deal {
    0% {
      transform: translate(-24%, -34%) rotate(-12deg) rotateY(180deg);
    }
    55% {
      transform: translate(0, 0) rotate(0deg) rotateY(180deg);
    }
    100% {
      transform: translate(0, 0) rotate(0deg) rotateY(0deg);
    }
  }


  /* A part that opens and shuts: a button with an arrow that turns over when it is open. */
  .words summary {
    list-style: none;
  }

  .words summary::-webkit-details-marker {
    display: none;
  }

  .words .chevron {
    display: inline-flex;
    transition: transform 0.15s;
  }

  .words[open] .chevron {
    transform: rotate(180deg);
  }

  .words[open] summary {
    margin-bottom: var(--space-3);
  }

  @media (prefers-reduced-motion: reduce) {
    .words .chevron {
      transition: none;
    }
  }

  .description {
    margin: 0;
    white-space: pre-line;
  }

  /* A game card needs room to lean: nothing is clipped at the table's edge. */
  .game-table {
    overflow: visible;
    padding-block: var(--space-6);
  }

  .explain {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .explain p {
    margin: 0;
  }

  /* The small copy of the card, for a phone (see below): out of the way on a wide screen. */
  .peek {
    display: none;
  }

  /* A mark at the tool's foot, to know when the page has scrolled past it. It takes no room. */
  .card-tool {
    position: relative;
  }

  .end {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 1px;
    height: 1px;
    pointer-events: none;
  }

  .look img {
    display: block;
    width: auto;
    max-width: 100%;
    max-height: 72dvh;
    margin: var(--space-4) auto 0;
    border-radius: var(--radius-sm);
  }

  @media (max-width: 860px) {
    .card-tool {
      grid-template-columns: minmax(0, 1fr);
    }

    /* The compromise on a phone: the card is not pinned, but once it has scrolled away a copy
       of it waits in the corner, always up to date; a tap shows it large. It is as large as
       it can be and still leave the fields to the left of it and above it free: under half
       the screen's width, and no taller than a fifth of its height or so. */
    .peek {
      position: fixed;
      right: var(--space-3);
      bottom: var(--space-3);
      z-index: 40;
      display: block;
      padding: 4px;
      border: 2px solid var(--line-strong);
      border-radius: var(--radius-sm);
      background: var(--surface);
      cursor: pointer;
    }

    .peek img {
      display: block;
      width: auto;
      max-width: min(46vw, 12rem);
      height: auto;
      max-height: min(26dvh, 13rem);
      border-radius: 4px;
    }

    /* A sign on its corner that it opens larger. */
    .grow {
      position: absolute;
      top: calc(var(--space-3) * -1);
      left: calc(var(--space-3) * -1);
      display: grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border: 2px solid var(--surface);
      border-radius: 50%;
      background: var(--ink);
      color: var(--surface);
      font-size: 0.75rem;
    }

    .grow :global(svg) {
      width: 1em;
      max-width: none;
      height: 1em;
    }

    .peek:focus-visible {
      outline: 3px solid var(--focus-ring);
      outline-offset: 2px;
    }

    /* On a phone the card comes first and scrolls away with the page: pinned, it would cover
       the field being typed in whenever the keyboard is up. The two steps under it go last. */
    .side {
      display: contents;
    }

    .stage {
      order: -1;
    }

    .after {
      order: 1;
      /* As near to step 4 as the steps are to each other. */
      margin-top: calc(var(--space-4) - var(--space-6));
    }
  }
</style>
