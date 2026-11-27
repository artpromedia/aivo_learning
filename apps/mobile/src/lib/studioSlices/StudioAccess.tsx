import { StudioPracticeCoach } from "@aivo/studio-slices/core";
import { PracticeCoach } from "@mobile/components/PracticeCoach";
import React from "react";
import { StudioActionScanContext, StudioPresentationObserver, StudioVocabularyContext } from "@aivo/studio-slices/native";
import type { StudioCommunicationSymbol } from "@aivo/aac-bridge/studio-symbols";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { View } from "react-native";
import { useUntimedLesson } from "./lessonTiming";
import type { LessonPresentation } from "@aivo/studio-slices/core";
import { ScanTarget, useRenderProfileSwitchScan } from "@mobile/components/SwitchScan";
import { useLocale } from "@mobile/i18n";

const scanControl: NonNullable<React.ContextType<typeof StudioActionScanContext>> = (control, label, enabled) => (
  <ScanTarget asChild key={control.key ?? label} label={label} enabled={enabled}
    onActivate={() => control.props.onPress?.(undefined as never)}>{control}</ScanTarget>
);

function AppliedStudioProfile({ presentation, children }: React.PropsWithChildren<{ presentation?: LessonPresentation }>) {
  useRenderProfileSwitchScan(presentation?.switchScan === true);
  useUntimedLesson(presentation?.extraWaitTime === true);
  return <View collapsable={false} style={{ flex: 1 }} testID={presentation?.functioningLevel ? "studio-functioning-level-" + presentation.functioningLevel : undefined}>
    {children}
  </View>;
}

export function StudioAccess({ learnerId, children }: { learnerId?: string | null; children: React.ReactNode }) {
  const { locale } = useLocale();
  const [board, setBoard] = React.useState<{ learnerId: string; symbols: StudioCommunicationSymbol[]; locale: string } | null>(null);
  React.useEffect(() => {
    if (!learnerId) return;
    const controller = new AbortController();
    const path = "/api/bff/assessment/api/assessments/accessibility-preferences/" + encodeURIComponent(learnerId) + "/aac-board";
    void fetch(apiUrl(path), { credentials: "include", headers: authHeaders(), signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && Array.isArray(data.symbols)) {
          setBoard({ learnerId, symbols: data.symbols, locale: typeof data.locale === "string" ? data.locale : locale });
        }
      }).catch(() => { /* The built-in board remains available offline. */ });
    return () => controller.abort();
  }, [learnerId, locale]);
  const vocabulary = React.useMemo(() => board && board.learnerId === learnerId ? board : { symbols: [], locale }, [board, learnerId, locale]);
  return <StudioPracticeCoach.Provider value={PracticeCoach}><StudioVocabularyContext.Provider value={vocabulary}><StudioActionScanContext.Provider value={scanControl}>
    <StudioPresentationObserver.Provider value={AppliedStudioProfile}>{children}</StudioPresentationObserver.Provider>
  </StudioActionScanContext.Provider></StudioVocabularyContext.Provider></StudioPracticeCoach.Provider>;
}
