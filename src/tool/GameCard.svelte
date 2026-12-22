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
   * the nation's own arms across the rest of the card, and a criss-cross radiance on the edge.
   * Every style arrives wrapped, and a press opens it: the foil style in a foil pack, the spell
   * style in a booster, the numbers style in a box with a lid. Each carries the Eurth yurt.
   *
   * With reduced motion (the device's setting or the footer's switch) nothing tilts or shines,
   * there is no wrapper, and the card turns over at once.
   */
  import yurtMark from '@eurth/style/assets/eurth-yurt.svg?raw';
  import { HoverTilt } from 'hover-tilt';
  import type { StyleId } from '../card/deck.ts';
  import type { HoloMasks } from './holo.ts';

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
    tint = '#5b6470',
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
    /** Whether the card is still in its wrapper: a foil pack, a booster, or a box with a lid. */
    sealed?: boolean;
    /** Where the foil style's light falls, on each side. */
    masks?: { front: HoloMasks; back: HoloMasks };
    /** The continent's colour, for the pack. */
    tint?: string;
  } = $props();

  let opening = $state(false);
  const packed = $derived(sealed && !still);
  // The Eurth yurt, as it is, for the front of the wrapper. A picture, like everything else here.
  const yurt = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(yurtMark)}`;
  // What each style comes wrapped in, in words.
  const WRAPPER = {
    holo: { what: 'A sealed foil pack', line: 'One foil card' },
    arcane: { what: 'A sealed booster', line: 'One spell card' },
    trumps: { what: 'A closed card box', line: 'Six numbers to play' },
  } as const;

  // The pack comes apart, then it is gone: the card was under it all along.
  function open() {
    if (opening) return;
    opening = true;
    setTimeout(() => {
      sealed = false;
      opening = false;
    }, 850);
  }
</script>

<div class="holder">
  {#if packed}
    <button type="button" class={['pack', style, opening && 'opening']} style:--tint={tint} aria-label={`${WRAPPER[style].what} with ${name}'s card inside. Press to open it.`} onclick={open}>
      <span class="crimp top"></span>
      <span class="wrap">
        <span class="rays"></span>
        <span class="burst">{WRAPPER[style].line}</span>
        <span class="emblem"><img src={yurt} alt="" width="257" height="257" /></span>
        <span class="label">
          <strong>{name}</strong>
          <span class="press">Press to open</span>
        </span>
      </span>
      <span class="crimp foot"></span>
    </button>
  {/if}
  <div class={['under', packed && !opening && 'hidden', opening && 'rising']} inert={packed && !opening}>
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
              <span class="region" style={masks.front.window}><i class="beams"></i></span>
              <span class="region" style={masks.front.field}><i class="hologram" style={masks.front.hologram} class:plain={!masks.front.hologram}></i></span>
              <span class="region" style={masks.front.edge}><i class="radiant"></i></span>
            {/if}
            <span class="sparkle"></span><span class="glare"></span><span class="sweep"></span>
          </span>
          <span class="side back">
            <img src={back} alt={turned ? `The back of ${name}'s card: its seats, its history and its other facts.` : ''} width="750" height="1050" />
            {#if style === 'holo' && masks}
              <span class="region" style={masks.back.field}><i class="hologram" style={masks.back.hologram} class:plain={!masks.back.hologram}></i></span>
              <span class="region" style={masks.back.edge}><i class="radiant"></i></span>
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
    animation: rise 0.85s cubic-bezier(0.2, 0.8, 0.2, 1) both;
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

  .side > span {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  /* A part of the card, cut out with its mask (holo.ts); the light inside fills it. */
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

  .side > .sparkle,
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
    mix-blend-mode: multiply;
    filter: saturate(1.5) contrast(1.1);
    opacity: calc(0.6 + var(--on) * 0.4);
  }

  /* The rest of the card: the nation's own arms, over and over, as a hologram. */
  .hologram {
    /* Overlay keeps dark words dark: the arms tint the pale plates and brighten the field,
       and never sit on top of the text. */
    background-image: repeating-linear-gradient(calc(125deg + (var(--x) - 0.5) * 70deg), var(--bright));
    background-size: 90% 90%;
    background-position: calc(var(--x) * 140%) calc(var(--y) * 140%);
    mix-blend-mode: overlay;
    opacity: calc(0.3 + var(--on) * 0.36);
  }

  /* No arms yet: diamonds stand in. */
  .hologram.plain {
    -webkit-mask-image: repeating-linear-gradient(45deg, #000 0 5px, transparent 5px 16px), repeating-linear-gradient(-45deg, #000 0 5px, transparent 5px 16px);
    mask-image: repeating-linear-gradient(45deg, #000 0 5px, transparent 5px 16px), repeating-linear-gradient(-45deg, #000 0 5px, transparent 5px 16px);
    -webkit-mask-size: auto;
    mask-size: auto;
    opacity: calc(0.12 + var(--on) * 0.4);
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
    mix-blend-mode: color-dodge;
    filter: brightness(0.85) contrast(1.5) saturate(1.5);
    opacity: calc(0.55 + var(--on) * 0.45);
  }

  /* Glitter that shows only where the light falls, and a glint that crosses the card now and
     then while nobody is touching it. */
  .holo .sparkle {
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
    mix-blend-mode: color-dodge;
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

  /* The wrapper. Three kinds, one for each style, built from the same parts: two ends (top and
     foot), a face (wrap) with rays, a burst, the yurt in an emblem, and a label. Words sit on
     white or on near-black, whatever the continent's colour. */
  .pack {
    --ink: #16181d;
    position: absolute;
    inset: -2.5% -3.5%;
    z-index: 2;
    display: flex;
    flex-direction: column;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    cursor: pointer;
    font: inherit;
    filter: drop-shadow(0 10px 14px rgb(0 0 0 / 0.28));
    -webkit-tap-highlight-color: transparent;
  }

  .pack:hover .emblem,
  .pack:focus-visible .emblem {
    transform: scale(1.06) rotate(-3deg);
  }

  .crimp {
    flex: none;
    height: 7%;
  }

  .wrap {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5%;
    overflow: hidden;
  }

  .rays {
    position: absolute;
    inset: -30%;
    background: repeating-conic-gradient(from 0deg at 50% 46%, rgb(255 255 255 / 0.34) 0 7.5deg, transparent 7.5deg 15deg);
    -webkit-mask-image: radial-gradient(circle at 50% 46%, #000 12%, transparent 62%);
    mask-image: radial-gradient(circle at 50% 46%, #000 12%, transparent 62%);
    animation: turn 40s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  .emblem {
    position: relative;
    display: grid;
    place-items: center;
    width: 46%;
    aspect-ratio: 1;
    border: 5px solid var(--ink);
    border-radius: 50%;
    background: #ffffff;
    box-shadow:
      0 0 0 6px var(--tint),
      0 0 0 9px var(--ink),
      inset 0 -10px 0 rgb(0 0 0 / 0.08);
    transition: transform 0.25s ease;
  }

  .emblem img {
    display: block;
    width: 74%;
    height: auto;
  }

  .label {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    max-width: 84%;
    padding: var(--space-2) var(--space-4);
    border: 3px solid var(--ink);
    border-radius: var(--radius-md);
    background: #ffffff;
    text-align: center;
    font: var(--type-body);
  }

  .label strong {
    font: var(--type-heading);
  }

  .press {
    padding: 0 var(--space-3);
    border-radius: 999px;
    background: var(--ink);
    color: #ffffff;
    font-weight: 700;
  }

  .burst {
    position: absolute;
    top: 5%;
    left: -2%;
    padding: var(--space-1) var(--space-6) var(--space-1) var(--space-4);
    background: var(--ink);
    color: #ffffff;
    font: var(--type-body-sm);
    font-weight: 700;
    transform: rotate(-8deg);
    clip-path: polygon(0 0, 100% 0, calc(100% - 12px) 50%, 100% 100%, 0 100%);
  }

  /* 1. The foil pack: saw-tooth ends, a seam down the back, a sheen that crosses it. */
  .holo .crimp,
  .arcane .crimp {
    background: repeating-linear-gradient(90deg, color-mix(in srgb, var(--tint) 50%, #ffffff) 0 4px, color-mix(in srgb, var(--tint) 70%, #000000) 4px 8px);
  }

  .holo .top,
  .arcane .top {
    -webkit-mask:
      conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / 16px 30% repeat-x,
      linear-gradient(#000 0 0) bottom / 100% 71% no-repeat;
    mask:
      conic-gradient(from 135deg at top, #0000, #000 1deg 89deg, #0000 90deg) top / 16px 30% repeat-x,
      linear-gradient(#000 0 0) bottom / 100% 71% no-repeat;
  }

  .holo .foot,
  .arcane .foot {
    -webkit-mask:
      conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 16px 30% repeat-x,
      linear-gradient(#000 0 0) top / 100% 71% no-repeat;
    mask:
      conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 16px 30% repeat-x,
      linear-gradient(#000 0 0) top / 100% 71% no-repeat;
  }

  .holo .wrap {
    background:
      linear-gradient(100deg, transparent 20%, rgb(255 255 255 / 0.6) 32%, transparent 44%, transparent 62%, rgb(255 255 255 / 0.35) 72%, transparent 84%),
      linear-gradient(90deg, rgb(0 0 0 / 0.28), transparent 7%, transparent 93%, rgb(0 0 0 / 0.28)),
      linear-gradient(125deg, hsl(350 90% 70% / 0.6), hsl(50 100% 70% / 0.6), hsl(150 80% 65% / 0.6), hsl(200 95% 70% / 0.6), hsl(280 95% 75% / 0.6)),
      linear-gradient(180deg, color-mix(in srgb, var(--tint) 70%, #ffffff), var(--tint) 40%, color-mix(in srgb, var(--tint) 65%, #000000));
    background-size:
      220% 100%,
      auto,
      auto,
      auto;
    background-blend-mode: normal, normal, soft-light, normal;
    animation: gleam 4.5s ease-in-out infinite;
  }

  @keyframes gleam {
    0%,
    40% {
      background-position:
        120% 0,
        0 0,
        0 0,
        0 0;
    }

    100% {
      background-position:
        -60% 0,
        0 0,
        0 0,
        0 0;
    }
  }

  /* 2. The booster: near-black, with the continent's colour glowing through, a ruled border
     and a book face. The yurt sits under a pointed arch. */
  .arcane .wrap {
    background:
      linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.16) 42%, transparent 54%),
      radial-gradient(circle at 50% 44%, color-mix(in srgb, var(--tint) 70%, #ffffff) 0%, var(--tint) 26%, #1b1c20 72%);
    background-size:
      220% 100%,
      auto;
    font-family: 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif;
    animation: gleam 6s ease-in-out infinite;
  }

  .arcane .wrap::after {
    content: '';
    position: absolute;
    inset: 3.5%;
    border: 2px solid #f7f5f0;
    outline: 1px solid #f7f5f0;
    outline-offset: 5px;
    pointer-events: none;
  }

  .arcane .rays {
    background: repeating-conic-gradient(from 0deg at 50% 46%, rgb(255 255 255 / 0.16) 0 3deg, transparent 3deg 12deg);
  }

  .arcane .emblem {
    width: 44%;
    aspect-ratio: 5 / 6;
    border-radius: 50% 50% 8% 8% / 42% 42% 6% 6%;
    background: #f7f5f0;
  }

  .arcane .label,
  .arcane .label strong,
  .arcane .burst {
    font-family: inherit;
  }

  .arcane .label {
    border-radius: 4px;
    background: #f7f5f0;
  }

  .arcane .burst {
    top: auto;
    bottom: 6%;
    left: 50%;
    padding: var(--space-1) var(--space-4);
    transform: translateX(-50%);
    clip-path: none;
    background: none;
    color: #ffffff;
    font-style: italic;
    text-shadow: 0 0 0 #1b1c20;
  }

  /* 3. The box: a lid with a thumb notch, and a body with the name on a white front. */
  .trumps .top {
    position: relative;
    z-index: 1;
    height: 20%;
    border: 3px solid var(--ink);
    border-radius: 12px 12px 0 0;
    background:
      radial-gradient(circle at 50% 100%, #ffffff 0 13%, var(--ink) 13% 15%, transparent 15%),
      linear-gradient(180deg, color-mix(in srgb, var(--tint) 75%, #ffffff), var(--tint) 70%, color-mix(in srgb, var(--tint) 70%, #000000));
    transform-origin: 50% 0;
  }

  .trumps .foot {
    height: 3.5%;
    border: 3px solid var(--ink);
    border-top: 0;
    border-radius: 0 0 12px 12px;
    background: color-mix(in srgb, var(--tint) 60%, #000000);
  }

  .trumps .wrap {
    gap: 4%;
    border-inline: 3px solid var(--ink);
    background:
      linear-gradient(90deg, rgb(0 0 0 / 0.16), transparent 5%, transparent 95%, rgb(0 0 0 / 0.16)),
      linear-gradient(180deg, var(--tint) 0 9%, var(--ink) 9% 10%, #ffffff 10% 86%, var(--ink) 86% 87%, var(--tint) 87%);
  }

  .trumps .rays {
    background: repeating-conic-gradient(from 0deg at 50% 46%, color-mix(in srgb, var(--tint) 30%, #ffffff) 0 7.5deg, transparent 7.5deg 15deg);
  }

  .trumps .emblem {
    width: 40%;
  }

  .trumps .burst {
    top: 14%;
  }

  /* Opening. A pack tears across the top and drops away; the box's lid swings up first. */
  .pack.opening .top {
    animation: tear 0.7s ease-in both;
  }

  .pack.opening .wrap,
  .pack.opening .foot {
    animation: drop 0.8s ease-in both;
  }

  .trumps.opening .top {
    animation: lift 0.7s ease-in both;
  }

  @keyframes tear {
    100% {
      transform: translate(18%, -260%) rotate(14deg);
      opacity: 0;
    }
  }

  @keyframes lift {
    45% {
      transform: perspective(600px) rotateX(70deg);
      opacity: 1;
    }

    100% {
      transform: perspective(600px) rotateX(110deg) translateY(-40%);
      opacity: 0;
    }
  }

  @keyframes drop {
    100% {
      transform: translateY(70%);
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

    .wrap,
    .rays,
    .pack.opening .top,
    .pack.opening .wrap,
    .pack.opening .foot,
    .under.rising {
      animation: none;
    }
  }
</style>
