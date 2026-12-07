'use client';
import { StudioPracticeCoach } from "@aivo/studio-slices/core";
import { PracticeCoach } from "../PracticeCoach";
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { StudioAccessRegion, StudioCommunicationContext, type CommunicationBoardSymbol } from '@aivo/studio-slices/web/access';
import { apiUrl, authHeaders } from '@/lib/api/wire/base';
import { useLearnerAccessibilityProfile } from '@/hooks/useLearnerReadingPrefs';
import { readingPrefCssVars, readingSurfaceStyle, type LearnerPrefCssVars } from '@/lib/a11y/accessibility-profile';
import {
  deriveWebSensoryCssVars,
  useCalmDimEverything,
  useLearnerRenderSettings,
} from '@/lib/a11y/low-stimulation';

import { useLearnerAccessSwitchActive } from '@/components/learner/access/LearnerAccessInputProvider';

export function StudioLearnerAccess({ children, learnerId, scan, delay, aac = false, readingVars, externalScanner }: {
  children: React.ReactNode; learnerId?: string; scan?: 'switch_1' | 'switch_2'; delay?: number; aac?: boolean; readingVars?: LearnerPrefCssVars; externalScanner?: boolean;
}) {
  const outerSwitchActive = useLearnerAccessSwitchActive();
  const suppressStudioScanner = Boolean(externalScanner || outerSwitchActive);
  const locale = useLocale();
  const t = useTranslations("studioAccess");
  const profile = useLearnerAccessibilityProfile(readingVars ? undefined : learnerId);
  const { renderSettings, accessSupport } = useLearnerRenderSettings(learnerId);
  const { dimmed: calmDimmed } = useCalmDimEverything(learnerId);
  const effectiveReadingVars = React.useMemo(
    () => readingVars ?? (profile ? readingPrefCssVars(profile) : {}),
    [readingVars, profile],
  );
  const photosensitive = accessSupport.photosensitive;
  const lowStimulation = calmDimmed || renderSettings.lowStimulation || photosensitive;
  const reducedMotion = Boolean(profile?.reducedMotion || lowStimulation || photosensitive);
  const sensoryVars = React.useMemo(
    () =>
      deriveWebSensoryCssVars({
        lowStimulation,
        reducedMotion,
        photosensitive,
      }),
    [lowStimulation, reducedMotion, photosensitive],
  );
  const [board, setBoard] = React.useState<{ owner: string; locale: string; symbols: CommunicationBoardSymbol[] } | null>(null);
  React.useEffect(() => {
    if (!learnerId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const res = await fetch(apiUrl('/api/bff/assessment/api/assessments/accessibility-preferences/' + encodeURIComponent(learnerId) + '/aac-board'),
          { headers: { accept: 'application/json', ...authHeaders() }, signal: controller.signal, cache: 'no-store' });
        if (!res.ok) return;
        const doc = await res.json();
        if (!controller.signal.aborted && Array.isArray(doc.symbols) && typeof doc.locale === 'string')
          setBoard({ owner: learnerId, locale: doc.locale, symbols: doc.symbols.filter((item: CommunicationBoardSymbol) => item && typeof item.id === 'string' && typeof item.label === 'string') });
      } catch { /* The local core vocabulary remains operable if the saved board is offline. */ }
    })();
    return () => controller.abort();
  }, [learnerId]);
  const value = React.useMemo(() => ({
    saved: board && board.owner === learnerId ? board.symbols : [],
    locale: board && board.owner === learnerId ? board.locale : locale, aac,
  }), [board, learnerId, aac, locale]);
  const surfaceMode = effectiveReadingVars["--learner-font-family"] ? "dyslexia" : "default";
  return (
    <div
      data-learner-studio-surface=""
      data-learner-reading-surface={surfaceMode}
      data-low-stimulation={lowStimulation ? "true" : "false"}
      data-lowstim={lowStimulation ? "on" : "off"}
      data-photosensitive={photosensitive ? "true" : "false"}
      className={reducedMotion ? "shell-reduced-motion" : undefined}
      style={{
        ...sensoryVars,
        ...readingSurfaceStyle(effectiveReadingVars),
        ...(lowStimulation ? { background: "var(--lowstim-page, #F4F5F6)" } : {}),
      } as React.CSSProperties}
    >
      <StudioPracticeCoach.Provider value={PracticeCoach}>
        <StudioCommunicationContext.Provider value={value}>
          <StudioAccessRegion
            scan={suppressStudioScanner ? undefined : scan}
            delay={delay}
            externalScanner={suppressStudioScanner}
            scanInstructions={{ switch_1: t("switch1"), switch_2: t("switch2") }}
          >
            {children}
          </StudioAccessRegion>
        </StudioCommunicationContext.Provider>
      </StudioPracticeCoach.Provider>
    </div>
  );
}

/** Independent Studio route; the stage supplies its already-resolved profile. */
export function ProfiledStudioAccess({ learnerId, children, switchRequired, aacRequired }: {
  learnerId?: string; children: React.ReactNode; switchRequired?: boolean; aacRequired?: boolean;
}) {
  const profile = useLearnerAccessibilityProfile(learnerId);
  const method = profile?.aacEnabled ? profile.aacInputMethod : undefined;
  const scan = method === 'switch_2' ? method : method === 'switch_1' || switchRequired ? 'switch_1' : undefined;
  const readingVars = React.useMemo(() => (profile ? readingPrefCssVars(profile) : {}), [profile]);
  return (
    <StudioLearnerAccess
      learnerId={learnerId}
      scan={scan}
      delay={profile?.aacScanDelayMs}
      aac={aacRequired || profile?.aacEnabled}
      readingVars={readingVars}
    >
      {children}
    </StudioLearnerAccess>
  );
}
