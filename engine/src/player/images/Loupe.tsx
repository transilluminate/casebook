/**
 * A magnifier, as in photo software: a circle over the point looked at, showing it larger, a cross at its centre. For an
 * ECG or an image alike. Seen only, never in the way: the pointer goes through it. By keyboard, Enlarge does its job.
 */
import { ZoomIn } from 'lucide-preact';
import type { ComponentChildren } from 'preact';

/** How much it magnifies what is on screen. */
const LOUPE_ZOOM = 3;

export function LoupeChip({ on, toggle }: { on: boolean; toggle: () => void }) {
  return (
    <button type="button" class="chip" aria-pressed={on} onClick={toggle}>
      <ZoomIn size={16} aria-hidden="true" />
      Loupe
    </button>
  );
}

export function Loupe({
  at,
  drawing,
  stage,
  zoom = LOUPE_ZOOM,
  children,
}: {
  /** Where it looks, as fractions of the drawing. */
  at: readonly [number, number];
  drawing: { current: HTMLElement | null };
  /** What it is placed in: outside the drawing's own clipping, so it may spill over the edge. */
  stage: { current: HTMLElement | null };
  zoom?: number;
  /** A copy of the drawing, which fills the box it is given. */
  children: ComponentChildren;
}) {
  const box = drawing.current?.getBoundingClientRect();
  const room = stage.current?.getBoundingClientRect();
  if (!box || !room) return null;
  const [fx, fy] = at;
  const [w, h] = [box.width * zoom, box.height * zoom];
  // The drawing's point, wherever its frame has scrolled it.
  const left = box.left - room.left + fx * box.width;
  const top = box.top - room.top + fy * box.height;
  return (
    <div class="loupe" style={{ left: `${left}px`, top: `${top}px` }} aria-hidden="true">
      <div class="loupe__view" style={{ width: `${w}px`, height: `${h}px`, transform: `translate(${-fx * w}px, ${-fy * h}px)` }}>
        {children}
      </div>
    </div>
  );
}
