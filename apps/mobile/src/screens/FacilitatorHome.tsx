import * as React from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { MobileButton, MobileCard, MobileHeader } from "@mobile/components/mobile-foundation";
import { Text } from "@mobile/components/ApprovedType";

export interface MobileFacilitatorLearner {
  learnerId: string;
  displayName: string;
  gradeBand: string;
  gradeLevel: string | null;
  cohortId: string;
  cohortName: string;
  approvedSupportCue: string;
  weeklyCheckins: number;
  needsCalmSupport: boolean;
}

export interface MobileFacilitatorWorkspace {
  orgName: string;
  facilitatorName: string;
  cohorts: Array<{ id: string; name: string; siteLabel: string; status: string }>;
  summary: {
    assignedLearners: number;
    checkinsThisWeek: number;
    learnersNeedingCalmSupport: number;
  };
  roster: MobileFacilitatorLearner[];
}

export async function fetchFacilitatorWorkspace(): Promise<MobileFacilitatorWorkspace> {
  const res = await fetch(apiUrl("/api/bff/family/api/family/facilitator/workspace"), {
    headers: { ...authHeaders() },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as MobileFacilitatorWorkspace;
}

export async function submitFacilitatorCheckin(input: {
  cohortId: string;
  learnerId: string;
  mode: "in_person_lab" | "assisted_homework" | "device_handoff";
  note: string;
  needsCalmSupport: boolean;
}): Promise<{ id: string }> {
  const res = await fetch(apiUrl("/api/bff/family/api/family/facilitator/checkins"), {
    method: "POST",
    headers: { "content-type": "application/json", ...authHeaders() },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const json = (await res.json()) as { checkin: { id: string } };
  return json.checkin;
}

export function FacilitatorHome() {
  const { logout } = useApp();
  const t = useTranslations("mobile.pages.facilitator");
  const common = useTranslations("common.actions");
  const [data, setData] = React.useState<MobileFacilitatorWorkspace | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeLearner, setActiveLearner] = React.useState<MobileFacilitatorLearner | null>(null);
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ws = await fetchFacilitatorWorkspace();
      setData(ws);
    } catch {
      setError(t("loadError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function saveCheckin() {
    if (!activeLearner) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      await submitFacilitatorCheckin({
        cohortId: activeLearner.cohortId,
        learnerId: activeLearner.learnerId,
        mode: "in_person_lab",
        note: note.trim(),
        needsCalmSupport: false,
      });
      setNote("");
      setStatusMessage(t("savedFor", { name: activeLearner.displayName }));
      setActiveLearner(null);
      await load();
    } catch {
      setStatusMessage(t("saveError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <MobileHeader
        brand
        title={data?.facilitatorName ? t("welcome", { name: data.facilitatorName }) : t("title")}
        subtitle={
          data?.cohorts[0]
            ? `${data.orgName} · ${data.cohorts[0].name}`
            : data?.orgName ?? t("subtitleFallback")
        }
      />

      {loading && (
        <MobileCard>
          <Text>{t("loading")}</Text>
        </MobileCard>
      )}

      {error && (
        <MobileCard>
          <Text accessibilityRole="alert">{error}</Text>
          <MobileButton label={common("tryAgain")} onPress={() => void load()} />
        </MobileCard>
      )}

      {statusMessage && (
        <MobileCard>
          <Text accessibilityRole="summary">{statusMessage}</Text>
        </MobileCard>
      )}

      {!loading && !error && data && (
        <>
          <MobileCard>
            <View style={styles.kpiRow}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiValue}>{data.summary.assignedLearners}</Text>
                <Text style={styles.kpiLabel}>{t("assignedLearners")}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiValue}>{data.summary.checkinsThisWeek}</Text>
                <Text style={styles.kpiLabel}>{t("checkinsWeek")}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiValue}>{data.summary.learnersNeedingCalmSupport}</Text>
                <Text style={styles.kpiLabel}>{t("calmSupport")}</Text>
              </View>
            </View>
          </MobileCard>

          {activeLearner && (
            <MobileCard>
              <Text style={styles.sectionTitle}>
                {t("checkinHeading", { name: activeLearner.displayName })}
              </Text>
              <Text style={styles.muted}>{t("checkinHelper")}</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={t("notePlaceholder")}
                multiline
                style={styles.input}
              />
              <MobileButton
                label={saving ? t("saving") : t("saveCheckin")}
                disabled={saving}
                onPress={() => void saveCheckin()}
              />
              <MobileButton
                label={common("cancel")}
                variant="outline"
                onPress={() => setActiveLearner(null)}
              />
            </MobileCard>
          )}

          <MobileCard>
            <Text style={styles.sectionTitle}>{t("rosterTitle")}</Text>
            {data.roster.length === 0 ? (
              <Text style={styles.muted}>{t("emptyRoster")}</Text>
            ) : (
              data.roster.map((learner) => (
                <View key={`${learner.cohortId}:${learner.learnerId}`} style={styles.rosterRow}>
                  <View style={styles.rosterInfo}>
                    <Text style={styles.learnerName}>
                      {`${learner.displayName} · ${learner.gradeBand}`}
                    </Text>
                    <Text style={styles.muted}>
                      {t("learnerSummary", {
                        count: learner.weeklyCheckins,
                        cue: learner.approvedSupportCue,
                      })}
                    </Text>
                  </View>
                  <MobileButton
                    label={t("checkinButton")}
                    variant="outline"
                    onPress={() => setActiveLearner(learner)}
                  />
                </View>
              ))
            )}
          </MobileCard>
        </>
      )}

      <MobileButton label={common("signOut")} variant="outline" onPress={logout} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  kpiRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  kpiBox: { flex: 1, alignItems: "center", paddingVertical: 6 },
  kpiValue: { fontSize: 22, fontWeight: "800" },
  kpiLabel: { fontSize: 12, opacity: 0.7, textAlign: "center" },
  sectionTitle: { fontSize: 16, fontWeight: "700", marginBottom: 6 },
  learnerName: { fontSize: 15, fontWeight: "700" },
  muted: { fontSize: 13, opacity: 0.72, marginBottom: 6 },
  rosterInfo: { flex: 1 },
  rosterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 10,
    minHeight: 68,
    marginBottom: 10,
  },
});
