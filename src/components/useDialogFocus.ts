import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * What `aria-modal` promises: focus moves into the dialog as it opens, Tab
 * stays inside it, Escape closes it when it can be closed, and focus goes back
 * to where it was afterwards.
 *
 * The dialog element itself takes the focus (it needs `tabIndex={-1}`), so it
 * is announced by its title and a stray Space cannot press its first button.
 */
export function useDialogFocus(dialog: RefObject<HTMLElement | null>, onEscape?: () => void) {
  const escape = useRef(onEscape);
  escape.current = onEscape;

  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    const before = document.activeElement;
    // A field inside may have asked for the focus already.
    if (!box.contains(before)) box.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        escape.current?.();
        return;
      }
      if (event.key !== "Tab") return;
      const stops = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = stops[0];
      const last = stops.at(-1);
      if (!first || !last) return;
      const at = document.activeElement;
      if (event.shiftKey ? at === first || at === box : at === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    box.addEventListener("keydown", onKey);

    return () => {
      box.removeEventListener("keydown", onKey);
      const at = document.activeElement;
      const loose = !at || at === document.body || box.contains(at);
      if (loose && before instanceof HTMLElement && before.isConnected) {
        before.focus({ preventScroll: true });
      }
    };
  }, [dialog]);
}
