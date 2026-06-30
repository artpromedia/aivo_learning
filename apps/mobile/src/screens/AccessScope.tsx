import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { listAccessibleLearners, getEffectivePermissions } from "@/lib/api/wire/access";
import type { EffectivePermissionResult } from "@/lib/contracts/learner-permissions";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";

type AccessLearner = { learnerId: string; relationship: string; status: string };

/**
 * "Your access" — how a caregiver / therapist came to see each learner and which
 * permissions apply. Mirrors the web /caregiver/access and /therapist/access
 * pages, using the SAME shared access-wire client (getEffectivePermissions /
 * listAccessibleLearners). Access is resolved + enforced server-side.
 */
function AccessScopeView({ match, roleNoun }: { match: (rel: string) => boolean; roleNoun: string }) {
  const acc = useData<AccessLearner[]>(
    () => listAccessibleLearners().then((d) => ({ status: "success" as const, data: (d.learners ?? []) as AccessLearner[] })),
    [],
    [],
  );
  const learners = (acc.data ?? []).filter((l) => match(l.relationship));
  const activeId = learners[0]?.learnerId ?? "";
  const eff = useData<EffectivePermissionResult>(
    () =>
      activeId
        ? getEffectivePermissions(activeId).then((d) => ({ status: "success" as const, data: d }))
        : Promise.resolve({ status: "success" as const, data: { grants: [] } as EffectivePermissionResult }),
    [activeId],
    { grants: [] } as EffectivePermissionResult,
  );
  const grants = (eff.data?.grants ?? []).filter((g) => match(g.relationship));

  return (
    <View>
      <Text style={s.title}>Your access</Text>
      <Text style={s.sub}>How you came to see each learner, and which permissions apply. Access is granted by the family and enforced server-side.</Text>

      <DataState<AccessLearner[]> r={acc} isEmpty={() => learners.length === 0}>
        {() =>
          learners.length === 0 ? (
            <Card><Text style={s.empty}>You don&apos;t have {roleNoun} access to any learners yet.</Text></Card>
          ) : (
            <View style={{ gap: 10 }}>
              {learners.map((l) => (
                <Card key={l.learnerId}>
                  <View style={s.row}>
                    <Text style={s.learner}>Learner {l.learnerId.slice(0, 8)}…</Text>
                    <Text style={[s.status, l.status === "ACCEPTED" ? s.ok : s.pending]}>{l.status}</Text>
                  </View>
                  <Text style={s.rel}>{l.relationship.replace(/_/g, " ")}</Text>
                </Card>
              ))}
            </View>
          )
        }
      </DataState>

      {grants.length > 0 ? (
        <>
          <Text style={s.section}>PERMISSIONS · LEARNER {activeId.slice(0, 8)}…</Text>
          {grants.map((g, i) => (
            <Card key={i}>
              <Text style={s.rel}>{g.relationship.replace(/_/g, " ")} · {g.status}</Text>
              <View style={s.perms}>
                {g.permissions.map((p) => (
                  <View key={p} style={s.perm}><Text style={s.permText}>{p}</Text></View>
                ))}
              </View>
            </Card>
          ))}
        </>
      ) : null}
    </View>
  );
}

export function CaregiverAccess() {
  return <AccessScopeView match={(r) => r === "caregiver"} roleNoun="caregiver" />;
}
export function TherapistAccess() {
  return <AccessScopeView match={(r) => /therapist/i.test(r)} roleNoun="therapist" />;
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  empty: { fontSize: 13.5, color: C.muted },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  learner: { fontWeight: "800", fontSize: 14, color: C.ink },
  status: { fontWeight: "800", fontSize: 11.5, overflow: "hidden", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  ok: { color: C.teal, backgroundColor: "#ECFDF5" },
  pending: { color: C.amber, backgroundColor: "#FEF3C7" },
  rel: { fontSize: 12.5, color: C.muted, marginTop: 3, textTransform: "capitalize" },
  section: { fontSize: 11, fontWeight: "800", color: C.muted, letterSpacing: 0.8, marginTop: 18, marginBottom: 10 },
  perms: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 8 },
  perm: { backgroundColor: C.primaryWash2, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  permText: { fontSize: 11.5, fontWeight: "700", color: C.primary },
});
