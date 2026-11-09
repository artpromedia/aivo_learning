"use client";

import * as React from "react";

export interface LanguageAnnouncement {
  text: string;
  /** The language the message is IN — set on the region so the voice switches with it. */
  lang: string;
  assertive: boolean;
}

const AnnouncerContext = React.createContext<(a: LanguageAnnouncement) => void>(() => {});

/**
 * Mount ONCE near the host app's root, inside its locale provider.
 *
 * Two regions, not one: a success is `polite` (waits for the user to finish), a failure is
 * `assertive` (the user is about to act on a screen that did not change). Every language
 * change funnels through this pair, so it is announced exactly once — never once per
 * switcher instance, and never a toast plus a region for the same event.
 */
export function LanguageLiveRegion({
  children,
  testIdPrefix = "lp",
}: {
  children?: React.ReactNode;
  testIdPrefix?: string;
}) {
  // Announcements carry a monotonically increasing id: rendering the text under key={id}
  // forces a DOM mutation even when the SAME sentence is announced twice in a row —
  // otherwise React skips the identical text node and screen readers stay silent.
  const seq = React.useRef(0);
  const [polite, setPolite] = React.useState<(LanguageAnnouncement & { id: number }) | null>(
    null,
  );
  const [assertive, setAssertive] = React.useState<
    (LanguageAnnouncement & { id: number }) | null
  >(null);

  const announce = React.useCallback((a: LanguageAnnouncement) => {
    const stamped = { ...a, id: ++seq.current };
    if (a.assertive) setAssertive(stamped);
    else setPolite(stamped);
  }, []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div
        role="status"
        aria-live="polite"
        data-testid={`${testIdPrefix}-live-polite`}
        className="sr-only"
        lang={polite?.lang}
      >
        {polite ? <span key={polite.id}>{polite.text}</span> : null}
      </div>
      <div
        role="alert"
        aria-live="assertive"
        data-testid={`${testIdPrefix}-live-assertive`}
        className="sr-only"
        lang={assertive?.lang}
      >
        {assertive ? <span key={assertive.id}>{assertive.text}</span> : null}
      </div>
    </AnnouncerContext.Provider>
  );
}

/** The announce function for the nearest mounted {@link LanguageLiveRegion}. */
export function useLanguageAnnouncer() {
  return React.useContext(AnnouncerContext);
}
