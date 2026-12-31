import { useLayoutEffect } from 'preact/hooks';

/** The tree in engine/index.html, there before this script was. */
const tree = document.getElementById('loading');
let waiting = 0;

/**
 * Called once the first page is drawn: the tree fades off it, unless something there still waits for its content. How
 * long the tree must first stay is its loading-stay animation (styles/loading.css); while that's still in its delay, the
 * tree hasn't been seen, and goes at once.
 */
export function drawn() {
  if (waiting || !tree) return;
  const stay = tree.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName === 'loading-stay');
  if (stay && Number(stay.currentTime) < Number(stay.effect?.getTiming().delay)) return tree.remove();
  const fade = () => {
    if (waiting) return;
    tree.classList.add('loading--done');
    void Promise.allSettled(tree.getAnimations().map((a) => a.finished)).then(() => tree.remove());
  };
  if (stay) void stay.finished.then(fade, fade);
  else fade();
}

/** For what stands in while content is fetched: the tree stays until it goes. */
export function useLoading() {
  useLayoutEffect(() => {
    waiting++;
    return () => {
      waiting--;
      drawn();
    };
  }, []);
}
