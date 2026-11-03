import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, TARGET, useSizeClass } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { activationV2Enabled } from "@mobile/features/activation-v2/flag";
import { ParentPressable as Pressable, ParentPage, ParentResultPanel, resultState, ParentCard, StatusPill, ListGroup, ListGroupRow } from "@mobile/components/mobile-parent";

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
  const sizeClass = useSizeClass();
  const wide = tablet ?? sizeClass !== "compact";
  const list = learners.status === "success" ? learners.data ?? [] : [];
  const learnersState = resultState(learners, { isEmpty: (data) => !data || data.length === 0 });
  const sessionsState = resultState(sessions, { isEmpty: (data) => !data || data.length === 0 });
  const learnerPanelKind = learnersState.kind;
  const sessionPanelKind = sessionsState.kind;
  const [busy, setBusy] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const run = async (label: string, fn: () => Promise<{ status: string }>) => {
    setBusy(label); setFeedback(null);
    const r = await fn();
    setBusy(null);
    setFeedback(r.status === "success" ? label : tc("states.errorTitle"));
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
    <ParentPage
      title={t("title")}
      subtitle={t("subtitle")}
      connection={learnersState.connection ?? sessionsState.connection}
    >
      <View>
      <View style={[s.grid, wide && { flexDirection: "row" }]}>
        <ParentCard style={wide ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.consentTitle")}</Text>
          <Text style={s.body}>{t("cards.consentBody")}</Text>
        </ParentCard>
        <ParentCard style={wide ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.exportTitle")}</Text>
          <Text style={s.body}>{t("cards.exportBody")}</Text>
        </ParentCard>
        <ParentCard style={wide ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.deleteTitle")}</Text>
          <Text style={s.body}>{t("cards.deleteBody")}</Text>
          {/* The REAL deletion flow (account-wide request, cancellable, 30-day
              SLA) lives on Settings — route there instead of a broken
              per-learner erase (admin-gated server-side). */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={td("openSettings")}
            onPress={() => setScreen("settings")}
            style={({ pressed }) => [
              {
                marginTop: 10,
                alignSelf: "flex-start",
                minHeight: TARGET.min,
                borderWidth: 2,
                borderColor: C.dangerInk,
                borderRadius: 8,
                paddingHorizontal: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: C.card,
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={{ fontFamily: FONT.bodyBold, fontSize: 14, color: C.dangerInk }}>{td("openSettings")}</Text>
          </Pressable>
        </ParentCard>
      </View>
      <ParentCard style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("title")}</Text>
        {learnerPanelKind && learnerPanelKind !== "empty" ? (
          <ParentResultPanel
            kind={learnerPanelKind}
            onRetry={learnersState.onRetry}
          />
        ) : list.length === 0 ? (
          <Text style={s.body}>{t("noLearners")}</Text>
        ) : (
          learners.data?.map((l, index) => {
            const name = `${l.firstName}${l.lastName ? ` ${l.lastName}` : ""}`;
            return (
              <View key={l.id} style={[s.learnerRow, index < list.length - 1 && s.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{name}</Text>
                </View>
                <View style={s.actionRow}>
                  <Pressable accessibilityRole="button" disabled={busy === `revoke:${l.id}`} onPress={() => void onRevoke(l.id)} style={[s.smallBtn, s.smallBtnGhost]}>
                    <Text style={s.smallBtnGhostText}>{t("revoke")}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={busy === `grant:${l.id}`} onPress={() => void onGrant(l.id)} style={[s.smallBtn, s.smallBtnPrimary]}>
                    <Text style={s.smallBtnPrimaryText}>{t("grant")}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={busy === `export:${l.id}`} onPress={() => void onExport(l.id)} style={[s.smallBtn, s.smallBtnPrimary]}>
                    <Text style={s.smallBtnPrimaryText}>{busy === `export:${l.id}` ? t("exporting") : t("exportNow")}</Text>
                  </Pressable>
                </View>
                {activationV2Enabled() ? (
                  <View style={s.actionRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityHint={t("aiProcessingHint")}
                      disabled={busy === `ai:${l.id}`}
                      onPress={() => void onAiProcessing(l.id, false)}
                      style={[s.smallBtn, s.smallBtnGhost]}
                      testID={`privacy-ai-revoke-${l.id}`}
                    >
                      <Text style={s.smallBtnGhostText}>{t("aiProcessingRevoke")}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityHint={t("aiProcessingHint")}
                      disabled={busy === `ai:${l.id}`}
                      onPress={() => void onAiProcessing(l.id, true)}
                      style={[s.smallBtn, s.smallBtnGhost]}
                      testID={`privacy-ai-allow-${l.id}`}
                    >
                      <Text style={s.smallBtnGhostText}>{t("aiProcessingAllow")}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
        {feedback ? <Text style={s.feedback} accessibilityLiveRegion="polite">{feedback}</Text> : null}
      </ParentCard>
      {sessionPanelKind && sessionPanelKind !== "empty" ? (
        <ParentCard style={{ marginTop: 14 }}>
          <Text style={s.section}>{t("activeSessions")}</Text>
          <ParentResultPanel kind={sessionPanelKind} onRetry={sessionsState.onRetry} />
        </ParentCard>
      ) : sessions.status === "success" && sessions.data?.length ? (
        <ParentCard style={{ marginTop: 14 }}>
          <Text style={s.section}>{t("activeSessions")}</Text>
          {sessions.data?.map((sess, index) => (
            <View key={sess.id} style={[s.row, index < (sessions.data?.length ?? 0) - 1 && s.divider]}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{sess.current ? t("thisDevice") : sess.id}</Text>
                <Text style={s.rowSub}>{new Date(sess.createdAt).toLocaleString()}</Text>
              </View>
              {sess.current ? <StatusPill label={t("active")} tone="ok" /> : null}
            </View>
          ))}
        </ParentCard>
      ) : null}
      <ParentCard style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("policiesTitle")}</Text>
        {policies.map((policy, index) => (
          <View key={policy.name} style={[s.row, index < policies.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>{policy.name}</Text>
              <Text style={s.rowSub}>{policy.desc}</Text>
            </View>
            <StatusPill label={policy.version} tone="info" />
          </View>
        ))}
      </ParentCard>
      <ParentCard style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("subprocessorsTitle")}</Text>
        <Text style={s.body}>{t("subprocessorsBody")}</Text>
        <ListGroup>
          {subprocessors.map((processor) => (
            <ListGroupRow
              key={processor.name}
              title={processor.name}
              meta={processor.desc}
              trailing={<StatusPill label={t("active")} tone="ok" />}
            />
          ))}
        </ListGroup>
      </ParentCard>
      </View>
    </ParentPage>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading,  fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: 14, lineHeight: 19 },
  grid: { gap: 12 },
  cardTitle: { fontFamily: FONT.headingMd,  fontSize: 16, color: C.ink },
  section: { fontFamily: FONT.headingMd,  fontSize: 16, color: C.ink, marginBottom: 8 },
  body: { color: C.muted, fontSize: 12, lineHeight: 19, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  rowTitle: { color: C.ink, fontFamily: FONT.adultExtraBold, fontSize: 14 },
  rowSub: { color: C.muted, fontSize: 12, marginTop: 2, lineHeight: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  learnerRow: { gap: 10, paddingVertical: 10 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  smallBtn: { minHeight: TARGET.min, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, justifyContent: "center" },
  smallBtnGhost: { borderColor: C.border, backgroundColor: C.card },
  smallBtnGhostText: { color: C.ink, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  smallBtnPrimary: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  smallBtnPrimaryText: { color: C.actionFg, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  feedback: { marginTop: 10, color: C.teal, fontFamily: FONT.adultBold, fontSize: 12 },
});
