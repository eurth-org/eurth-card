<script lang="ts">
  /*
   * A game card on the table: it tilts with the pointer, catches the light, and turns over on a
   * click, Enter or Space. The two sides arrive as pictures (data addresses of the engine's
   * SVG), so nothing a profile holds is ever markup here.
   *
   * The tilt is hover-tilt (Simon Goellner), bundled unchanged: it gives the lean, the spring,
   * the lift and the shadow, and hands down where the pointer is. The light, the foil and the
   * glitter are Card's own CSS, drawn from those numbers. Only the "holo" style gets the foil.
   * These styles are the one place Card is allowed gradients and shine; the fact card stays flat.
   *
   * With reduced motion (the device's setting or the footer's switch) nothing tilts or shines
   * and the card turns over at once.
   */
  import { HoverTilt } from 'hover-tilt';
  import type { StyleId } from '../card/deck.ts';

  let {
    front,
    back,
    style,
    name,
    words,
    still = false,
    turned = $bindable(false),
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
  } = $props();
</script>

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
        <span class="iris"></span><span class="foil"></span><span class="sparkle"></span><span class="glare"></span><span class="sweep"></span>
      </span>
      <span class="side back">
        <img src={back} alt={turned ? `The back of ${name}'s card: its seats, its history and its other facts.` : ''} width="750" height="1050" />
        <span class="glare"></span>
      </span>
    </span>
  </button>
</HoverTilt>

<style>
  :global(.tilt) {
    display: block;
    width: min(100%, calc(min(56vh, 40rem) * 750 / 1050));
    perspective: 900px;
    border-radius: 4.8% / 3.4%;
  }

  .game {
    /* hover-tilt hands down where the pointer is (0 to 1 each way) and how far the card has
       woken up (0 to 1). Everything below is drawn from those three numbers. */
    --x: var(--hover-tilt-x, 0.5);
    --y: var(--hover-tilt-y, 0.5);
    --on: var(--hover-tilt-opacity, 0);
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

  .game:focus-visible {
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
    opacity: 0;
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

  /* The foil style only. Four layers, each drawn from where the pointer is:
       iris     a soft rainbow multiplied into the pale plates, faint at rest, deep when lit;
       foil     saturated bars crossed with fine lines, dodged into the colour, so the frame
                and the field blaze while the plates stay readable;
       sparkle  glitter that shows only where the light falls;
       sweep    a glint that crosses the card now and then while nobody is touching it. */
  .holo .iris {
    background: linear-gradient(
      calc(110deg + (var(--x) - 0.5) * 60deg),
      hsl(340 100% 82%),
      hsl(40 100% 80%),
      hsl(90 90% 80%),
      hsl(170 90% 78%),
      hsl(220 100% 84%),
      hsl(280 100% 85%),
      hsl(340 100% 82%)
    );
    background-size: 220% 220%;
    background-position: calc(var(--x) * 100%) calc(var(--y) * 100%);
    mix-blend-mode: multiply;
    opacity: calc(0.1 + var(--on) * 0.6);
  }

  .holo .foil {
    background-image:
      repeating-linear-gradient(0deg, rgb(255 255 255 / 0.14) 0 1px, transparent 1px 4px),
      repeating-linear-gradient(
        calc(120deg + (var(--x) - 0.5) * 50deg),
        hsl(350 100% 60%) 0%,
        hsl(35 100% 58%) 8%,
        hsl(60 100% 60%) 16%,
        hsl(140 90% 50%) 24%,
        hsl(190 100% 55%) 32%,
        hsl(250 100% 68%) 40%,
        hsl(300 100% 62%) 46%,
        hsl(350 100% 60%) 52%
      );
    background-size:
      100% 100%,
      300% 300%;
    background-position:
      0 0,
      calc(10% + var(--x) * 80%) calc(10% + var(--y) * 80%);
    background-blend-mode: overlay;
    mix-blend-mode: color-dodge;
    filter: brightness(0.75) contrast(1.6) saturate(1.4);
    opacity: calc(0.1 + var(--on) * 0.46);
  }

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
  }
</style>
