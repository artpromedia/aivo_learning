"use client";

/**
 * Fetches a learner's persisted accessibility profile (from assessment-svc, via
 * the BFF) and returns the reading-preference CSS custom properties to stamp on
 * a surface so the learner's dyslexia-friendly font / larger text / looser
 * spacing take visible effect INSIDE the content — not just on the app chrome.
 *
 * The profile shape is the shared `@aivo/accessibility-contract`, so the web
 * surface and the mobile learner UI render from the exact same preferences.
 * The read is awaited; on any failure (service unconfigured, 4xx, network) the
 * hook returns empty vars and the surface simply falls back to its defaults —
 * a missing preference must never break the page.
 */
import * as React from "react";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import {
  readingPrefCssVars,
  resolveAccessibilityProfile,
  type LearnerPrefCssVars,
} from "@/lib/a11y/accessibility-profile";

/** BFF path to the assessment-svc accessibility-preferences read endpoint. */
function prefsPath(learnerId: string): string {
  return `/api/bff/assessment/api/assessments/accessibility-preferences/${encodeURIComponent(learnerId)}`;
}

export function useLearnerReadingPrefs(learnerId: string | undefined): LearnerPrefCssVars {
  const [vars, setVars] = React.useState<LearnerPrefCssVars>({});

  React.useEffect(() => {
    if (!learnerId) {
      setVars({});
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(apiUrl(prefsPath(learnerId)), {
          headers: { accept: "application/json", ...authHeaders() },
        });
        if (!res.ok) return; // fall back to defaults (empty vars)
        const body = (await res.json()) as { prefs?: unknown } | null;
        // `prefs: null` means nothing stored → defaults (no vars emitted).
        if (!body || body.prefs == null) {
          if (!cancelled) setVars({});
          return;
        }
        const profile = resolveAccessibilityProfile(body.prefs);
        if (!cancelled) setVars(readingPrefCssVars(profile));
      } catch {
        // network / service unreachable → keep defaults.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [learnerId]);

  return vars;
}
