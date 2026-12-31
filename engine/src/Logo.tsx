import { LOGO } from './mark.ts';

/** The Casebook mark, in the theme's colours. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg class="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d={LOGO.book} class="logo__book" />
      <path d={LOGO.fork} class="logo__fork" />
      {LOGO.ends.map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r={2} class="logo__end" />
      ))}
    </svg>
  );
}
