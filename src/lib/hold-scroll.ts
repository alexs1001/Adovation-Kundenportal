/** The closest part inside `root` that has something to scroll. */
function innerScroller(root: Element, from: EventTarget | null): Element | null {
  for (let el = from instanceof Element ? from : null; el && el !== root; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}

/**
 * Keeps the page still while `layer` lies over it, also beside it: gestures on the backdrop
 * would scroll the page otherwise. The page is never locked (no `overflow: hidden` on <html>
 * or <body>), and a layer that is no longer on screen stops nothing, so the page can be
 * scrolled again the moment the layer is gone, whatever way it went.
 */
export function holdScroll(layer: HTMLElement): () => void {
  const stop = (e: WheelEvent | TouchEvent) => {
    if (layer.getClientRects().length === 0) return;
    if ("touches" in e && e.touches.length > 1) return; // zooming
    if (e.cancelable && !innerScroller(layer, e.target)) e.preventDefault();
  };
  window.addEventListener("wheel", stop, { passive: false });
  window.addEventListener("touchmove", stop, { passive: false });
  return () => {
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchmove", stop);
  };
}
