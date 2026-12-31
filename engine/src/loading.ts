import { useLayoutEffect } from 'preact/hooks';

/** The tree in engine/index.html, there before this script was. */
const tree = document.getElementById('loading');
let waiting = 0;

/** Called once the first page is drawn: the tree goes, unless something on the page still waits for its content. */
export function drawn() {
  if (!waiting) tree?.remove();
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
