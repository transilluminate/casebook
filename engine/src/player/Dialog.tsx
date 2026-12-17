/** A modal dialog on the native <dialog>: it traps focus, closes on Escape and makes the page behind it inert. */
import { X } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** `drawer` slides in from the side, for the case notes on narrow screens. */
  variant?: 'centre' | 'drawer';
  children: ComponentChildren;
}

export function Dialog({ open, onClose, title, variant = 'centre', children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const heading = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement as HTMLElement | null;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      class={`dialog dialog--${variant}`}
      aria-labelledby={heading}
      onClose={() => {
        onClose();
        opener.current?.focus();
      }}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close(); // a click on the backdrop
      }}
    >
      <div class="dialog__head">
        <h2 id={heading}>{title}</h2>
        <button type="button" class="icon-button" aria-label="Close" onClick={() => ref.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {/* Focusable, so a keyboard can scroll it when it is longer than the screen. */}
      <div class="dialog__body" tabIndex={0}>
        {open && children}
      </div>
    </dialog>
  );
}
