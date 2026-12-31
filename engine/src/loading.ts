import { useLayoutEffect } from 'preact/hooks';

/** The tree or the outline in the page (engine/index.html), there before this script was. */
const loading = document.getElementById('loading');
let waiting = 0;

/**
 * Called once the first page is drawn: what stood in fades off it, unless something there still waits for its content.
 * How long it must first stay is its loading-stay animation (styles/loading.css); while that's still in its delay, it
 * hasn't been seen, and goes at once.
 */
export function drawn() {
  if (waiting || !loading) return;
  const stay = loading.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName === 'loading-stay');
  if (stay && Number(stay.currentTime) < Number(stay.effect?.getTiming().delay)) return loading.remove();
  const fade = () => {
    if (waiting) return;
    loading.classList.add('loading--done');
    void Promise.allSettled(loading.getAnimations().map((a) => a.finished)).then(() => loading.remove());
  };
  if (stay) void stay.finished.then(fade, fade);
  else fade();
}

/** For what waits for content: the loading page stays until it goes. */
export function useLoading() {
  useLayoutEffect(() => {
    waiting++;
    return () => {
      waiting--;
      drawn();
    };
  }, []);
}
