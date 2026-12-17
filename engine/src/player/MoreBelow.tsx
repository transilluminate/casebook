/**
 * A quiet "More below" marker, pinned to the bottom of the scrolling story while there is more of it below the fold
 * (easy to miss in a short iframe). It fades out at the bottom, where the footer's rule marks the end. It takes no
 * room, so nothing moves. Mouse and touch only: keyboards and screen readers scroll as usual.
 */
import { ChevronDown } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { motionReduced } from '../settings.ts';

/** Below this, what is left is a margin, not more page. */
const SLACK = 32;

export function MoreBelow() {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const scroller = ref.current?.parentElement;
    if (!scroller) return;
    const check = () => setMore(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > SLACK);
    check();
    scroller.addEventListener('scroll', check, { passive: true });
    // The story grows as it is played, and the frame can be resized.
    const resized = new ResizeObserver(check);
    resized.observe(scroller);
    for (const child of scroller.children) resized.observe(child);
    return () => {
      scroller.removeEventListener('scroll', check);
      resized.disconnect();
    };
  }, []);

  const down = () => {
    const scroller = ref.current?.parentElement;
    scroller?.scrollBy({ top: scroller.clientHeight * 0.8, behavior: motionReduced() ? 'auto' : 'smooth' });
  };

  return (
    <div class="more" ref={ref} aria-hidden="true">
      <button type="button" tabIndex={-1} class={more ? 'more__pill more__pill--on' : 'more__pill'} onClick={down}>
        <ChevronDown size={16} aria-hidden="true" />
        More below
      </button>
    </div>
  );
}
