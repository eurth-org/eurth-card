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

<HoverTilt class="tilt" tiltFactor={still ? 0 : 1.2} scaleFactor={still ? 1 : 1.05} glareIntensity={0} shadow={!still} shadowBlur={28} exitDelay={120}>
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
        <span class="foil"></span><span class="sparkle"></span><span class="glare"></span>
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
    width: min(100%, calc(min(78vh, 44rem) * 750 / 1050));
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

  /* The foil style only: a rainbow that slides as the card tilts, and glitter where the light falls. */
  .holo .foil {
    background: repeating-linear-gradient(
      calc(115deg + (var(--x) - 0.5) * 40deg),
      hsl(350 95% 62%) 0%,
      hsl(40 98% 58%) 7%,
      hsl(62 98% 58%) 14%,
      hsl(150 85% 52%) 21%,
      hsl(195 95% 55%) 28%,
      hsl(265 90% 66%) 35%,
      hsl(350 95% 62%) 42%
    );
    background-size: 260% 260%;
    background-position: calc(20% + var(--x) * 60%) calc(20% + var(--y) * 60%);
    mix-blend-mode: color-dodge;
    filter: brightness(0.66) contrast(1.4) saturate(1.2);
    opacity: calc(var(--on) * 0.36);
  }

  .holo .sparkle {
    background-image:
      radial-gradient(circle, rgb(255 255 255 / 0.95) 0 1.1px, transparent 1.6px), radial-gradient(circle, rgb(255 255 255 / 0.8) 0 0.8px, transparent 1.3px),
      radial-gradient(circle, rgb(255 255 255 / 0.9) 0 1.4px, transparent 2px);
    background-size:
      23px 29px,
      17px 13px,
      41px 37px;
    background-position:
      calc(var(--x) * 14px) calc(var(--y) * 14px),
      calc(var(--x) * -22px) calc(var(--y) * 18px),
      calc(var(--y) * 26px) calc(var(--x) * -12px);
    -webkit-mask-image: radial-gradient(circle at calc(var(--x) * 100%) calc(var(--y) * 100%), #000 0%, rgb(0 0 0 / 0.35) 30%, transparent 62%);
    mask-image: radial-gradient(circle at calc(var(--x) * 100%) calc(var(--y) * 100%), #000 0%, rgb(0 0 0 / 0.35) 30%, transparent 62%);
    mix-blend-mode: color-dodge;
    opacity: calc(var(--on) * 0.9);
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
