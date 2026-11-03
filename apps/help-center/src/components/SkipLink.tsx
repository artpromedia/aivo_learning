/** First focusable element on every help-center page: jumps keyboard users past the
 *  chrome to `<main id="main">` (same behaviour as web's shell SkipLink). */
export function SkipLink({ label }: { label: string }) {
  return (
    <a
      href="#main"
      data-testid="skip-link"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-pill focus:bg-action hover:bg-action-hover focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-action-fg"
    >
      {label}
    </a>
  );
}
