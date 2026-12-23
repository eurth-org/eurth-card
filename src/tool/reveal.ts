// Reaching something inside a pinned block. On a wide screen the card and the two steps under
// it are pinned beside the others (position: sticky), and the block is taller than most
// windows. While it is pinned its lower part stands still however far the page scrolls, so the
// browser's own "scroll this into view" lands short: for a jump from the steps' bar, and for a
// button reached with the Tab key. This works out where the page has to be instead.

/**
 * How far down the page must be scrolled for the top of `target` to stand `under` pixels below
 * the top of the window. It is found by trying it out, all before anything is painted, and the
 * page is put back where it was: the caller does the scrolling, at its own pace.
 */
export function scrollFor(target: HTMLElement, under: number): number {
  const from = scrollY;
  let stuck = false;
  for (let tries = 0; tries < 80; tries += 1) {
    const off = target.getBoundingClientRect().top - under;
    if (Math.abs(off) < 1) break;
    const before = scrollY;
    // While the block is pinned the target stands still: longer strides, until it comes loose.
    scrollBy({ top: stuck && off > 0 ? Math.max(off, 240) : off, behavior: 'instant' });
    if (scrollY === before) break;
    stuck = Math.abs(target.getBoundingClientRect().top - under - off) < 1;
  }
  const to = scrollY;
  scrollTo({ top: from, behavior: 'instant' });
  return to;
}

/** True when the element sits in a block that is pinned while the page scrolls. */
export function pinned(target: HTMLElement): boolean {
  for (let node = target.parentElement; node; node = node.parentElement) {
    if (getComputedStyle(node).position === 'sticky') return true;
  }
  return false;
}

/** The room the page keeps free at the top of the window: the name's line and the steps' bar. */
export function allowance(): number {
  return parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
}
