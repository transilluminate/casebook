/**
 * The Casebook mark: an open book, the story forking out of its spine to two endings. Its colours are the theme's, so
 * it follows light and dark. The tab icon (design/favicon.svg) draws the same paths; tests/design keeps them in step.
 */
export const LOGO = {
  book: 'M16 9.5 C12.5 7.3 8 7 3.5 8 V25 C8 24 12.5 24.3 16 26.5 C19.5 24.3 24 24 28.5 25 V8 C24 7 19.5 7.3 16 9.5 Z',
  fork: 'M16 26 V18 M16 18 L10 12.5 M16 18 L22 12.5',
  ends: [
    [10, 12.5],
    [22, 12.5],
  ],
} as const;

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
