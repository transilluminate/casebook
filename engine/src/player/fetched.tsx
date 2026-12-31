/** A file of a picture's or an ECG's own (its marks as drawn, its samples), fetched once however many times it is shown. */
import { useEffect, useState } from 'preact/hooks';
import { BASE } from '../route.ts';

const files = new Map<string, Promise<unknown>>();
export function fetched<T>(src: string): Promise<T> {
  let p = files.get(src);
  if (!p) {
    p = fetch(BASE + src).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json();
    });
    p.catch(() => files.delete(src));
    files.set(src, p);
  }
  return p as Promise<T>;
}

/** The same (none, for no file); if it doesn't arrive, trying again is a button, since reloading the page would lose their place. */
export function useFetched<T>(src: string | null | undefined) {
  const [got, setGot] = useState<{ src: string; file: T } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    if (!src) return;
    fetched<T>(src).then(
      (file) => live && setGot({ src, file }),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [src, tries]);
  // Not the last one's, while the next is on its way.
  return { got: got && got.src === src ? got.file : null, failed, retry: () => setTries((n) => n + 1) };
}

/** What shows in place of one that didn't arrive. */
export function NotLoaded({ what, retry }: { what: string; retry: () => void }) {
  return (
    <>
      {what} didn’t load. Check your connection, then:{' '}
      <button type="button" class="link-button" onClick={retry}>
        Try again
      </button>
    </>
  );
}
