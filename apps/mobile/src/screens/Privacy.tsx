import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { api, useResult } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { activationV2Enabled } from "@mobile/features/activation-v2/flag";
import { Card, Tag } from "@mobile/components/ui";

type Policy = { name: string; desc: string; version: string };
type Subprocessor = { name: string; desc: string };
type AccountSession = { id: string; createdAt: string; expiresAt: string; current?: boolean };

/**
 * Privacy hub — mirrors the web /parent/privacy view: per-learner COPPA consent
 * and FERPA data export, wired to the same shared api client
 * (api.grantConsent/revokeConsent, api.exportLearnerData) the web sub-pages
 * use; policy + sub-processor blocks stay editorial (i18n) because they are
 * static legal text, not learner data. Deletion is NOT offered per learner
 * here: learner erasure is admin-gated (FERPA), so the delete card routes to
 * Settings → Delete account — the real self-serve account deletion REQUEST
 * flow (store compliance, Apple 5.1.1(v) + Play), mirroring the web
 * /parent/privacy/delete page which hosts the same request section.
 */
export function Privacy({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("parent.privacy");
  const tc = useTranslations("common");
  const td = useTranslations("mobile.pages.settings.deleteAccount");
  const parentId = useSessionUserId();
  const learners = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  // Active sessions for the signed-in account drive the "where you're signed in"
  // panel — part of the privacy/security hub (mirrors apps/web account/sessions UI).
  const sessions = useData<AccountSession[]>(() => api.listAccountSessions(), [], []);
  const policies = t.raw<Policy[]>("policies") ?? [];
  const subprocessors = t.raw<Subprocessor[]>("subprocessors") ?? [];
  const list = learners.data ?? [];
  const [busy, setBusy] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const run = async (label: string, fn: () => Promise<{ status: string }>) => {
    setBusy(label); setFeedback(null);
    try {
      const r = await fn();
      setFeedback(r.status === "success" ? t("consentState.actionCompleted") : tc("states.errorTitle"));
      return r.status === "success";
    } catch {
      setFeedback(tc("states.errorTitle"));
      return false;
    } finally { setBusy(null); }
  };
  // M06: an authenticated parent tapping Grant is an in-app attestation — the
  // method is recorded as what it is, never as a signed form.
  const onGrant = (id: string) =>
    run(`grant:${id}`, () =>
      api.grantConsent(id, parentId, "in_app_attestation", { evidenceRef: "mobile/privacy#grant" }),
    );
  const onRevoke = (id: string) => run(`revoke:${id}`, () => api.revokeConsent(id));
  const onExport = (id: string) => run(`export:${id}`, () => api.exportLearnerData(id));
  // Activation-v2 (WS6): narrow/extend ONLY the third-party-AI scope token —
  // the base COPPA grant is untouched, so revoking partner AI never lapses
  // the learner's consent mid-flight. Server-side the replacement row drops
  // the `third_party_ai` token, which scope-gated routing enforces.
  const onAiProcessing = (id: string, allowed: boolean) =>
    run(`ai:${id}`, () => api.setAiProcessingConsent(id, allowed));

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>
      <View style={[s.grid, tablet && { flexDirection: "row" }]}>
        <Card style={tablet ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.consentTitle")}</Text>
          <Text style={s.body}>{t("cards.consentBody")}</Text>
          {learners.status === "success" ? <Tag label={String(list.length)} tone="info" /> : null}
        </Card>
        <Card style={tablet ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.exportTitle")}</Text>
          <Text style={s.body}>{t("cards.exportBody")}</Text>
        </Card>
        <Card style={tablet ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.deleteTitle")}</Text>
          <Text style={s.body}>{t("cards.deleteBody")}</Text>
          {/* The REAL deletion flow (account-wide request, cancellable, 30-day
              SLA) lives on Settings — route there instead of a broken
              per-learner erase (admin-gated server-side). */}
          <Pressable accessibilityRole="button" onPress={() => setScreen("settings")} style={[s.smallBtn, s.smallBtnDanger, { marginTop: 10, alignSelf: "flex-start" }]}>
            <Text style={s.smallBtnPrimaryText}>{td("openSettings")}</Text>
          </Pressable>
        </Card>
      </View>
      <Card style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("title")}</Text>
        {learners.status === "loading" ? <ConsentResult title={tc("states.loading")} testID="privacy-learners" />
          : learners.status !== "success" ? <ConsentResult title={tc("states.errorTitle")} testID="privacy-learners" onRetry={learners.reload} />
          : list.length === 0 ? (
          <Text style={s.body}>{t("noLearners")}</Text>
        ) : (
          learners.data?.map((l, index) => {
            const name = `${l.firstName}${l.lastName ? ` ${l.lastName}` : ""}`;
            return (
              <View key={l.id} style={[s.learnerRow, index < list.length - 1 && s.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{name}</Text>
                  <Text style={s.rowSub}>{l.gradeBand}</Text>
                </View>
                <ConsentControls learnerId={l.id} name={name} busy={busy}
                  onGrant={() => onGrant(l.id)} onRevoke={() => onRevoke(l.id)}
                  onAiProcessing={(allowed) => onAiProcessing(l.id, allowed)} />
                <View style={s.actionRow}>
                  <Pressable accessibilityRole="button" disabled={busy === `export:${l.id}`} onPress={() => void onExport(l.id)} style={[s.smallBtn, s.smallBtnPrimary]}>
                    <Text style={s.smallBtnPrimaryText}>{busy === `export:${l.id}` ? t("exporting") : t("exportNow")}</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
        {feedback ? <Text style={s.feedback} accessibilityLiveRegion="polite">{feedback}</Text> : null}
      </Card>
      {sessions.data?.length ? (
        <Card style={{ marginTop: 14 }}>
          <Text style={s.section}>{t("activeSessions")}</Text>
          {sessions.data?.map((sess, index) => (
            <View key={sess.id} style={[s.row, index < (sessions.data?.length ?? 0) - 1 && s.divider]}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{sess.current ? t("thisDevice") : sess.id}</Text>
                <Text style={s.rowSub}>{new Date(sess.createdAt).toLocaleString()}</Text>
              </View>
              {sess.current ? <Tag label={t("active")} tone="ok" /> : null}
            </View>
          ))}
        </Card>
      ) : null}
      <Card style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("policiesTitle")}</Text>
        {policies.map((policy, index) => (
          <View key={policy.name} style={[s.row, index < policies.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>{policy.name}</Text>
              <Text style={s.rowSub}>{policy.desc}</Text>
            </View>
            <Tag label={policy.version} tone="info" />
          </View>
        ))}
      </Card>
      <Card style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("subprocessorsTitle")}</Text>
        <Text style={s.body}>{t("subprocessorsBody")}</Text>
        <View style={{ gap: 10, marginTop: 12 }}>
          {subprocessors.map((processor) => (
            <View key={processor.name} style={s.processor}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{processor.name}</Text>
                <Text style={s.rowSub}>{processor.desc}</Text>
              </View>
              <Tag label={t("active")} tone="ok" />
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

function ConsentControls({ learnerId, name, busy, onGrant, onRevoke, onAiProcessing }: {
  learnerId: string; name: string; busy: string | null;
  onGrant: () => Promise<boolean>; onRevoke: () => Promise<boolean>;
  onAiProcessing: (allowed: boolean) => Promise<boolean>;
}) {
  const t = useTranslations("parent.privacy");
  const consent = useResult(() => api.getConsentStatus(learnerId), [learnerId]);
  const [changing, setChanging] = React.useState(false);
  const change = async (action: () => Promise<boolean>) => {
    if (changing) return;
    setChanging(true);
    try { if (await action()) consent.reload(); }
    finally { setChanging(false); }
  };
  if (consent.status === "loading" || consent.isFetching) {
    return <ConsentResult title={t("consentState.loading")} testID={`privacy-consent-${learnerId}`} />;
  }
  if (consent.status !== "success" || !consent.data) {
    return <ConsentResult title={t("consentState.unavailable")} onRetry={consent.reload} testID={`privacy-consent-${learnerId}`} />;
  }
  const { active, thirdPartyAi } = consent.data;
  const disabled = changing || busy !== null;
  const actionLabel = t(active ? "revoke" : "grant");
  const aiLabel = t(thirdPartyAi ? "aiProcessingRevoke" : "aiProcessingAllow");
  return <View accessibilityLiveRegion="polite" testID={`privacy-consent-${learnerId}`}>
    <View style={s.actionRow}>
      <Text style={s.rowSub}>{t(active ? "consentState.active" : "consentState.notGiven")}</Text>
      <Text style={s.rowSub}>{t(thirdPartyAi ? "consentState.aiOn" : "consentState.aiOff")}</Text>
    </View>
    <View style={s.actionRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${actionLabel}: ${name}`} disabled={disabled}
        onPress={() => void change(active ? onRevoke : onGrant)} style={[s.smallBtn, active ? s.smallBtnGhost : s.smallBtnPrimary]}>
        <Text style={active ? s.smallBtnGhostText : s.smallBtnPrimaryText}>{actionLabel}</Text>
      </Pressable>
      {activationV2Enabled() && active ? <Pressable accessibilityRole="button" accessibilityLabel={`${aiLabel}: ${name}`}
        accessibilityHint={t("aiProcessingHint")} disabled={disabled}
        onPress={() => void change(() => onAiProcessing(!thirdPartyAi))} style={[s.smallBtn, s.smallBtnGhost]}
        testID={`privacy-ai-${thirdPartyAi ? "revoke" : "allow"}-${learnerId}`}>
        <Text style={s.smallBtnGhostText}>{aiLabel}</Text>
      </Pressable> : null}
    </View>
  </View>;
}

function ConsentResult({ title, testID, onRetry }: { title: string; testID: string; onRetry?: () => void }) {
  const t = useTranslations("parent.messages.states");
  return <View testID={testID} accessibilityLiveRegion="polite">
    <Text style={s.rowSub}>{title}</Text>
    {onRetry ? <Pressable accessibilityRole="button" accessibilityLabel={t("retry")} onPress={onRetry} style={[s.smallBtn, s.smallBtnGhost]}>
      <Text style={s.smallBtnGhostText}>{t("retry")}</Text>
    </Pressable> : null}
  </View>;
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  grid: { gap: 12 },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  section: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink, marginBottom: 8 },
  body: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  rowTitle: { color: C.ink, fontWeight: "800", fontSize: 13.5 },
  rowSub: { color: C.muted, fontSize: 12.2, marginTop: 2, lineHeight: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  processor: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 12 },
  learnerRow: { gap: 10, paddingVertical: 10 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  smallBtn: { minHeight: TARGET.min, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, justifyContent: "center" },
  smallBtnGhost: { borderColor: C.border, backgroundColor: C.card },
  smallBtnGhostText: { color: C.ink, fontWeight: "800", fontSize: 12 },
  smallBtnPrimary: { borderColor: C.primary, backgroundColor: C.primary },
  smallBtnPrimaryText: { color: C.white, fontWeight: "800", fontSize: 12 },
  smallBtnDanger: { borderColor: C.dangerInk, backgroundColor: C.dangerInk },
  feedback: { marginTop: 10, color: C.teal, fontWeight: "700", fontSize: 12.5 },
});
