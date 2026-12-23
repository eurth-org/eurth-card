<script lang="ts">
  /*
   * A game card on the table: it tilts with the pointer, catches the light, and turns over on a
   * click, Enter or Space. The two sides arrive as pictures (data addresses of the engine's
   * SVG), so nothing a profile holds is ever markup here.
   *
   * The tilt is hover-tilt (Simon Goellner), bundled unchanged: it gives the lean, the spring,
   * the lift and the shadow, and hands down where the pointer is. All of the light is Card's own
   * CSS, drawn from those numbers. These styles are the one place Card is allowed gradients and
   * shine; the fact card stays flat.
   *
   * The foil style ("holo") has three kinds of light, each cut to its part of the card with a
   * mask (see holo.ts): beams of colour in the window behind the flag and arms, a hologram of
   * the nation's own arms on the plate the words sit on (only while the card is tilted), and a
   * criss-cross radiance on the edge.
   * Every style arrives wrapped: the foil style in a sleeve, the spell style in a booster, the
   * numbers style in a box, each a picture drawn by wrapper.ts with the Eurth yurt in a medallion.
   * A press rips it in two along a ragged line that is different every time (tear.ts), and the
   * card is underneath. The button under the table opens it too (the `open` this component gives).
   *
   * With reduced motion (the device's setting or the footer's switch) nothing tilts or shines,
   * there is no wrapper, and the card turns over at once.
   */
  import yurtMark from '@eurth/style/assets/eurth-yurt.svg?raw';
  import { HoverTilt } from 'hover-tilt';
  import type { ContinentId, StyleId } from '../card/deck.ts';
  import { dataAddress } from '../card/render.ts';
  import { wrapperArt } from '../card/wrapper.ts';
  import type { HoloMasks } from './holo.ts';
  import { tearOf, type Tear } from './tear.ts';

  let {
    front,
    back,
    style,
    name,
    words,
    still = false,
    turned = $bindable(false),
    sealed = $bindable(false),
    masks,
    continent,
  }: {
    /** The front and the back, as pictures. */
    front: string;
    back: string;
    style: StyleId;
    /** The nation's name, for the button's own name. */
    name: string;
    /** The card in words: read out as the picture's description. */
    words: string;
    /** True when nothing should move. */
    still?: boolean;
    /** Whether the back is showing. */
    turned?: boolean;
    /** Whether the card is still in its wrapper: a sleeve, a booster or a box. */
    sealed?: boolean;
    /** Where the foil style's light falls, on each side. */
    masks?: { front: HoloMasks; back: HoloMasks };
    /** The nation's continent, for the wrapper's colour. */
    continent?: ContinentId | undefined;
  } = $props();

  const packed = $derived(sealed && !still);
  // The wrapper, as a picture. The yurt goes in as the suite's own file, unchanged.
  const art = $derived(dataAddress(wrapperArt({ style, continent, name, yurt: yurtMark })));
  // What each style comes wrapped in, in words.
  const WRAPPER = { holo: 'A sealed card sleeve', arcane: 'A sealed booster', trumps: 'A sealed card box' } as const;
  // The rip, once it has started: where the wrapper tears, and which way.
  let tear = $state.raw<Tear>();
  const RIP = 950;

  /** Rips the wrapper open; the card was under it all along. */
  export function open() {
    if (tear || !packed) return;
    tear = tearOf();
    setTimeout(() => {
      sealed = false;
      tear = undefined;
    }, RIP);
  }
</script>

