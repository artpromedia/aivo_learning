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
  type AccessibilityProfile,
  type LearnerPrefCssVars,
} from "@/lib/a11y/accessibility-profile";

/** BFF path to the assessment-svc accessibility-preferences read endpoint. */
function prefsPath(learnerId: string): string {
  return `/api/bff/assessment/api/assessments/accessibility-preferences/${encodeURIComponent(learnerId)}`;
}

/**
 * Fetches + resolves the learner's FULL canonical accessibility profile
 * (`@aivo/accessibility-contract`), or `null` while loading / when nothing is
 * stored / on any failure. The lesson shell reads the AAC input fields
 * (`aacEnabled`, `aacInputMethod`, `aacScanDelayMs`) from this to mount the
 * aac-bridge target provider; `useLearnerReadingPrefs` derives its CSS vars
 * from the same read so the two can never disagree about the stored profile.
 */
export function useLearnerAccessibilityProfile(
  learnerId: string | undefined,
): AccessibilityProfile | null {
  const [profile, setProfile] = React.useState<{ learnerId: string; value: AccessibilityProfile } | null>(null);

  React.useEffect(() => {
    if (!learnerId) {
      setProfile(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(apiUrl(prefsPath(learnerId)), {
          headers: { accept: "application/json", ...authHeaders() },
        });
        if (!res.ok) return; // fall back to defaults (null profile)
        const body = (await res.json()) as { prefs?: unknown } | null;
        // `prefs: null` means nothing stored → defaults (no profile emitted).
        if (!body || body.prefs == null) {
          if (!cancelled) setProfile(null);
          return;
        }
        if (!cancelled) setProfile({ learnerId, value: resolveAccessibilityProfile(body.prefs) });
      } catch {
        // network / service unreachable → keep defaults.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [learnerId]);

  return profile?.learnerId === learnerId ? profile?.value ?? null : null;
}

export function useLearnerReadingPrefs(learnerId: string | undefined): LearnerPrefCssVars {
  const profile = useLearnerAccessibilityProfile(learnerId);
  return React.useMemo(() => (profile ? readingPrefCssVars(profile) : {}), [profile]);
}
