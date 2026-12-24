/**
 * Keeps an insert where it was on screen while it changes under the learner (a pick list gaining an expert's view, a
 * calculator its working). Without this, the browser's scroll anchoring holds some option further down still, and the
 * insert jumps up by whatever grew above it. Call before the change; call what it returns once the change is laid out.
 */
export function holdScrollPosition(el: HTMLElement | null): () => void {
  const top = el?.getBoundingClientRect().top;
  return () => {
    if (!el || top === undefined) return;
    const shift = el.getBoundingClientRect().top - top;
    if (Math.abs(shift) < 0.5) return;
    (el.closest<HTMLElement>('.player__scroll') ?? document.scrollingElement)?.scrollBy(0, shift);
  };
}
