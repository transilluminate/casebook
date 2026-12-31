/**
 * A clip: an image that moves (`# image:` shows either). Its frames are on one sheet, and one shows at a time, so it can
 * be stopped, and gone through with a slider or its arrow keys, and the marks are always those of the frame on show.
 *
 * It goes round for as long as it is on screen. With reduced motion it starts paused.
 */
import { Pause, Play } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { CaseImage } from '../../manifest.ts';
import { BASE } from '../../route.ts';
import { motionReduced } from '../../settings.ts';

/** Where a clip is up to, and what moves it on. A still image is always at its one frame. */
export function useClip(clip: CaseImage['clip']) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(() => !motionReduced());
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!clip || !el || typeof IntersectionObserver !== 'function') return setSeen(true);
    const io = new IntersectionObserver(([e]) => setSeen(Boolean(e?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!clip || !playing || !seen) return;
    const id = setInterval(() => setFrame((f) => (f + 1) % clip.frames), 1000 / clip.fps);
    return () => clearInterval(id);
  }, [clip, playing, seen]);

  return { frame, playing, setPlaying, setFrame, box };
}

/** One frame of the sheet, filling the picture's frame. */
export function Sheet({ image, frame, alt = image.alt }: { image: CaseImage; frame: number; alt?: string }) {
  const { frames, cols } = image.clip!;
  const rows = Math.ceil(frames / cols);
  const [x, y] = [frame % cols, Math.floor(frame / cols)];
  return (
    <div class="clip__sheet">
      <img
        class="clip__img"
        src={BASE + image.src}
        alt={alt}
        style={{
          width: `${cols * 100}%`,
          height: `${rows * 100}%`,
          transform: `translate(${(-x / cols) * 100}%, ${(-y / rows) * 100}%)`,
        }}
      />
    </div>
  );
}

export function ClipControls({ frames, at }: { frames: number; at: ReturnType<typeof useClip> }) {
  const { frame, playing, setPlaying, setFrame } = at;
  const Icon = playing ? Pause : Play;
  return (
    <div class="clip__controls">
      <button type="button" class="icon-button" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>
        <Icon size={20} aria-hidden="true" />
      </button>
      <input
        class="clip__slider"
        type="range"
        min={0}
        max={frames - 1}
        value={frame}
        aria-label="Frame"
        aria-valuetext={`${frame + 1} of ${frames}`}
        onInput={(e) => {
          setPlaying(false);
          setFrame(Number(e.currentTarget.value));
        }}
      />
    </div>
  );
}
