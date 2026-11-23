import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import type { KPrekStatus, KResult, KSubjectProgress, KTryAtHomeTask } from "./kModel";
import { C } from "@mobile/theme";
import { TIERS } from "@mobile/tierTheme";
import { kStyles as s } from "./kStyles";

/**
 * K-A1 — parent K progress (K4), PreK observations kept separate and labelled
 * adult-reported, try-at-home tasks (K5). Each section fails on its own.
 */
export type KProgressSection = "subjects" | "prek" | "tryAtHome";

export interface KParentProgressNativeProps {
  learnerName: string;
  subjects: KResult<KSubjectProgress[]>;
  prek?: KResult<{ subject: string; title: string; status: KPrekStatus }[]> | null;
  tryAtHome?: KResult<KTryAtHomeTask[]> | null;
  onTryAtHome?: (taskId: string, outcome: "tried" | "not_yet") => Promise<KResult<unknown>>;
  onRetry?: (section: KProgressSection) => void;
}

const STATUS_KEY = {
  not_started: "status.not_started",
  emerging: "status.emerging",
  developing: "status.developing",
  secure: "status.secure",
} as const;
const PREK_STATUS_KEY = {
  not_measured: "prekStatus.not_measured",
  emerging: "prekStatus.emerging",
  observed_independent: "prekStatus.observed_independent",
} as const;

const STATUS_BG = { not_started: C.slateSurface, emerging: TIERS.early.surface, developing: C.primaryWash, secure: C.successWashStrong } as const;

export function KParentProgressNative({ learnerName, subjects, prek, tryAtHome, onTryAtHome, onRetry }: KParentProgressNativeProps) {
  const t = useTranslations("learner.kindergarten");
  const [answered, setAnswered] = React.useState<Record<string, "tried" | "not_yet" | "failed">>({});

  const failed = (section: KProgressSection) => (
    <View style={s.warn} accessibilityRole="alert" testID={`k-progress-failed-${section}`}>
      <Text style={s.noteText}>{t("progress.loadFailed")}</Text>
      {onRetry ? (
        <Pressable accessibilityRole="button" style={[s.pill, { alignSelf: "flex-start", marginTop: 6 }]} onPress={() => onRetry(section)}>
          <Text style={s.pillText}>{t("retry")}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={s.page} testID="k-parent-progress" accessibilityLabel={`${learnerName} · ${t("progress.title")}`}>
      <Text style={s.h} accessibilityRole="header">{t("progress.title")}</Text>
      {!subjects.ok ? failed("subjects") : subjects.data.length === 0 ? (
        <Text style={s.small}>{t("progress.empty")}</Text>
      ) : (
        subjects.data.map((subj) => (
          <View key={subj.subject} style={s.card}>
            <Text style={s.h}>{subj.title}</Text>
            {subj.skills.map((k) => (
              <View key={k.skillId} style={{ gap: 2, borderTopWidth: 1, borderTopColor: C.divider, paddingTop: 6 }}>
                <Text style={s.noteText}>{k.title}</Text>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <Text style={[s.pillText, { backgroundColor: STATUS_BG[k.status], borderRadius: 99, paddingHorizontal: 8, fontSize: 12 }]}>{t(STATUS_KEY[k.status])}</Text>
                  {k.status !== "not_started" ? (
                    <Text style={s.small}>
                      {t("progress.basisCounts", { independent: String(k.independentCount), supported: String(k.supportedCount) })}
                      {k.teacherChecked ? ` · ${t("progress.teacherChecked")}` : ""}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
            <Text style={s.small}>{t("progress.withHelpNote")}</Text>
          </View>
        ))
      )}
      {tryAtHome ? (
        <View style={s.card}>
          <Text style={s.h}>{t("tryAtHome.title")}</Text>
          {!tryAtHome.ok ? failed("tryAtHome") : tryAtHome.data.map((task) => (
            <View key={task.taskId} testID={`k-try-${task.taskId}`} style={{ gap: 4 }}>
              <Text style={s.pillText}>{task.title}</Text>
              <Text style={s.small}>{task.body}</Text>
              {onTryAtHome ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {(["tried", "not_yet"] as const).map((o) => (
                    <Pressable
                      key={o}
                      accessibilityRole="button"
                      accessibilityState={{ selected: answered[task.taskId] === o }}
                      style={[s.option, { flex: 1 }, answered[task.taskId] === o && s.optionOn]}
                      onPress={async () => {
                        const r = await onTryAtHome(task.taskId, o);
                        setAnswered((a) => ({ ...a, [task.taskId]: r.ok ? o : "failed" }));
                      }}
                    >
                      <Text style={s.pillText}>{o === "tried" ? t("tryAtHome.tried") : t("tryAtHome.notYet")}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {answered[task.taskId] === "failed" ? <Text style={s.small} accessibilityRole="alert">{t("submitFailed")}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      {prek ? (
        <View style={s.card} testID="k-prek-panel">
          <Text style={s.h}>{t("progress.prekTitle")}</Text>
          {!prek.ok ? failed("prek") : prek.data.map((p) => (
            <Text key={p.subject} style={s.noteText}>{p.title}: {t(PREK_STATUS_KEY[p.status])}</Text>
          ))}
          <Text style={s.small}>{t("progress.prekNote")}</Text>
        </View>
      ) : null}
    </View>
  );
}
