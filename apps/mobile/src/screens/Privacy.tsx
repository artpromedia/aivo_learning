import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Card, Tag } from "@mobile/components/ui";

type Policy = { name: string; desc: string; version: string };
type Subprocessor = { name: string; desc: string };
type AccountSession = { id: string; createdAt: string; expiresAt: string; current?: boolean };

/**
 * Privacy hub — mirrors the web /parent/privacy view: per-learner COPPA consent,
 * FERPA data export, and FERPA right-to-be-forgotten request. Wired to the same
 * shared api client (api.grantConsent/revokeConsent, api.exportLearnerData,
 * api.eraseLearnerData) the web sub-pages use; policy + sub-processor blocks
 * stay editorial (i18n) because they are static legal text, not learner data.
 */
export function Privacy({ tablet }: { tablet?: boolean }) {
  const {  } = useApp();
  const t = useTranslations("parent.privacy");
  const tc = useTranslations("common");
  const parentId = useSessionUserId();
  const learners = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  // Active sessions for the signed-in account drive the "where you're signed in"
  // panel — part of the privacy/security hub (mirrors apps/web account/sessions UI).
  const sessions = useData<AccountSession[]>(() => api.listAccountSessions(), [], []);
  const policies = t.raw<Policy[]>("policies") ?? [];
  const subprocessors = t.raw<Subprocessor[]>("subprocessors") ?? [];
  const list = learners.data ?? [];
  const [busy, setBusy] = React.useState<string | null>(null);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const run = async (label: string, fn: () => Promise<{ status: string }>) => {
    setBusy(label); setFeedback(null);
    const r = await fn();
    setBusy(null);
    setFeedback(r.status === "success" ? label : tc("states.errorTitle"));
  };
  const onGrant = (id: string) => run(`grant:${id}`, () => api.grantConsent(id, parentId, "signed_form"));
  const onRevoke = (id: string) => run(`revoke:${id}`, () => api.revokeConsent(id));
  const onExport = (id: string) => run(`export:${id}`, () => api.exportLearnerData(id));
  const onErase = (id: string) => { setConfirmId(null); return run(`erase:${id}`, () => api.eraseLearnerData(id)); };

  return (
    <View>
      <Text style={[s.title, tablet && { fontSize: 27 }]}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>
      <View style={[s.grid, tablet && { flexDirection: "row" }]}>
        <Card style={tablet ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.consentTitle")}</Text>
          <Text style={s.body}>{t("cards.consentBody")}</Text>
          <Tag label={String(list.length)} tone="info" />
        </Card>
        <Card style={tablet ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.exportTitle")}</Text>
          <Text style={s.body}>{t("cards.exportBody")}</Text>
        </Card>
        <Card style={tablet ? { flex: 1 } : undefined}>
          <Text style={s.cardTitle}>{t("cards.deleteTitle")}</Text>
          <Text style={s.body}>{t("cards.deleteBody")}</Text>
        </Card>
      </View>
      <Card style={{ marginTop: 14 }}>
        <Text style={s.section}>{t("title")}</Text>
        {list.length === 0 ? (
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
                  {confirmId === l.id ? (
                    <>
                      <Pressable accessibilityRole="button" onPress={() => setConfirmId(null)} style={[s.smallBtn, s.smallBtnGhost]}>
                        <Text style={s.smallBtnGhostText}>{t("cancel")}</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" disabled={busy === `erase:${l.id}`} onPress={() => void onErase(l.id)} style={[s.smallBtn, s.smallBtnDanger]}>
                        <Text style={s.smallBtnPrimaryText}>{busy === `erase:${l.id}` ? t("deleting") : t("confirmDelete")}</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable accessibilityRole="button" onPress={() => setConfirmId(l.id)} style={[s.smallBtn, s.smallBtnDanger]}>
                      <Text style={s.smallBtnPrimaryText}>{t("deleteData")}</Text>
                    </Pressable>
                  )}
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
  smallBtn: { borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
  smallBtnGhost: { borderColor: C.border, backgroundColor: "#fff" },
  smallBtnGhostText: { color: C.ink, fontWeight: "800", fontSize: 12 },
  smallBtnPrimary: { borderColor: C.primary, backgroundColor: C.primary },
  smallBtnPrimaryText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  smallBtnDanger: { borderColor: C.dangerInk, backgroundColor: C.dangerInk },
  feedback: { marginTop: 10, color: C.teal, fontWeight: "700", fontSize: 12.5 },
});
