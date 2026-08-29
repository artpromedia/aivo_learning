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
  const [polite, setPolite] = React.useState<LanguageAnnouncement | null>(null);
  const [assertive, setAssertive] = React.useState<LanguageAnnouncement | null>(null);

  const announce = React.useCallback((a: LanguageAnnouncement) => {
    if (a.assertive) setAssertive(a);
    else setPolite(a);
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
        {polite?.text}
      </div>
      <div
        role="alert"
        aria-live="assertive"
        data-testid={`${testIdPrefix}-live-assertive`}
        className="sr-only"
        lang={assertive?.lang}
      >
        {assertive?.text}
      </div>
    </AnnouncerContext.Provider>
  );
}

/** The announce function for the nearest mounted {@link LanguageLiveRegion}. */
export function useLanguageAnnouncer() {
  return React.useContext(AnnouncerContext);
}