<div class="holder">
  {#if packed}
    <div class="packing">
      <HoverTilt class="tilt" tiltFactor={tear ? 0 : 1.1} scaleFactor={tear ? 1 : 1.04} glareIntensity={0} shadow={!tear} shadowBlur={30} exitDelay={120}>
        <button type="button" class={['pack', tear && 'ripping']} aria-label={`${WRAPPER[style]} with ${name}'s card inside. Open it.`} onclick={open}>
          <span class="whole">
            <img src={art} alt="" width="750" height="1050" draggable="false" />
            <span class="gloss"></span><span class="sheen"></span>
          </span>
          {#if tear}
            {#each [tear.left, tear.right] as half, index (index)}
              <span class="half" style:--hinge-x="{tear.hinge.x}%" style:--hinge-y="{tear.hinge.y}%" style:--away={index ? 1 : -1} style:--spin={(index ? 1 : -1) * (tear.fromTop ? 1 : -1)}>
                <span class="inside" style:clip-path={half.inside}></span>
                <img src={art} alt="" width="750" height="1050" draggable="false" style:clip-path={half.face} />
              </span>
            {/each}
            {#each tear.scraps as scrap, index (index)}
              <i class="scrap" style:left="{scrap.x}%" style:top="{scrap.y}%" style:width="{scrap.size}%" style:clip-path={scrap.shape} style:--dx="{scrap.dx}%" style:--dy="{scrap.dy}%" style:--turn="{scrap.turn}deg" style:animation-delay="{120 + index * 25}ms"></i>
            {/each}
          {/if}
        </button>
      </HoverTilt>
    </div>
  {/if}
  <div class={['under', packed && !tear && 'hidden', tear && 'rising']} inert={packed && !tear}>
    <HoverTilt class="tilt" tiltFactor={still ? 0 : 1.5} scaleFactor={still ? 1 : 1.07} glareIntensity={0} shadow={!still} shadowBlur={28} exitDelay={120}>
      <button
        type="button"
        class={['game', style, still && 'still']}
        aria-pressed={turned}
        aria-label={`${name}: the ${turned ? 'back' : 'front'} of the card. Press to turn it over.`}
        onclick={() => (turned = !turned)}
      >
        <span class="flip">
          <span class="side front">
            <img src={front} alt={turned ? '' : words} width="750" height="1050" />
            {#if style === 'holo' && masks}
              <span class="region window" style={masks.front.window}><i class="beams"></i></span>
              <span class="region words" style={masks.front.field}><i class="hologram" style={masks.front.hologram}></i></span>
              <span class="region edge" style={masks.front.edge}><i class="radiant"></i></span>
            {/if}
            {#if style === 'holo' && masks}
              <span class="region glitter" style={masks.front.glitter}><i class="sparkle"></i></span>
            {/if}
            <span class="glare"></span><span class="sweep"></span>
          </span>
          <span class="side back">
            <img src={back} alt={turned ? `The back of ${name}'s card: its seats, its history and its other facts.` : ''} width="750" height="1050" />
            {#if style === 'holo' && masks}
              <span class="region words" style={masks.back.field}><i class="hologram" style={masks.back.hologram}></i></span>
              <span class="region edge" style={masks.back.edge}><i class="radiant"></i></span>
            {/if}
            <span class="glare"></span>
          </span>
        </span>
      </button>
    </HoverTilt>
  </div>
</div>

<style>
  .holder {
    position: relative;
    width: min(100%, calc(min(56vh, 40rem) * 750 / 1050));
  }

  :global(.tilt) {
    display: block;
    width: 100%;
    perspective: 900px;
    border-radius: 4.8% / 3.4%;
  }

  .under.hidden {
    visibility: hidden;
  }

  .under.rising {
    animation: rise 0.95s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }

  @keyframes rise {
    0% {
      transform: scale(0.9);
      opacity: 0;
    }

    45% {
      opacity: 1;
    }

    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  .game {
    /* hover-tilt hands down where the pointer is (0 to 1 each way) and how far the card has
       woken up (0 to 1). Everything below is drawn from those three numbers. */
    --x: var(--hover-tilt-x, 0.5);
    --y: var(--hover-tilt-y, 0.5);
    --on: var(--hover-tilt-opacity, 0);
    /* A rainbow, bright and soft: the two the layers are made of. */
    --bright: hsl(350 100% 60%) 0%, hsl(35 100% 58%) 14%, hsl(60 100% 60%) 28%, hsl(140 90% 50%) 42%, hsl(190 100% 55%) 57%, hsl(250 100% 68%) 71%, hsl(300 100% 62%) 85%, hsl(350 100% 60%) 100%;
    --soft: hsl(350 95% 78%) 0%, hsl(40 100% 74%) 14%, hsl(75 90% 72%) 28%, hsl(150 85% 70%) 42%, hsl(195 95% 74%) 57%, hsl(255 95% 80%) 71%, hsl(310 95% 78%) 85%, hsl(350 95% 78%) 100%;
    display: block;
    position: relative;
    width: 100%;
    aspect-ratio: 750 / 1050;
    padding: 0;
    border: 0;
    border-radius: 4.8% / 3.4%;
    background: none;
    cursor: pointer;
    transform-style: preserve-3d;
    -webkit-tap-highlight-color: transparent;
  }

  .game:focus-visible,
  .pack:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 6px;
  }

  .flip {
    position: absolute;
    inset: 0;
    display: block;
    transform-style: preserve-3d;
    transition: transform 0.7s cubic-bezier(0.2, 0.8, 0.25, 1.1);
  }

  .game[aria-pressed='true'] .flip {
    transform: rotateY(180deg);
  }

  .side {
    position: absolute;
    inset: 0;
    display: block;
    overflow: hidden;
    border-radius: 4.8% / 3.4%;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .side.back {
    transform: rotateY(180deg);
  }

  .side img {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* Each layer of light keeps to the card's round corners itself: the side's own clipping
     does not always hold once the card is turned in space, and light would show past a corner. */
  .side > span {
    position: absolute;
    inset: 0;
    border-radius: 4.8% / 3.4%;
    pointer-events: none;
  }

  /* A part of the card, cut out with its mask (holo.ts); the light inside fills it. A masked
     element is a group of its own, so the light can only mix with the card from here: a blend
     mode on the light inside would mix with nothing, and lie flat over the words. */
  .region.window {
    mix-blend-mode: multiply;
  }

  /* Multiply only ever darkens: ink stays ink, and the pale plate takes the colour. */
  .region.words {
    mix-blend-mode: multiply;
  }

  .region.edge {
    mix-blend-mode: color-dodge;
  }

  .region > i {
    position: absolute;
    inset: 0;
    display: block;
  }

  /* Every style: a soft light that follows the pointer, as on a card under a lamp. */
  .side > .glare {
    background: radial-gradient(circle at calc(var(--x) * 100%) calc(var(--y) * 100%), rgb(255 255 255 / 0.55) 0%, rgb(255 255 255 / 0.18) 22%, rgb(0 0 0 / 0.22) 90%);
    mix-blend-mode: overlay;
    opacity: calc(var(--on) * 0.85);
  }

  .side.back > .glare {
    transform: scaleX(-1);
  }

  .side > .sweep {
    opacity: 0;
  }

  /* The window behind the flag and the arms: upright beams of colour that slide as the card
     turns, with a band of light across them. Always a little lit: it is foil, even at rest. */
  .beams {
    background-image: linear-gradient(115deg, transparent 30%, rgb(255 255 255 / 0.85) 50%, transparent 70%), repeating-linear-gradient(90deg, var(--soft));
    background-size:
      300% 300%,
      55% 100%;
    background-position:
      calc(var(--x) * 100%) calc(var(--y) * 100%),
      calc(var(--x) * 160%) 0;
    background-blend-mode: soft-light;
    filter: saturate(1.5) contrast(1.1);
    opacity: calc(0.6 + var(--on) * 0.4);
  }

  /* The plate the words sit on: the nation's own arms, over and over, as a hologram. Nothing of
     it shows on a card at rest; it comes up as the card is tilted. */
  .hologram {
    /* Soft colours, so the plate stays pale enough to read every word on it. */
    background-image: repeating-linear-gradient(calc(125deg + (var(--x) - 0.5) * 70deg), var(--soft));
    background-size: 90% 90%;
    background-position: calc(var(--x) * 140%) calc(var(--y) * 140%);
    opacity: calc(var(--on) * 0.64);
  }

  /* The edge: a fine criss-cross that throws every colour back. */
  .radiant {
    background-image:
      repeating-linear-gradient(45deg, rgb(255 255 255 / 0.6) 0 1.5px, transparent 1.5px 7px), repeating-linear-gradient(-45deg, rgb(255 255 255 / 0.6) 0 1.5px, transparent 1.5px 7px),
      linear-gradient(calc(120deg + (var(--x) - 0.5) * 90deg), var(--bright));
    background-size:
      auto,
      auto,
      260% 260%;
    background-position:
      0 0,
      0 0,
      calc(var(--x) * 100%) calc(var(--y) * 100%);
    background-blend-mode: overlay, overlay, normal;
    filter: brightness(0.85) contrast(1.5) saturate(1.5);
    opacity: calc(0.55 + var(--on) * 0.45);
  }

  /* Glitter that shows only where the light falls, and never on the flag or the arms; and a
     glint that crosses the card now and then while nobody is touching it. */
  .region.glitter {
    mix-blend-mode: color-dodge;
  }

  .sparkle {
    background-image:
      radial-gradient(circle, rgb(255 255 255 / 0.95) 0 1.2px, transparent 1.8px), radial-gradient(circle, rgb(255 255 255 / 0.85) 0 0.9px, transparent 1.4px),
      radial-gradient(circle, rgb(255 255 255 / 0.95) 0 1.7px, transparent 2.4px);
    background-size:
      23px 29px,
      17px 13px,
      41px 37px;
    background-position:
      calc(var(--x) * 18px) calc(var(--y) * 18px),
      calc(var(--x) * -26px) calc(var(--y) * 22px),
      calc(var(--y) * 30px) calc(var(--x) * -16px);
    -webkit-mask-image: radial-gradient(circle at calc(var(--x) * 100%) calc(var(--y) * 100%), #000 0%, rgb(0 0 0 / 0.4) 34%, transparent 68%);
    mask-image: radial-gradient(circle at calc(var(--x) * 100%) calc(var(--y) * 100%), #000 0%, rgb(0 0 0 / 0.4) 34%, transparent 68%);
    opacity: var(--on);
  }

  .holo .side > .glare {
    opacity: var(--on);
  }

  .holo .sweep {
    background: linear-gradient(105deg, transparent 42%, rgb(255 255 255 / 0.6) 50%, transparent 58%);
    background-size: 260% 100%;
    background-repeat: no-repeat;
    mix-blend-mode: overlay;
    opacity: calc(1 - var(--on));
    animation: sweep 6s ease-in-out infinite;
  }

  @keyframes sweep {
    0%,
    55% {
      background-position: 140% 0;
    }

    100% {
      background-position: -40% 0;
    }
  }

  /* The wrapper: one picture over the card, a little larger than it, that leans with the pointer
     and catches the light. */
  .packing {
    position: absolute;
    inset: -2%;
    z-index: 2;
  }

  .pack {
    --x: var(--hover-tilt-x, 0.5);
    --y: var(--hover-tilt-y, 0.5);
    --on: var(--hover-tilt-opacity, 0);
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 750 / 1050;
    padding: 0;
    border: 0;
    border-radius: 5% / 3.6%;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .pack img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    user-select: none;
  }

  .whole {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
    filter: drop-shadow(0 8px 12px rgb(0 0 0 / 0.3));
    /* A wrapper waiting to be opened breathes a little. */
    animation: breathe 3.6s ease-in-out infinite;
  }

  @keyframes breathe {
    50% {
      transform: translateY(-0.8%) rotate(-0.5deg);
    }
  }

  /* Light on the wrapping: a soft spot where the pointer is, and a band that crosses it now and then. */
  .gloss,
  .sheen {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
  }

  .gloss {
    background: radial-gradient(circle at calc(var(--x) * 100%) calc(var(--y) * 100%), rgb(255 255 255 / 0.55), rgb(255 255 255 / 0.12) 28%, transparent 55%);
    mix-blend-mode: soft-light;
    opacity: calc(0.35 + var(--on) * 0.65);
  }

  .sheen {
    background: linear-gradient(105deg, transparent 38%, rgb(255 255 255 / 0.5) 48%, rgb(255 255 255 / 0.12) 54%, transparent 62%);
    background-size: 260% 100%;
    mix-blend-mode: overlay;
    animation: sheen 5.5s ease-in-out infinite;
  }

  @keyframes sheen {
    0%,
    55% {
      background-position: 130% 0;
    }

    100% {
      background-position: -90% 0;
    }
  }

  /* The rip. The whole wrapper gives way to its two halves, which hinge on the far end of the
     tear, open like a V from the end where it started, and fall away. */
  .ripping .whole {
    animation: none;
    opacity: 0;
    transition: opacity 0s 70ms;
  }

  .half {
    position: absolute;
    inset: 0;
    transform-origin: var(--hinge-x) var(--hinge-y);
    filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.3));
    animation: rip 0.95s cubic-bezier(0.5, 0, 0.75, 0.4) both;
  }

  /* The bare inside of the wrapping, which shows as a pale rim along the torn edge. */
  .inside {
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, #ffffff, #d9dde3 40%, #f6f7f9 60%, #c4c9d1);
  }

  @keyframes rip {
    0%,
    7% {
      transform: none;
      opacity: 1;
    }

    16% {
      transform: rotate(calc(var(--spin) * 2.5deg));
    }

    46% {
      transform: translate(calc(var(--away) * 4%), 0) rotate(calc(var(--spin) * 13deg));
      opacity: 1;
    }

    100% {
      transform: translate(calc(var(--away) * 85%), 34%) rotate(calc(var(--spin) * 38deg));
      opacity: 0;
    }
  }

  .scrap {
    position: absolute;
    aspect-ratio: 1;
    background: linear-gradient(135deg, #ffffff, #c4c9d1);
    opacity: 0;
    animation: scatter 0.75s cubic-bezier(0.2, 0.6, 0.4, 1) both;
  }

  @keyframes scatter {
    0% {
      transform: none;
      opacity: 1;
    }

    100% {
      transform: translate(var(--dx), var(--dy)) rotate(var(--turn));
      opacity: 0;
    }
  }

  /* Nothing moves, nothing shines, and the card turns over at once. */
  .still .flip {
    transition: none;
  }

  .still .side > span {
    display: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .flip {
      transition: none;
    }

    .side > span {
      display: none;
    }

    .whole,
    .sheen,
    .half,
    .scrap,
    .under.rising {
      animation: none;
    }
  }
</style>
