import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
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
import { AccessEndedGate } from "@mobile/components/brainLens";
import { useRouteIntent } from "@mobile/AppContext";
import { MobileButton, MobileCard, MobileHeader, MobileState, MobileThemeProvider } from "@mobile/components/mobile-foundation";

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
  const tAuth = useTranslations("mobileLearnerAuthA.accessScope");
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
  const showPermissionDenied = acc.status === "error" && acc.error?.code === "FORBIDDEN";

  return (
    <View style={s.page} testID="access-scope-root">
      <MobileHeader title={t("title")} subtitle={t("sub")} />

      {requestedGrantId ? (
        eff.status === "loading" ? (
          <MobileState kind="loading" title={t("permissionsForLearner", { id: activeId.slice(0, 8) })} testID="access-grant-loading" />
        ) : eff.status === "error" ? (
          <MobileState
            kind={eff.error?.code === "FORBIDDEN" ? "permission" : "unavailable"}
            title={eff.error?.code === "FORBIDDEN" ? undefined : tAuth("accessUnavailableTitle")}
            reason={eff.error?.code === "FORBIDDEN" ? undefined : tAuth("accessUnavailableBody")}
            onRetry={eff.reload}
            testID="access-grant-unavailable"
          />
        ) : requestedGrant ? (
          <GrantCard learnerName={nameFor(activeId) ?? t("nameUnavailable")} relationship={requestedGrant.relationship} status={requestedGrant.status} permissions={requestedGrant.permissions} />
        ) : requestedEnded ? (
          <AccessEndedGate learnerId={activeId} learnerName={nameFor(activeId) ?? ""} endedAt={allEnded.find((grant) => grant.learnerId === activeId)?.endedAt ?? null} />
        ) : (
          <MobileState kind="unavailable" title={tAuth("accessUnavailableTitle")} reason={tAuth("accessUnavailableBody")} testID="access-grant-not-found" />
        )
      ) : null}

      {acc.status === "loading" ? (
        <MobileState kind="loading" title={t("title")} testID="access-loading" />
      ) : acc.status === "error" ? (
        <MobileState
          kind={showPermissionDenied ? "permission" : "unavailable"}
          title={showPermissionDenied ? undefined : tAuth("accessUnavailableTitle")}
          reason={showPermissionDenied ? undefined : tAuth("accessUnavailableBody")}
          onRetry={acc.reload}
          testID={showPermissionDenied ? "access-permission-denied" : "access-unavailable"}
        />
      ) : learners.length === 0 ? (
        allEnded.length > 0 ? (
          <AccessEndedGate learnerId={allEnded[0].learnerId} learnerName={nameFor(allEnded[0].learnerId) ?? ""} endedAt={allEnded[0].endedAt} />
        ) : (
          <MobileState kind="empty" title={t("emptyAccess", { roleNoun })} reason={t("sub")} testID="access-confirmed-empty" />
        )
      ) : (
        <View style={s.list}>
          {learners.map((learner) => {
            const learnerGrants = grants.filter((grant) => grant.learnerId === learner.learnerId);
            return (
              <MobileCard key={learner.learnerId} testID={`access-learner-${learner.learnerId}`}>
                <View style={s.row}>
                  <Text style={s.learner}>{nameFor(learner.learnerId) ?? t("nameUnavailable")}</Text>
                  <Text style={[s.status, learner.status === "ACCEPTED" ? s.ok : s.pending]}>{learner.status === "ACCEPTED" ? t("statusAccepted") : t("statusPending")}</Text>
                </View>
                <Text style={s.rel}>{learner.relationship.replace(/_/g, " ")}</Text>
                {!requestedGrantId && learner.learnerId === activeId && eff.status === "error" ? (
                  <MobileState
                    kind={eff.error?.code === "FORBIDDEN" ? "permission" : "unavailable"}
                    title={eff.error?.code === "FORBIDDEN" ? undefined : tAuth("accessUnavailableTitle")}
                    reason={eff.error?.code === "FORBIDDEN" ? undefined : tAuth("accessUnavailableBody")}
                    onRetry={eff.reload}
                    testID={`access-permissions-unavailable-${learner.learnerId}`}
                  />
                ) : learnerGrants.length > 0 ? (
                  <View style={s.permissions} testID={`access-permissions-${learner.learnerId}`}>
                    <Text style={s.section}>{tAuth("effectivePermissions")}</Text>
                    {learnerGrants.map((grant) => (
                      <View key={grant.id} style={s.grant}>
                        <Text style={s.grantStatus}>{grant.relationship.replace(/_/g, " ")} · {grant.status}</Text>
                        <View style={s.perms}>
                          {grant.permissions.map((permission) => (
                            <View key={permission} style={s.perm}><Text style={s.permText}>{permission}</Text></View>
                          ))}
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </MobileCard>
            );
          })}
        </View>
      )}

      <PendingInvitations match={match} onResponded={() => acc.reload()} t={t} />
    </View>
  );
}

function GrantCard({ learnerName, relationship, status, permissions }: { learnerName: string; relationship: string; status: string; permissions: string[] }) {
  const tAuth = useTranslations("mobileLearnerAuthA.accessScope");
  return (
    <MobileCard title={tAuth("effectivePermissions")} testID="access-requested-grant">
      <Text style={s.learner}>{learnerName}</Text>
      <Text style={s.rel}>{relationship.replace(/_/g, " ")} · {status}</Text>
      <View style={s.perms}>
        {permissions.map((permission) => <View key={permission} style={s.perm}><Text style={s.permText}>{permission}</Text></View>)}
      </View>
    </MobileCard>
  );
}

/**
 * Pending access invitations addressed to the signed-in user, with REAL
 * accept/decline controls scoped to the exact invitation id (family-svc
 * verifies the session email server-side; no token needed when signed in).
 * Mirrors the web /caregiver/access page. A failed load renders as an error,
 * never as "no pending invitations".
 */
function PendingInvitations({ match, onResponded, t }: { match: (rel: string) => boolean; onResponded: () => void; t: ReturnType<typeof useTranslations> }) {
  const [invitations, setInvitations] = React.useState<AccessInvitationSummary[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [armDeclineId, setArmDeclineId] = React.useState<string | null>(null);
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
    setArmDeclineId(null);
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
      <View testID="access-invitations-failed">
        <Text style={s.section}>{t("pendingInvitations")}</Text>
        <MobileState kind="error" title={t("loadFailed")} onRetry={() => setReloadKey((k) => k + 1)} />
      </View>
    );
  }
  if (!invitations) {
    return (
      <View testID="access-invitations-loading">
        <Text style={s.section}>{t("pendingInvitations")}</Text>
        <MobileState kind="loading" title={t("pendingInvitations")} />
      </View>
    );
  }
  if (invitations.length === 0) return null;
  return (
    <View testID="access-invitations">
      <MobileCard title={t("pendingInvitations")}>
      {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {invitations.map((inv) => (
        <View key={inv.id} style={s.invitation} testID={`access-invitation-${inv.id}`}>
          <View style={s.row}>
            <Text style={s.learner}>{nameFor(inv.learnerId) ?? t("nameUnavailable")}</Text>
            <Text style={[s.status, s.pending]}>{t("statusPending")}</Text>
          </View>
          <Text style={s.rel}>{inv.relationship.replace(/_/g, " ")}</Text>
          {armDeclineId === inv.id ? (
            <View style={{ gap: SPACE.sm }}>
              <Text style={s.rel}>{t("confirmDecline")}</Text>
              <View style={s.inviteBtns}>
                <MobileButton
                  label={busy === `decline:${inv.id}` ? t("declining") : t("confirmDeclineBtn")}
                  variant="outline"
                  onPress={() => void respond(inv, "decline")}
                  disabled={busy !== null}
                  loading={busy === `decline:${inv.id}`}
                  testID={`access-invitation-decline-confirm-${inv.id}`}
                />
                <MobileButton
                  label={t("cancel")}
                  variant="outline"
                  onPress={() => setArmDeclineId(null)}
                  disabled={busy !== null}
                />
              </View>
            </View>
          ) : (
            <View style={s.inviteBtns}>
              <MobileButton label={busy === `accept:${inv.id}` ? t("accepting") : t("accept")} onPress={() => void respond(inv, "accept")} disabled={busy !== null} loading={busy === `accept:${inv.id}`} testID={`access-invitation-accept-${inv.id}`} />
              <MobileButton label={busy === `decline:${inv.id}` ? t("declining") : t("decline")} variant="outline" onPress={() => setArmDeclineId(inv.id)} disabled={busy !== null} loading={busy === `decline:${inv.id}`} testID={`access-invitation-decline-${inv.id}`} />
            </View>
          )}
        </View>
      ))}
      </MobileCard>
    </View>
  );
}

export function CaregiverAccess() {
  const t = useTranslations("mobile.pages.accessScope");
  const intent = useRouteIntent("access");
  return (
    <MobileThemeProvider tone="adult">
      <AccessScopeView match={(r) => r === "caregiver"} roleNoun={t("caregiverNoun")} requestedLearnerId={intent?.params.learnerId} requestedGrantId={intent?.params.grantId ?? intent?.query.grant} />
    </MobileThemeProvider>
  );
}
export function TherapistAccess() {
  const t = useTranslations("mobile.pages.accessScope");
  const intent = useRouteIntent("access");
  return (
    <MobileThemeProvider tone="adult">
      <AccessScopeView match={(r) => /therapist/i.test(r)} roleNoun={t("therapistNoun")} requestedLearnerId={intent?.params.learnerId} requestedGrantId={intent?.params.grantId ?? intent?.query.grant} />
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  page: { gap: SPACE.md },
  list: { gap: SPACE.md },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  learner: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, flexShrink: 1 },
  status: { fontFamily: FONT.bodyBold, fontWeight: "700", fontSize: 12, overflow: "hidden", borderRadius: RADIUS.md, paddingHorizontal: 9, paddingVertical: 5, textTransform: "uppercase" },
  ok: { color: C.teal, backgroundColor: C.successWash },
  pending: { color: C.amber, backgroundColor: C.warnWashAmber },
  rel: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted, marginTop: SPACE.xs, textTransform: "capitalize" },
  permissions: { marginTop: SPACE.md, padding: SPACE.md, gap: SPACE.sm, borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  section: { fontFamily: FONT.headingMd, fontSize: 16, color: C.ink },
  grant: { gap: SPACE.xs },
  grantStatus: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted, textTransform: "capitalize" },
  perms: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.xs },
  perm: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  permText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.primary },
  invitation: { gap: SPACE.sm },
  inviteBtns: { gap: SPACE.sm, marginTop: SPACE.sm },
  error: { color: C.dangerInk, fontFamily: FONT.bodyBold, fontSize: 14 },
});
