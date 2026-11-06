import * as React from "react";
import { ScrollView } from "react-native";
import { SPACE } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { approveClassroomNextTeaching, getClassroomReview } from "@mobile/lib/learning-experience/api";
import { MobileButton, MobileCard } from "@mobile/components/mobile-foundation";
import { BodyText, ResultState, ScreenTitle, SectionTitle } from "@mobile/components/mobile-staff-caregiver";

type ClassroomReview = Extract<Awaited<ReturnType<typeof getClassroomReview>>, { ok: true }>["data"];
type ReviewRead =
  | { status: "loading"; reload: () => void }
  | { status: "error"; error?: { code?: string }; reload: () => void }
  | { status: "success"; data: ClassroomReview; reload: () => void };

/** After-class review and next-teaching approvals (web /teacher/teach/[sessionId]/review). */
export function TeacherTeachReview() {
  const t = useTranslations("learningExperience");
  const kit = useTranslations("mobileStaffCaregiver.kit");
  const tRecommendation = useTranslations("learningExperience.recommendationKinds");
  const { intent } = useApp();
  const sessionId = intent?.params.sessionId ?? "";
  const [retryVersion, setRetryVersion] = React.useState(0);
  const reload = React.useCallback(() => setRetryVersion((current) => current + 1), []);
  const [reviewRead, setReviewRead] = React.useState<ReviewRead>({ status: "loading", reload });
  const [approvingIndex, setApprovingIndex] = React.useState<number | null>(null);
  const [approvalMessage, setApprovalMessage] = React.useState("");
  React.useEffect(() => {
    if (!sessionId) {
      setReviewRead({ status: "error", error: { code: "MISSING_SESSION" }, reload });
      return;
    }
    let active = true;
    setReviewRead({ status: "loading", reload });
    void getClassroomReview(sessionId).then((r) => {
      if (!active) return;
      if (r.ok) setReviewRead({ status: "success", data: r.data, reload });
      else setReviewRead({
        status: "error",
        error: { code: r.kind === "forbidden" ? "FORBIDDEN" : r.error ?? undefined },
        reload,
      });
    }).catch(() => {
      if (active) setReviewRead({ status: "error", reload });
    });
    return () => { active = false; };
  }, [sessionId, retryVersion, reload]);
  const approve = async (approveVia: NonNullable<ClassroomReview["nextTeaching"][number]["approveVia"]>, index: number) => {
    if (approvingIndex !== null) return;
    setApprovingIndex(index);
    setApprovalMessage("");
    try {
      const result = await approveClassroomNextTeaching(approveVia);
      if (result.ok) {
        setApprovalMessage(t("classroom.approved"));
        if (sessionId) {
          const refreshed = await getClassroomReview(sessionId).catch(() => null);
          if (refreshed?.ok) setReviewRead({ status: "success", data: refreshed.data, reload });
        }
      } else setApprovalMessage(t("classroom.commandFailed"));
    } catch {
      setApprovalMessage(t("classroom.commandFailed"));
    } finally {
      setApprovingIndex(null);
    }
  };
  const localizedRecommendationKinds = new Set([
    "small_group_reteach",
    "catch_up_for_missed_session",
    "address_misconception",
    "continue_to_next_objective",
  ]);
  // Wire `reason` codes (services/learning-svc classroom live-state) → reviewed
  // copy; an unrecognised code renders the unknown label, never the code itself.
  const recommendationReasonKeys: Record<string, string> = {
    consecutive_incorrect_checks: "recommendationReasons.consecutive_incorrect_checks",
    did_not_join: "recommendationReasons.did_not_join",
    evidence_backed_misconception: "recommendationReasons.evidence_backed_misconception",
    no_check_in_evidence: "recommendationReasons.no_check_in_evidence",
  };
  return (
    <ScrollView contentContainerStyle={{ gap: SPACE.md, padding: SPACE.md }}>
      <ScreenTitle title={t("classroom.reviewTitle")} />
      <ResultState r={reviewRead} testID="teacher-teach-review-state">
        {(review) => (
          <>
            <MobileCard>
              <SectionTitle>{t("classroom.nextTeaching")}</SectionTitle>
              {review.nextTeaching.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
              {review.nextTeaching.map((item, index) => (
                <MobileCard key={`${item.kind}-${index}`}>
                  <SectionTitle>
                    {localizedRecommendationKinds.has(item.kind) ? tRecommendation(item.kind) : item.title}
                  </SectionTitle>
                  <BodyText>{t(recommendationReasonKeys[item.reason] ?? "recommendationReasons.unknown")}</BodyText>
                  {item.approveVia ? (
                    <MobileButton
                      label={t("classroom.approveAssignment", {
                        title: typeof item.approveVia.body.title === "string" ? item.approveVia.body.title
                          : localizedRecommendationKinds.has(item.kind) ? tRecommendation(item.kind) : item.title,
                      })}
                      onPress={() => void approve(item.approveVia!, index)}
                      disabled={approvingIndex !== null}
                      loading={approvingIndex === index}
                    />
                  ) : null}
                </MobileCard>
              ))}
              {approvalMessage ? <BodyText accessibilityLiveRegion="polite">{approvalMessage}</BodyText> : null}
            </MobileCard>
            <MobileCard>
              <SectionTitle>{t("classroom.misconceptions")}</SectionTitle>
              {review.misconceptions.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
              {review.misconceptions.map((item, index) => <BodyText key={index}>{item.label}</BodyText>)}
            </MobileCard>
            <MobileCard>
              <SectionTitle>{t("classroom.checkIns")}</SectionTitle>
              {review.needsCheckIn.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
              {review.needsCheckIn.map((item) => <BodyText key={item.learnerId}>{item.displayName}</BodyText>)}
            </MobileCard>
            <MobileCard>
              <SectionTitle>{t("classroom.workToReview")}</SectionTitle>
              {review.workToReview.length === 0 ? <BodyText>{kit("none")}</BodyText> : null}
              {review.workToReview.map((item) => <BodyText key={item.helpRequestId}>{t("classroom.workItem")}</BodyText>)}
            </MobileCard>
          </>
        )}
      </ResultState>
    </ScrollView>
  );
}
