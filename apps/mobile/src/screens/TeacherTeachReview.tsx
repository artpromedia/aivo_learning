import * as React from "react";
import { Text, View } from "react-native";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { approveClassroomNextTeaching, getClassroomReview } from "@mobile/lib/learning-experience/api";
import { Button, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** After-class review and next-teaching approvals (web /teacher/teach/[sessionId]/review). */
export function TeacherTeachReview() {
  const t = useTranslations("learningExperience");
  const tRecommendation = useTranslations("learningExperience.recommendationKinds");
  const { intent } = useApp();
  type ClassroomReview = Extract<Awaited<ReturnType<typeof getClassroomReview>>, { ok: true }>["data"];
  const [review, setReview] = React.useState<ClassroomReview | null>(null);
  const [approvingIndex, setApprovingIndex] = React.useState<number | null>(null);
  const [approvalMessage, setApprovalMessage] = React.useState("");
  React.useEffect(() => { const id = intent?.params.sessionId; if (id) void getClassroomReview(id).then((r) => r.ok && setReview(r.data)); }, [intent?.params.sessionId]);
  const approve = async (approveVia: NonNullable<ClassroomReview["nextTeaching"][number]["approveVia"]>, index: number) => {
    const sessionId = intent?.params.sessionId;
    setApprovingIndex(index);
    setApprovalMessage("");
    try {
      const result = await approveClassroomNextTeaching(approveVia);
      if (result.ok) {
        setApprovalMessage(t("classroom.approved"));
        if (sessionId) {
          const refreshed = await getClassroomReview(sessionId);
          if (refreshed.ok) setReview(refreshed.data);
        }
      } else setApprovalMessage(t("classroom.commandFailed"));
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
  return <Page title={t("classroom.reviewTitle")}>{review ? <><Heading>{t("classroom.nextTeaching")}</Heading>{review.nextTeaching.map((item, index) => <View key={`${item.kind}-${index}`}><Heading>{localizedRecommendationKinds.has(item.kind) ? tRecommendation(item.kind) : item.title}</Heading><Text style={styles.body}>{item.reason}</Text>{item.approveVia ? <Button label={t("classroom.approveAssignment", { title: typeof item.approveVia.body.title === "string" ? item.approveVia.body.title : item.kind })} onPress={() => void approve(item.approveVia!, index)} disabled={approvingIndex !== null} /> : null}</View>)}{approvalMessage ? <Notice>{approvalMessage}</Notice> : null}<Heading>{t("classroom.misconceptions")}</Heading>{review.misconceptions.map((item, index) => <Text key={index} style={styles.body}>{item.label}</Text>)}<Heading>{t("classroom.checkIns")}</Heading>{review.needsCheckIn.map((item) => <Text key={item.learnerId} style={styles.body}>{item.displayName}</Text>)}<Heading>{t("classroom.workToReview")}</Heading>{review.workToReview.map((item) => <Text key={item.helpRequestId} style={styles.body}>{t("classroom.workItem")}</Text>)}</> : <Notice>{t("classroom.unavailable")}</Notice>}</Page>;
}
