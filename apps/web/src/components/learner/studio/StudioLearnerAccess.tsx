'use client';
import { StudioPracticeCoach } from "@aivo/studio-slices/core";
import { PracticeCoach } from "../PracticeCoach";
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { StudioAccessRegion, StudioCommunicationContext } from '@aivo/studio-slices/web/access';
import type { StudioCommunicationSymbol } from '@aivo/aac-bridge/studio-symbols';
import { apiUrl, authHeaders } from '@/lib/api/wire/base';
import { useLearnerAccessibilityProfile } from '@/hooks/useLearnerReadingPrefs';

export function StudioLearnerAccess({ children, learnerId, scan, delay, aac = false }: {
  children: React.ReactNode; learnerId?: string; scan?: 'switch_1' | 'switch_2'; delay?: number; aac?: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations("studioAccess");
  const [board, setBoard] = React.useState<{ owner: string; locale: string; symbols: StudioCommunicationSymbol[] } | null>(null);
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
          setBoard({ owner: learnerId, locale: doc.locale, symbols: doc.symbols.filter((item: StudioCommunicationSymbol) => item && typeof item.id === 'string' && typeof item.label === 'string') });
      } catch { /* The local core vocabulary remains operable if the saved board is offline. */ }
    })();
    return () => controller.abort();
  }, [learnerId]);
  const value = React.useMemo(() => ({
    saved: board && board.owner === learnerId ? board.symbols : [],
    locale: board && board.owner === learnerId ? board.locale : locale, aac,
  }), [board, learnerId, aac, locale]);
  return <StudioPracticeCoach.Provider value={PracticeCoach}><StudioCommunicationContext.Provider value={value}><StudioAccessRegion scan={scan} delay={delay} scanInstructions={{ switch_1: t("switch1"), switch_2: t("switch2") }}>{children}</StudioAccessRegion></StudioCommunicationContext.Provider></StudioPracticeCoach.Provider>;
}

/** Independent Studio route; the stage supplies its already-resolved profile. */
export function ProfiledStudioAccess({ learnerId, children, switchRequired, aacRequired }: {
  learnerId?: string; children: React.ReactNode; switchRequired?: boolean; aacRequired?: boolean;
}) {
  const profile = useLearnerAccessibilityProfile(learnerId);
  const method = profile?.aacEnabled ? profile.aacInputMethod : undefined;
  const scan = method === 'switch_2' ? method : method === 'switch_1' || switchRequired ? 'switch_1' : undefined;
  return <StudioLearnerAccess learnerId={learnerId} scan={scan} delay={profile?.aacScanDelayMs} aac={aacRequired || profile?.aacEnabled}>{children}</StudioLearnerAccess>;
}
