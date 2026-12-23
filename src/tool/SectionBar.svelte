<script lang="ts">
  /*
   * The steps of the tool as a bar that stays in view, as Governmint has for its sections: each
   * step with its own icon in its own colour, and the one the visitor is at underlined in that
   * colour and set bold. It stops under the suite's pinned name line (--eu-sticky-top).
   *
   * The bar only links to the steps and says which one is on screen; it holds no settings.
   * Where the steps don't fit, the row scrolls sideways, with an arrow and a fade on the side
   * that has more.
   */
  import { faChevronLeft, faChevronRight, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
  import { calm } from '@eurth/style';
  import Icon from '@eurth/style/components/Icon.svelte';
  import { allowance, pinned, scrollFor } from './reveal.ts';

  export interface Step {
    /** The id of the step's section on the page. */
    id: string;
    name: string;
    icon: IconDefinition;
    /** The step's own colour: one of the suite's `--cat-` colours. */
    swatch: string;
    /** A number, where the step is one to take in order. */
    step?: number;
    /** True for a step that only a narrow screen needs a way to (the card is always in view on a wide one). */
    narrowOnly?: boolean;
    /**
     * True for a step that stands beside the others on a wide screen, in a block that is pinned
     * there: it counts as the one on screen only once the others have gone by.
     */
    aside?: boolean;
  }

  let { steps }: { steps: Step[] } = $props();

  let bar = $state<HTMLElement>();
  let list = $state<HTMLUListElement>();
  let current = $state('');
  // The step last jumped to from this bar, and where the page stood once it got there.
  let jumped = { id: '', at: 0 };

  // Which step is on screen: the last one whose top has passed under the bar.
  $effect(() => {
    if (!bar) return;
    let waiting = 0;
    const read = () => {
      waiting = 0;
      // A step counts once its top is in the upper part of the window: a jump from this bar
      // lands a step a little under it, and that must count too.
      const line = Math.max((bar?.getBoundingClientRect().bottom ?? 0) + 32, innerHeight * 0.4);
      const wide = matchMedia('(min-width: 861px)').matches;
      let at = '';
      let top = -Infinity;
      const topOf = (step: Step) => document.getElementById(step.id)?.getBoundingClientRect().top;
      // The steps in the pinned block stand beside the others on a wide screen, and stay where
      // they are while the others scroll. They wait their turn: until the others have all come
      // up, or until the visitor asks for one of them by name and the page is there or further.
      const gone = steps.every((step) => step.aside || step.narrowOnly || (topOf(step) ?? Infinity) <= line);
      const asked = steps.some((step) => step.aside && step.id === jumped.id) && scrollY >= jumped.at - 4;
      // The lowest step that has come up this far, among the ones in a column.
      const lowest = (column: Step[]) => {
        for (const step of column) {
          const here = topOf(step);
          if (here !== undefined && here <= line && here > top) [at, top] = [step.id, here];
        }
      };
      // Once it is their turn the pinned steps come first: a step beside them may stand lower.
      if (wide && (gone || asked)) lowest(steps.filter((step) => step.aside));
      // The card's own step is beside the others on a wide screen, not one of them.
      if (!at) lowest(steps.filter((step) => !(wide && (step.aside || step.narrowOnly))));
      at ||= steps.find((step) => !(step.narrowOnly && wide))?.id ?? '';
      // At the very foot of the page the last step is the one on screen, however short it is.
      const last = steps.filter((step) => !step.narrowOnly).at(-1);
      // ...unless the visitor has just asked for another one by name, and it is in the window.
      if (last && innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && scrollY > 0) {
        const named = steps.find((step) => step.id === jumped.id);
        const where = named && topOf(named);
        at = named && where !== undefined && where >= 0 && where < innerHeight && scrollY >= jumped.at - 4 ? named.id : last.id;
      }
      current = at;
    };
    const ask = () => (waiting ||= requestAnimationFrame(read));
    read();
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(waiting);
      removeEventListener('scroll', ask);
      removeEventListener('resize', ask);
    };
  });

  // Whether more steps are hidden to the left or the right.
  let more = $state({ left: false, right: false });
  function measure() {
    if (!list) return;
    more = { left: list.scrollLeft > 2, right: list.scrollLeft + list.clientWidth < list.scrollWidth - 2 };
  }
  $effect(() => {
    if (!list) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  });

  // A step in a pinned block doesn't move while the page scrolls, so the browser's own jump to
  // it lands short (see reveal.ts). The bar takes the visitor there itself.
  function jump(event: MouseEvent, id: string) {
    const target = document.getElementById(id);
    if (!target || !pinned(target)) return;
    event.preventDefault();
    const to = scrollFor(target, allowance());
    jumped = { id, at: to };
    scrollTo({ top: to, behavior: calm() ? 'instant' : 'smooth' });
    target.focus({ preventScroll: true });
  }

  function slide(direction: 1 | -1) {
    list?.scrollBy({ left: direction * list.clientWidth * 0.7, behavior: calm() ? 'auto' : 'smooth' });
  }

  // The current step's link stays in view when the row scrolls sideways. Only the row moves.
  $effect(() => {
    const link = list?.querySelector<HTMLElement>(`[href="#${current}"]`);
    if (!list || !link) return;
    const left = link.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + link.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: left - 16, behavior: calm() ? 'auto' : 'smooth' });
    }
  });
