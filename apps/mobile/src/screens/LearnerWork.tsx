import { View } from "react-native";
import type { ScratchPadHistory } from "@mobile/shared";
import { api } from "@mobile/shared";
import { useData, present } from "@mobile/useData";
import { LearnerSwitcher, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import {
  ListGroup,
  ListGroupRow,
  ParentPage,
  ParentResultPanel,
  StatusPill,
  resultState,
} from "@mobile/components/mobile-parent";

function statusTone(status: string): "ok" | "warn" | "info" | "neutral" | "danger" {
  if (/complete|closed|done/i.test(status)) return "ok";
  if (/progress|pending|review/i.test(status)) return "warn";
  if (/fail|error/i.test(status)) return "danger";
  return "info";
}

export function LearnerWork() {
  const t = useTranslations("scratchPadReview");
  const { role, detail, intent } = useApp();
  const isStaff = role === "teacher" || role === "therapist";
  const { list: learnerList, active: guardianLearner, setActiveLearnerId } = useGuardianLearners();
  const intentLearnerId = intent?.screen === "learner-work" ? intent.params?.learnerId : undefined;
  const detailLearnerId = typeof detail === "string" ? detail : detail?.kind === "learner" ? detail.id : undefined;
  const targetLearnerId = isStaff
    ? (intentLearnerId ?? detailLearnerId)
    : guardianLearner?.id;
  const result = useData<ScratchPadHistory | undefined>(
    () => (targetLearnerId ? api.getScratchPadHistory(targetLearnerId) : present<ScratchPadHistory | undefined>(undefined)),
    [targetLearnerId],
    undefined as never,
  );
  const state = resultState(result, { isEmpty: (data) => !data || data.history.length === 0 });
  const resultPanelKind = state.kind;

  return (
    <ParentPage
      title={t("title")}
      subtitle={t("parentIntro")}
      trailing={isStaff ? undefined : <LearnerSwitcher list={learnerList} activeId={guardianLearner?.id} onPick={setActiveLearnerId} />}
    >
      {resultPanelKind ? (
        <ParentResultPanel kind={resultPanelKind} onRetry={state.onRetry} />
      ) : result.status === "success" && result.data ? (
        <View accessibilityRole="list">
          <ListGroup testID="learner-work-list">
            {result.data.history.map((entry) => {
              const mode = t(`modes.${entry.session.mode}`);
              const status = t(`status.${entry.session.status}`);
              const details = [
                status,
                entry.session.prompt,
                entry.session.tutorKey ? `${entry.session.tutorKey} · ${entry.session.subjectId}` : null,
                entry.recognitionSummary
                  ? `${t("recognition")}: ${t(`confidence.${entry.recognitionSummary.confidenceBand}`)}`
                  : null,
                entry.latestFeedback
                  ? `${t(`actors.${entry.latestFeedback.actorType}`)}: ${entry.latestFeedback.feedbackText}`
                  : null,
              ].filter(Boolean).join("\n");
              return (
                <ListGroupRow
                  key={entry.session.id}
                  title={mode}
                  meta={details}
                  trailing={<StatusPill label={status} tone={statusTone(entry.session.status)} />}
                  accessibilityLabel={`${t(`modes.${entry.session.mode}`)} — ${t(`status.${entry.session.status}`)}`}
                />
              );
            })}
          </ListGroup>
        </View>
      ) : null}
    </ParentPage>
  );
}
