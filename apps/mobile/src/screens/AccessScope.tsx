import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import {
  listAccessibleLearners,
  getEffectivePermissions,
  listMyInvitations,
  acceptInvitation,
  declineInvitation,
} from "@/lib/api/wire/access";
import type { AccessInvitationSummary, EffectivePermissionResult } from "@/lib/contracts/learner-permissions";
import { useData } from "@mobile/useData";
import { useLearnerNames } from "@mobile/useLearnerNames";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";
import { AccessEndedGate } from "@mobile/components/brainLens";
import { useRouteIntent } from "@mobile/AppContext";

type AccessLearner = { learnerId: string; relationship: string; status: string };
type EndedGrant = { learnerId: string; endedAt: string | null; reason: string };
type AccessList = { learners: AccessLearner[]; endedGrants: EndedGrant[] };

/**
 * "Your access" — how a caregiver / therapist came to see each learner and which
 * permissions apply. Mirrors the web /caregiver/access and /therapist/access
 * pages, using the SAME shared access-wire client (getEffectivePermissions /
 * listAccessibleLearners). Access is resolved + enforced server-side.
 */
function AccessScopeView({ match, roleNoun, requestedLearnerId, requestedGrantId }: { match: (rel: string) => boolean; roleNoun: string; requestedLearnerId?: string; requestedGrantId?: string }) {
  const t = useTranslations("mobile.pages.accessScope");
  const acc = useData<AccessList>(
    () => listAccessibleLearners().then((d) => ({
      status: "success" as const,
      data: { learners: (d.learners ?? []) as AccessLearner[], endedGrants: (d.endedGrants ?? []) as EndedGrant[] },
    })),
    [],
    { learners: [], endedGrants: [] },
  );
  const allEnded = acc.data?.endedGrants ?? [];
  const learners = (acc.data?.learners ?? []).filter((l) => match(l.relationship));
  const activeId = requestedLearnerId ?? learners[0]?.learnerId ?? "";
  const eff = useData<EffectivePermissionResult>(
    () =>
      activeId
        ? getEffectivePermissions(activeId).then((d) => ({ status: "success" as const, data: d }))
        : Promise.resolve({ status: "success" as const, data: { grants: [] } as EffectivePermissionResult }),
    [activeId],
    { grants: [] } as EffectivePermissionResult,
  );
  const grants = (eff.data?.grants ?? []).filter((g) => match(g.relationship));
  const requestedGrant = requestedGrantId ? grants.find((grant) => grant.id === requestedGrantId && grant.learnerId === activeId) : null;
  const requestedEnded = requestedGrantId ? allEnded.some((grant) => grant.learnerId === activeId) : false;
  // Real names for the learners this person was granted access to.
  const nameFor = useLearnerNames([...learners.map((l) => l.learnerId), ...allEnded.map((g) => g.learnerId)]);

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      {requestedGrantId ? requestedGrant ? (
        <Card>
          <Text style={s.learner}>{nameFor(activeId) ?? t("nameUnavailable")}</Text>
          <Text style={s.rel}>{requestedGrant.relationship.replace(/_/g, " ")} · {requestedGrant.status}</Text>
          <View style={s.perms}>{requestedGrant.permissions.map((permission) => <View key={permission} style={s.perm}><Text style={s.permText}>{permission}</Text></View>)}</View>
        </Card>
      ) : requestedEnded ? (
        <AccessEndedGate learnerId={activeId} learnerName={nameFor(activeId) ?? ""} endedAt={allEnded.find((grant) => grant.learnerId === activeId)?.endedAt ?? null} />
      ) : (
        <Card><Text style={s.empty}>{t("loadFailed")}</Text></Card>
      ) : null}

      <DataState<AccessList> r={acc} isEmpty={() => learners.length === 0}>
        {() =>
          learners.length === 0 ? (
            // D04: ended grants mean access existed and ended — the gate,
            // never a generic "no learners" empty state.
            allEnded.length > 0 ? (
              <AccessEndedGate learnerId={allEnded[0].learnerId} learnerName={nameFor(allEnded[0].learnerId) ?? ""} endedAt={allEnded[0].endedAt} />
            ) : (
              <Card><Text style={s.empty}>{t("emptyAccess", { roleNoun })}</Text></Card>
            )
          ) : (
            <View style={{ gap: 10 }}>
              {learners.map((l) => (
                <Card key={l.learnerId}>
                  <View style={s.row}>
                    <Text style={s.learner}>{nameFor(l.learnerId) ?? t("nameUnavailable")}</Text>
                    <Text style={[s.status, l.status === "ACCEPTED" ? s.ok : s.pending]}>{l.status === "ACCEPTED" ? t("statusAccepted") : t("statusPending")}</Text>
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
          <Text style={s.section}>{t("permissionsForLearner", { id: activeId.slice(0, 8) })}</Text>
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

      <PendingInvitations match={match} onResponded={() => acc.reload()} />
    </View>
  );
}

/**
 * Pending access invitations addressed to the signed-in user, with REAL
 * accept/decline controls scoped to the exact invitation id (family-svc
 * verifies the session email server-side; no token needed when signed in).
 * Mirrors the web /caregiver/access page. A failed load renders as an error,
 * never as "no pending invitations".
 */
function PendingInvitations({ match, onResponded }: { match: (rel: string) => boolean; onResponded: () => void }) {
  const t = useTranslations("mobile.pages.accessScope");
  const [invitations, setInvitations] = React.useState<AccessInvitationSummary[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const nameFor = useLearnerNames((invitations ?? []).map((i) => i.learnerId));

  React.useEffect(() => {
    let alive = true;
    setFailed(false);
    listMyInvitations()
      .then((res) => { if (alive) setInvitations(res.invitations.filter((i) => i.status === "PENDING" && match(i.relationship))); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  const respond = async (inv: AccessInvitationSummary, kind: "accept" | "decline") => {
    if (busy) return;
    setBusy(`${kind}:${inv.id}`);
    setError(null);
    try {
      if (kind === "accept") await acceptInvitation(inv.id);
      else await declineInvitation(inv.id);
      setReloadKey((k) => k + 1);
      onResponded();
    } catch (e) {
      setError((e as Error)?.message || t("respondError", { kind }));
    } finally {
      setBusy(null);
    }
  };

  if (failed) {
    return (
      <>
        <Text style={s.section}>{t("pendingInvitations")}</Text>
        <Card>
          <Text style={s.empty}>{t("loadFailed")}</Text>
          <Pressable onPress={() => setReloadKey((k) => k + 1)} accessibilityRole="button" style={s.btnGhost}>
            <Text style={s.btnGhostText}>{t("tryAgain")}</Text>
          </Pressable>
        </Card>
      </>
    );
  }
  if (!invitations || invitations.length === 0) return null;
  return (
    <>
      <Text style={s.section}>{t("pendingInvitations")}</Text>
      {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {invitations.map((inv) => (
        <Card key={inv.id}>
          <View style={s.row}>
            <Text style={s.learner}>{nameFor(inv.learnerId) ?? t("nameUnavailable")}</Text>
            <Text style={[s.status, s.pending]}>{t("statusPending")}</Text>
          </View>
          <Text style={s.rel}>{inv.relationship.replace(/_/g, " ")}</Text>
          <View style={s.inviteBtns}>
            <Pressable
              onPress={() => void respond(inv, "accept")}
              disabled={busy !== null}
              accessibilityRole="button"
              accessibilityState={{ busy: busy === `accept:${inv.id}` }}
              style={[s.btnPrimary, busy ? s.btnDim : null]}
            >
              <Text style={s.btnPrimaryText}>{busy === `accept:${inv.id}` ? t("accepting") : t("accept")}</Text>
            </Pressable>
            <Pressable
              onPress={() => void respond(inv, "decline")}
              disabled={busy !== null}
              accessibilityRole="button"
              accessibilityState={{ busy: busy === `decline:${inv.id}` }}
              style={[s.btnGhost, busy ? s.btnDim : null]}
            >
              <Text style={s.btnGhostText}>{busy === `decline:${inv.id}` ? t("declining") : t("decline")}</Text>
            </Pressable>
          </View>
        </Card>
      ))}
    </>
  );
}

export function CaregiverAccess() {
  const t = useTranslations("mobile.pages.accessScope");
  const intent = useRouteIntent("access");
  return <AccessScopeView match={(r) => r === "caregiver"} roleNoun={t("caregiverNoun")} requestedLearnerId={intent?.params.learnerId} requestedGrantId={intent?.params.grantId ?? intent?.query.grant} />;
}
export function TherapistAccess() {
  const t = useTranslations("mobile.pages.accessScope");
  const intent = useRouteIntent("access");
  return <AccessScopeView match={(r) => /therapist/i.test(r)} roleNoun={t("therapistNoun")} requestedLearnerId={intent?.params.learnerId} requestedGrantId={intent?.params.grantId ?? intent?.query.grant} />;
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  empty: { fontSize: 13.5, color: C.muted },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  learner: { fontWeight: "800", fontSize: 14, color: C.ink },
  status: { fontWeight: "800", fontSize: 11.5, overflow: "hidden", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, textTransform: "uppercase" },
  ok: { color: C.teal, backgroundColor: C.successWash },
  pending: { color: C.amber, backgroundColor: C.warnWashAmber },
  rel: { fontSize: 12.5, color: C.muted, marginTop: 3, textTransform: "capitalize" },
  section: { fontSize: 11, fontWeight: "800", color: C.muted, letterSpacing: 0.8, marginTop: 18, marginBottom: 10 },
  perms: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 8 },
  perm: { backgroundColor: C.primaryWash2, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  permText: { fontSize: 11.5, fontWeight: "700", color: C.primary },
  inviteBtns: { flexDirection: "row", gap: 10, marginTop: 12 },
  btnPrimary: { flex: 1, borderRadius: RADIUS.md, backgroundColor: C.primary, paddingVertical: 11, alignItems: "center" },
  btnPrimaryText: { color: C.white, fontWeight: "800", fontSize: 13.5 },
  btnGhost: { flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 11, alignItems: "center", marginTop: 0 },
  btnGhostText: { color: C.muted, fontWeight: "800", fontSize: 13.5 },
  btnDim: { opacity: 0.6 },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13, marginBottom: 8 },
});
