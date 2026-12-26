/** The closest part inside `root` that has something to scroll. */
function innerScroller(root: Element, from: EventTarget | null): Element | null {
  for (let el = from instanceof Element ? from : null; el && el !== root; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  }
  return null;
}

/**
 * Keeps the page still while `layer` lies over it. Only gestures on the layer itself are
 * stopped: the page is never locked (no `overflow: hidden` on <html> or <body>), so it can
 * be scrolled again the moment the layer is gone, whatever way it went.
 */
export function holdScroll(layer: HTMLElement): () => void {
  const stop = (e: WheelEvent | TouchEvent) => {
    if ("touches" in e && e.touches.length > 1) return; // zooming
    if (e.cancelable && !innerScroller(layer, e.target)) e.preventDefault();
  };
  layer.addEventListener("wheel", stop, { passive: false });
  layer.addEventListener("touchmove", stop, { passive: false });
  return () => {
    layer.removeEventListener("wheel", stop);
    layer.removeEventListener("touchmove", stop);
  };
}
