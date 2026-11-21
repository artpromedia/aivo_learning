import * as React from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import { ParentPressable as Pressable } from "@mobile/components/mobile-parent";
import { useRouteIntent } from "@mobile/AppContext";
import { useTranslations, useLocale } from "@mobile/i18n";
import { C, FONT, TARGET } from "@mobile/theme";
import {
  deleteNativeTutorMemory,
  fetchNativeFamilyOverview,
  fetchNativePlanChanges,
  fetchNativeWeeklyDigest,
  listNativeTutorMemories,
  type NativeEnvelope,
  type NativeTutorMemory,
  type NativeFamilyData,
} from "@mobile/lib/api/nativeParity";

type Section = NonNullable<NativeFamilyData["completed"]>;

export function ParentAdaptiveDetail() {
  const intent = useRouteIntent("parent-adaptive");
  const subview = intent?.subview;
  const learnerId = intent?.params.learnerId ?? "";
  const t = useTranslations("parentAdaptive");
  const memoryT = useTranslations("parent.tutorMemories");
  const stateT = useTranslations("mobile.states");
  const { locale } = useLocale();
  const [revision, setRevision] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [denied, setDenied] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [envelope, setEnvelope] = React.useState<NativeEnvelope<NativeFamilyData> | null>(null);
  const [memories, setMemories] = React.useState<NativeTutorMemory[]>([]);
  const [memoryUnavailable, setMemoryUnavailable] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setDenied(false);
    setFailed(false);
    setEnvelope(null);
    setMemories([]);
    setMemoryUnavailable(false);
    setNotice(null);
    if (!learnerId || !["memories", "this-week", "plan-changes", "digest"].includes(subview ?? "")) {
      setLoading(false);
      setFailed(true);
      return () => { cancelled = true; };
    }
    if (subview === "memories") {
      void listNativeTutorMemories(learnerId).then((result) => {
        if (cancelled) return;
        setLoading(false);
        if (result.state === "denied") setDenied(true);
        else if (result.state === "unavailable") setMemoryUnavailable(true);
        else if (result.state === "error") setFailed(true);
        else setMemories(result.memories);
      });
    } else {
      const request =
        subview === "this-week" ? fetchNativeFamilyOverview(learnerId)
          : subview === "plan-changes" ? fetchNativePlanChanges(learnerId)
            : fetchNativeWeeklyDigest(learnerId);
      void request.then((result) => {
        if (cancelled) return;
        setLoading(false);
        if (result.state === "denied") setDenied(true);
        else if (result.state === "error") setFailed(true);
        else setEnvelope(result);
      });
    }
    return () => { cancelled = true; };
  }, [learnerId, subview, revision]);

  const retry = () => setRevision((value) => value + 1);
  const deleteMemory = (memory: NativeTutorMemory) => {
    Alert.alert(memoryT("deleteTitle"), memoryT("deleteBody"), [
      { text: memoryT("deleteKeep"), style: "cancel" },
      {
        text: memoryT("deleteConfirm"),
        style: "destructive",
        onPress: () => {
          void deleteNativeTutorMemory(learnerId, memory.id).then((result) => {
            if (result.state === "success") {
              setMemories((rows) => rows.filter((row) => row.id !== memory.id));
              setNotice(memoryT("announceDeleted"));
            } else if (result.state === "denied") {
              setDenied(true);
              setMemories([]);
            } else {
              setNotice(stateT("errorBody"));
            }
          });
        },
      },
    ]);
  };
  const date = (iso: unknown) =>
    typeof iso === "string"
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(iso))
      : "";
  const name = typeof envelope?.data?.learnerFirstName === "string" ? envelope.data.learnerFirstName : "";

  if (!learnerId) return <Recovery title={stateT("errorTitle")} body={stateT("errorBody")} />;
  if (denied) return <Recovery title={t("common.unavailableTitle")} body={stateT("accessRevoked.body")} />;
  if (loading) return <Recovery title={stateT("loading")} body={stateT("loading")} />;
  if (failed) return <Recovery title={stateT("errorTitle")} body={stateT("errorBody")} onRetry={retry} retry={stateT("retry")} />;

  if (subview === "memories") {
    return (
      <ScrollView contentContainerStyle={styles.root} testID="parent-memories">
        <Text style={styles.title}>{memoryT("title")}</Text>
        <Text style={styles.body}>{memoryT("note")}</Text>
        {notice ? <Text accessibilityRole="alert" style={styles.body}>{notice}</Text> : null}
        {memoryUnavailable ? (
          <Recovery title={memoryT("unavailableTitle")} body={memoryT("unavailableBody")} onRetry={retry} retry={stateT("retry")} />
        ) : memories.length === 0 ? (
          <Recovery title={memoryT("emptyTitle")} body={memoryT("emptyBody")} />
        ) : memories.map((memory) => (
          <View key={memory.id} style={styles.card}>
            <Text style={styles.cardTitle}>{memoryT(({
              strategy_preference: "kindStrategyPreference",
              interest: "kindInterest",
              trigger: "kindTrigger",
              win: "kindWin",
            } as Record<string, string>)[memory.kind] ?? "title")}</Text>
            <Text style={styles.body}>{memory.content}</Text>
            <Text style={styles.meta}>{memoryT("fieldSaved")}: {date(memory.createdAt)}</Text>
            <Pressable accessibilityRole="button" onPress={() => deleteMemory(memory)} style={styles.button}>
              <Text style={styles.buttonText}>{memoryT("delete")}</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    );
  }

  if (!envelope || envelope.data === null) {
    return <Recovery title={t("common.unavailableTitle")} body={t("common.unavailableBody")} onRetry={retry} retry={stateT("retry")} />;
  }

  const data = envelope.data;
  if (subview === "this-week") {
    const sections: Array<[string, Section | undefined]> = [
      ["activity", data.completed],
      ["skills", data.skillsTouched],
      ["remembered", data.remembered],
      ["broughtBack", data.broughtBack],
      ["upcoming", data.upcomingReviews],
      ["choices", data.choices],
    ];
    return (
      <ScrollView contentContainerStyle={styles.root} testID="parent-this-week">
        <Text style={styles.title}>{t("overview.title", { name: name || data.learnerFirstName })}</Text>
        <Text style={styles.body}>{t("overview.subtitle")}</Text>
        {(() => {
          const activityDays = data.activeDays ?? data.activityDays;
          const activityState = typeof activityDays === "object" && activityDays !== null
            ? activityDays.state
            : typeof activityDays === "number" ? "live" : "unavailable";
          const count = typeof activityDays === "object" && activityDays !== null
            ? activityDays.count
            : activityDays;
          return (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t("overview.activity.eyebrow")}</Text>
              {activityState === "unavailable" ? (
                <Text style={styles.body}>{t("overview.activity.unavailable")}</Text>
              ) : activityState === "not-enough-evidence" ? (
                <Text style={styles.body}>{t("overview.activity.empty", { name: name || data.learnerFirstName })}</Text>
              ) : typeof count === "number" ? (
                <Text style={styles.body}>{t("overview.activity.daysLabel", { count })}</Text>
              ) : (
                <Text style={styles.body}>{t("overview.activity.unavailable")}</Text>
              )}
            </View>
          );
        })()}
        {sections.map(([key, section]) => {
          // Address the section's `eyebrow` leaf directly: every child of
          // `overview` is an object whose heading lives at `<key>.eyebrow`,
          // so t() must never receive the object path itself.
          return (
            <View key={key} style={styles.card}>
              <Text style={styles.cardTitle}>{t(`overview.${key}.eyebrow`)}</Text>
              {section?.state === "unavailable" || !section?.state ? (
                <Text style={styles.body}>{t("overview.activity.unavailable")}</Text>
              ) : section.state === "not-enough-evidence" ? (
                <Text style={styles.body}>{t(`overview.${key}.empty`, { name: name || data.learnerFirstName })}</Text>
              ) : section.state === "live" && Array.isArray(section.items) && section.items.length > 0 ? section.items.map((item, index) => (
                <Text key={String(item.sessionId ?? item.checkId ?? item.eventId ?? item.skillCode ?? index)} style={styles.body}>
                  {String(item.title ?? item.lessonTitle ?? item.subject ?? item.chosenTutor?.name ?? "")}
                  {item.completedAtISO ? ` · ${date(item.completedAtISO)}` : ""}
                </Text>
              )) : <Text style={styles.body}>{t("overview.activity.unavailable")}</Text>}
            </View>
          );
        })}
      </ScrollView>
    );
  }

  if (subview === "plan-changes") {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return (
      <ScrollView contentContainerStyle={styles.root} testID="parent-plan-changes">
        <Text style={styles.title}>{t("planChanges.title")}</Text>
        <Text style={styles.body}>{t("planChanges.subtitle", { name: name || data.learnerFirstName })}</Text>
        {rows.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("planChanges.emptyTitle")}</Text>
            <Text style={styles.body}>{t("planChanges.emptyBody", { name: name || data.learnerFirstName })}</Text>
          </View>
        ) : rows.map((row) => (
          <View key={String(row.id)} style={styles.card}>
            <Text style={styles.cardTitle}>{t(`planChanges.rows.${row.kind}.what`)}</Text>
            <Text style={styles.body}>{t(`planChanges.rows.${row.kind}.why`, row.whyParams ?? {})}</Text>
            <Text style={styles.meta}>{date(row.atISO)}</Text>
          </View>
        ))}
      </ScrollView>
    );
  }

  const sections = Array.isArray(data.sections) ? data.sections : [];
  return (
    <ScrollView contentContainerStyle={styles.root} testID="parent-weekly-digest">
      <Text style={styles.title}>{t("digest.title", { name: name || data.learnerFirstName })}</Text>
      {data.learningDays == null && sections.every((section) =>
        section.state === "not-enough-evidence" && (!Array.isArray(section.items) || section.items.length === 0)
      ) ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("digest.emptyTitle")}</Text>
          <Text style={styles.body}>{t("digest.emptyBody", { name: name || data.learnerFirstName })}</Text>
        </View>
      ) : sections.map((section) => (
        <View key={String(section.key)} style={styles.card}>
          <Text style={styles.cardTitle}>{t(`digest.sections.${section.key}`)}</Text>
          {section.state === "unavailable" ? (
            <Text style={styles.body}>{t("digest.sectionUnavailable")}</Text>
          ) : (section.items ?? []).map((item) => (
            <Text key={String(item.id)} style={styles.body}>{t(`digest.items.${item.key}`, item.params ?? {})}</Text>
          ))}
        </View>
      ))}
      {Array.isArray(data.missing) && data.missing.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("digest.missingTitle")}</Text>
          <Text style={styles.body}>
            {t("digest.missingFor", {
              sections: data.missing.map((key: string) => t(`digest.sections.${key}`)).join(", "),
            })}
          </Text>
        </View>
      ) : null}
      {sections.some((section) => section.state === "unavailable") ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("digest.unavailableTitle")}</Text>
          <Text style={styles.body}>
            {t("digest.unavailableFor", {
              sections: sections.filter((section) => section.state === "unavailable")
                .map((section) => t(`digest.sections.${section.key}`)).join(", "),
            })}
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

function Recovery({ title, body, onRetry, retry }: { title: string; body: string; onRetry?: () => void; retry?: string }) {
  return (
    <View style={styles.root} accessibilityLiveRegion="polite">
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {onRetry && retry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.button}>
          <Text style={styles.buttonText}>{retry}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: 20, gap: 12, width: "100%", maxWidth: 760, alignSelf: "center" },
  title: { color: C.ink, fontFamily: FONT.heading, fontSize: 22, },
  body: { color: C.muted, fontFamily: FONT.body, fontSize: 14, lineHeight: 21 },
  card: { borderWidth: 1, borderColor: C.border, borderRadius: 8, backgroundColor: C.card, padding: 16, gap: 8 },
  cardTitle: { color: C.ink, fontFamily: FONT.heading, fontSize: 16, },
  meta: { color: C.muted, fontSize: 12 },
  button: { minHeight: TARGET.min, borderRadius: 8, paddingHorizontal: 16, justifyContent: "center", alignSelf: "flex-start", backgroundColor: C.actionBg },
  buttonText: { color: C.actionFg, fontFamily: FONT.bodyBold },
});
