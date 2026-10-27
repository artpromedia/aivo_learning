import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { RosterStudent, IEPGoal } from "@mobile/shared";
import { useApp, useRouteIntent, useSessionTenantId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { GoalList } from "@mobile/components/RoleBits";
import { useTranslations } from "@mobile/i18n";

/**
 * Therapist goals — REAL: listTherapyGoals for the ACTIVE caseload client.
 * The screen used to hard-pin `caseload[0]`, silently hiding every other
 * client's goals behind an unswitchable header; it now mirrors the
 * TherapistNotes client-switcher chip row so the therapist can move between
 * everyone on their caseload. Access stays server-enforced — family-svc
 * therapist routes 403 outside the ACCEPTED caseload.
 */
export function TherapistGoals() {
  const ti = useTranslations("iep");
  const tg = useTranslations("mobile.pages.therapistGoals");
  // Named `t` by repo convention, so the shared key reads the same way it
  // does on the web therapist goals page.
  const t = useTranslations("therapist.goals");
  const stateT = useTranslations("mobile.states");
  const unavailableRecovery = stateT("errorBody");
  // Tenant-scoped: real tenant required, never a synthetic "family" (RS-P1-04).
  const tid = useSessionTenantId();
  const intent = useRouteIntent("goals");
  const { setDetail, setScreen } = useApp();
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(tid), [tid], []);
  const list = caseload.data ?? [];
  const [activeId, setActiveId] = React.useState<string | null>(null);
  // Fall back to the first client until a chip is tapped (and if a previously
  // selected client drops off the caseload after a reload, fall back again
  // rather than pinning a stale id that would fetch nothing).
  const requestedLearnerId = intent?.params.learnerId;
  const requestedGoalId = intent?.params.goalId;
  const hasExactIntent = Boolean(requestedLearnerId || requestedGoalId);
  const client = list.find((l) => l.id === (requestedLearnerId ?? activeId)) ?? (!hasExactIntent && list.length === 1 ? list[0] : undefined);
  const r = useData<IEPGoal[]>(
    () => (client ? api.listTherapyGoals(client.id) : present<IEPGoal[]>([])),
    [client?.id],
    [],
  );
  // Native Living-IEP vertical: therapists hold iep:write, so the active
  // client's IEP is openable/authorable/importable right here (same screens
  // the teacher caseload uses; access re-checked server-side per learner).
  const goTo = (screen: "iep-living" | "iep-create" | "iep-import") => {
    if (!client) return;
    setDetail({ kind: "learner", id: client.id, title: client.name });
    setScreen(screen);
  };
  return (
    <View>
      <Text style={s.title}>{client ? tg("titleWithClient", { name: client.name }) : tg("title")}</Text>
      <Text style={s.sub}>{tg("sub")}</Text>

      {list.length > 1 ? (
        <View style={s.switchRow}>
          {list.map((l) => {
            const active = l.id === client?.id;
            return (
              <Pressable key={l.id} onPress={() => setActiveId(l.id)} style={[s.chip, active && s.chipActive]} accessibilityRole="tab" accessibilityState={{ selected: active }}>
                <Text style={[s.chipText, active && s.chipTextActive]}>{l.name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {client ? (
        <View style={s.iepRow}>
          {client.hasIep ? (
            <Pressable
              onPress={() => goTo("iep-living")}
              accessibilityRole="button"
              accessibilityLabel={`${ti("caseload.openIep")} · ${client.name}`}
              style={s.iepBtn}
            >
              <Text style={s.iepBtnText}>{ti("caseload.openIep")}</Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                onPress={() => goTo("iep-create")}
                accessibilityRole="button"
                accessibilityLabel={`${ti("create.authorCta")} · ${client.name}`}
                style={s.iepBtn}
              >
                <Text style={s.iepBtnText}>{ti("create.authorCta")}</Text>
              </Pressable>
              <Pressable
                onPress={() => goTo("iep-import")}
                accessibilityRole="button"
                accessibilityLabel={`${ti("caseload.importIep")} · ${client.name}`}
                style={s.iepBtn}
              >
                <Text style={s.iepBtnText}>{ti("caseload.importIep")}</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}
      {!client && caseload.status === "success" ? <View><Text>{tg("title")}</Text><Text>{tg("sub")}</Text></View> : null}
      {!client && hasExactIntent && caseload.status === "success" ? <Text>{unavailableRecovery}</Text> : null}
      {requestedGoalId && r.status === "success" && !(r.data ?? []).some((goal) => goal.id === requestedGoalId) ? (
        <Text>{unavailableRecovery}</Text>
      ) : null}

      <DataState<IEPGoal[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(goals) => (
          <GoalList
            goals={goals}
            // The SAME key the web therapist goals page labels its bar with,
            // so the two surfaces say the same thing to a screen reader.
            progressLabel={(title) => t("progressLabel", { title })}
          />
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  switchRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  chipText: { fontWeight: "800", fontSize: 13, color: C.muted },
  chipTextActive: { color: C.primary },
  iepRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  iepBtn: { borderWidth: 1, borderColor: C.borderSoft, backgroundColor: C.primaryWash2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  iepBtnText: { color: C.primary, fontWeight: "800", fontSize: 12.5 },
});