</script>

<nav class="bar" aria-label="Steps" data-steps-bar bind:this={bar}>
  <div class={['row', more.left && 'more-left', more.right && 'more-right']}>
    {#if more.left}
      <button type="button" class="slide left" aria-label="Show earlier steps" onclick={() => slide(-1)}><Icon icon={faChevronLeft} /></button>
    {/if}
    <ul bind:this={list} onscroll={measure}>
      {#each steps as step (step.id)}
        <li class={[step.narrowOnly && 'narrow-only']}>
          <a href="#{step.id}" onclick={(event) => jump(event, step.id)} aria-current={current === step.id ? 'step' : undefined} style:--swatch={step.swatch}>
            <span class="sign"><Icon icon={step.icon} /></span>
            <span class="name" data-name={step.name}>{step.name}</span>
          </a>
        </li>
      {/each}
    </ul>
    {#if more.right}
      <button type="button" class="slide right" aria-label="Show more steps" onclick={() => slide(1)}><Icon icon={faChevronRight} /></button>
    {/if}
  </div>
</nav>

<style>
  /* Under the suite's pinned name line, which sets --eu-sticky-top (0 without it). */
  .bar {
    position: sticky;
    top: var(--eu-sticky-top, 0px);
    z-index: 5;
    grid-column: 1 / -1;
    min-height: var(--steps-bar, 3rem);
    border-bottom: 1px solid var(--line);
    /* The page's own ground, in either theme. */
    background: var(--surface);
  }

  /* A step jumped to, or a field reached with Tab, stops clear of this bar as well as of the
     name's line: the suite's own allowance, plus the bar's height. */
  :global(html:has([data-steps-bar])) {
    scroll-padding-top: calc(var(--eu-sticky-top, 0px) + var(--space-4) + var(--steps-bar, 3rem));
  }

  .row {
    position: relative;
    display: flex;
    min-width: 0;
  }

  ul {
    display: flex;
    flex: 1;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-x: auto;
    scrollbar-width: none;
  }

  /* More steps off to one side: a fade and an arrow on that side. */
  .more-left ul {
    mask-image: linear-gradient(to right, transparent 0, #000 48px);
  }

  .more-right ul {
    mask-image: linear-gradient(to left, transparent 0, #000 48px);
  }

  .more-left.more-right ul {
    mask-image: linear-gradient(to right, transparent 0, #000 48px, #000 calc(100% - 48px), transparent 100%);
  }

  a {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--steps-bar, 3rem);
    padding: 0 var(--space-3);
    color: var(--ink);
    font: var(--type-body-sm);
    text-decoration: none;
    white-space: nowrap;
  }

  a:hover {
    background: var(--hover);
  }

  a:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: -3px;
  }

  /* Where you are: the step's link, bold and underlined in its own colour. */
  a[aria-current] {
    font-weight: 700;
    box-shadow: inset 0 -4px 0 var(--swatch);
  }

  /* Each name keeps room for its bold self (an unseen bold copy sets the width), so the links
     don't shift as the current one turns bold. */
  .name {
    display: inline-grid;
  }

  .name::after {
    content: attr(data-name) / '';
    height: 0;
    visibility: hidden;
    font-weight: 700;
    user-select: none;
    pointer-events: none;
  }

  .name,
  .name::after {
    grid-area: 1 / 1;
  }

  .sign {
    display: inline-flex;
    flex: none;
    color: var(--swatch);
    font-size: 1.15em;
  }

  /* Every icon gets the same box, so the names line up, and a width of its own. Without one
     Safari gives the icon no width at all: the kit keeps a picture inside its parent
     (max-width: 100%), and this parent is only as wide as the icon. */
  .sign :global(svg) {
    width: 1.25em;
    max-width: none;
    height: 1em;
  }

  /* The icons give a little nudge under the pointer. */
  @media (prefers-reduced-motion: no-preference) {
    .sign {
      transition: transform 0.2s cubic-bezier(0.3, 1.6, 0.6, 1);
    }

    a:hover .sign {
      transform: translateY(-2px) rotate(-8deg);
    }
  }

  .slide {
    position: absolute;
    top: 50%;
    z-index: 1;
    display: inline-grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    padding: 0;
    border: 1px solid var(--line-strong);
    border-radius: 50%;
    background: var(--surface);
    color: var(--ink);
    transform: translateY(-50%);
    cursor: pointer;
  }

  .slide:hover {
    background: var(--hover);
  }

  .slide.left {
    left: 0;
  }

  .slide.right {
    right: 0;
  }

  .narrow-only {
    display: none;
  }

  @media (max-width: 860px) {
    .narrow-only {
      display: block;
    }
  }
</style>
