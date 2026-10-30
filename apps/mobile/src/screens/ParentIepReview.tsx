import * as React from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { LivingIEP, Learner, Result } from "@mobile/shared";
import type { IepApprovalState, IepRecommendationRecord } from "@/lib/api";
import { useApp, useLearnerApiId, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { Loading, ErrorState, EmptyState } from "@mobile/components/StateKit";
import { Avatar, Card, Tag, GradientButton, OutlineButton } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { getCanonicalFamilyOverview, type CanonicalFamilyOverview } from "@mobile/lib/api/iepCanonical";
import { iepCanonicalCache } from "@mobile/lib/offline";
import { ParentIepReviewCanonical } from "@mobile/screens/ParentIepReviewCanonical";

/**
 * Parent IEP review (ADR 0010 / AivoIEPMobile parent phone) — plain-language
 * review with the "where we are" tracker, PARENT-ONLY consent + typed-name
 * signature on the parent's OWN rows (the server enforces own-signature and
 * consent authority; foreign rows render status only), a blocking
 * request-a-change path, and the recommendation consent leg. Every decision is
 * a real server call; nothing here fakes progress.
 */

type TeamState = { profileId: string; lifecycleState: string; currentVersionId: string; approval: IepApprovalState | null };

const STAGE_OF: Record<string, 1 | 2 | 3 | 4> = {
  evidence_collecting: 1, ready_for_generation: 1, generating: 1, generation_failed: 1,
  draft: 2,
  team_review: 3, changes_requested: 3, approval_pending: 3, signature_pending: 3, approved: 3,
  active: 4, amendment_proposed: 4, amendment_review: 4, superseded: 4, archived: 4,
};

export function ParentIepReview() {
  const t = useTranslations("iep.parentReview");
  const tl = useTranslations("iep.lifecycle");
  const tc = useTranslations("mobile");
  const { detail, setDetail, setActiveLearnerId } = useApp();
  const activeLearnerId = useLearnerApiId();
  // Fail closed: an empty id must never reach listLearnersForParent (it would
  // ask the server for "the roster of nobody") and must never be compared
  // against team member ids, where "" could match a malformed row and expose
  // another guardian's consent/signature actions as the parent's own.
  const parentId = useSessionUserId();
  // Learner in context, else the guardian's ACTIVE learner. IEP review is a
  // learner-scoped PHONE TAB in the parent nav registry, so it is opened with
  // no `detail` on every single tap of that tab; resolving only from `detail`
  // made the tab a roster picker every time, even for a parent with one child.
  // Null (neither set) still falls through to the picker below.
  const learnerId = (detail?.kind === "learner" ? detail.id : null) ?? activeLearnerId;

  const roster = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const iepR = useData<LivingIEP | null>(
    () => (learnerId ? api.getLivingIep(learnerId) : present<LivingIEP | null>(null)),
    [learnerId],
    null,
  );
  const teamR = useData<TeamState | null>(
    () => (learnerId ? (api.getIepTeam(learnerId) as unknown as Promise<Result<TeamState | null>>) : present<TeamState | null>(null)),
    [learnerId],
    null,
  );
  const recosR = useData<IepRecommendationRecord[]>(
    () => (learnerId ? api.listIepRecommendations({ learnerId, status: "open" }) : present<IepRecommendationRecord[]>([])),
    [learnerId],
    [],
  );
  // Canonical-plane gate (flag-gated server-side — see lib/api/iepCanonical.ts).
  // Fired unconditionally alongside the legacy reads above so a flag-OFF
  // tenant's render is byte-identical: this call resolves to an honest
  // IEP_CANONICAL_NOT_ENABLED error for every tenant that hasn't cut over,
  // and the branch below only swaps to the canonical view on a confirmed
  // success with a version.
  const canon = useData<CanonicalFamilyOverview | null>(
    () => (learnerId ? getCanonicalFamilyOverview(learnerId) : present<CanonicalFamilyOverview | null>(null)),
    [learnerId],
    null,
  );
  const canonOffline = canon.status === "error" && canon.error?.code === "SERVICE_UNREACHABLE";
  const [cachedCanon, setCachedCanon] = React.useState<{ payload: CanonicalFamilyOverview; cachedAt: number } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    if (canonOffline && learnerId) {
      void iepCanonicalCache.get<CanonicalFamilyOverview>(learnerId, "family_overview").then((entry) => {
        if (!cancelled) setCachedCanon(entry);
      });
    } else {
      setCachedCanon(null);
    }
    return () => { cancelled = true; };
  }, [canonOffline, learnerId]);
  React.useEffect(() => {
    if (canon.status === "success" && canon.data?.version && learnerId) {
      void iepCanonicalCache.put({ learnerId, kind: "family_overview", payload: canon.data });
    }
  }, [canon.status, canon.data, learnerId]);

  const [banner, setBanner] = React.useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [declineOpen, setDeclineOpen] = React.useState(false);
  const [declineText, setDeclineText] = React.useState("");
  const [signOpen, setSignOpen] = React.useState<string | null>(null); // signerId
  const [typedName, setTypedName] = React.useState("");
  const [changeOpen, setChangeOpen] = React.useState(false);
  const [changeSection, setChangeSection] = React.useState("goals");
  const [changeText, setChangeText] = React.useState("");
  const [decidedRecos, setDecidedRecos] = React.useState<Record<string, string>>({});

  const ok = (text: string) => setBanner({ kind: "ok", text });
  const err = (text?: string) => setBanner({ kind: "error", text: text ?? tc("errors.generic") });

  // No learner selected yet → real roster picker (parents may guard several).
  if (!learnerId) {
    if (roster.status === "loading") return <Loading />;
    if (roster.status === "error") return <ErrorState onRetry={roster.reload} />;
    const learners = roster.data ?? [];
    if (learners.length === 0) return <EmptyState title={t("pickLearner")} body={t("noIep")} />;
    return (
      <View testID="iep-review-root">
        <Text style={s.h1}>{t("pickLearner")}</Text>
        {learners.map((l) => (
          <Pressable
            key={l.id}
            accessibilityRole="button"
            onPress={() => {
              // Record the choice app-wide: picking a learner here is the same
              // decision as picking one on Progress or Sessions, and leaving it
              // local would put this screen back out of step with the rest.
              setActiveLearnerId(l.id);
              setDetail({ kind: "learner", id: l.id, title: `${l.firstName} ${l.lastName}` });
            }}
            style={s.pickRow}
          >
            <Avatar text={`${l.firstName[0] ?? ""}${l.lastName[0] ?? ""}`} bg={C.primary} size={40} />
            <Text style={s.pickName}>{l.firstName} {l.lastName}</Text>
          </Pressable>
        ))}
      </View>
    );
  }

  if (iepR.status === "loading" || teamR.status === "loading") return <Loading />;
  if (iepR.status === "error") return <ErrorState onRetry={iepR.reload} />;
  const iep = iepR.data;
  const team = teamR.status === "success" ? teamR.data : null;
  if (!iep) {
    // A learner IS resolved here — saying "Choose a learner" over "…for this
    // learner" was two answers to whose screen this is (run 236, E2E-PAR-01).
    const chosen = (roster.data ?? []).find((l) => l.id === learnerId);
    const name = chosen ? `${chosen.firstName} ${chosen.lastName}`.trim() : null;
    return <EmptyState title={name ? t("noIepTitle", { name }) : t("pickLearner")} body={t("noIep")} />;
  }

  // Canonical plane takes over ONLY on a confirmed success with a plan
  // version. Every other canon outcome — still loading, IEP_CANONICAL_NOT_
  // ENABLED, no version yet, or offline with nothing cached — falls
  // straight through to the legacy view below, UNCHANGED: a flag-off
  // family never sees this branch evaluate true.
  if (canon.status === "success" && canon.data?.version) {
    return <View testID="iep-review-root"><ParentIepReviewCanonical learnerId={learnerId} overview={canon.data} reload={canon.reload} /></View>;
  }
  if (canonOffline && cachedCanon) {
    return <View testID="iep-review-root"><ParentIepReviewCanonical learnerId={learnerId} overview={cachedCanon.payload} offline dataAsOfMs={cachedCanon.cachedAt} reload={canon.reload} /></View>;
  }

  const lifecycle = team?.lifecycleState ?? iep.status;
  const stage = STAGE_OF[lifecycle] ?? 3;
  const stageNote =
    stage === 1 ? t("stageNote.pre") : stage === 2 ? t("stageNote.drafted") : lifecycle === "active" ? t("stageNote.active") : t("stageNote.review");
  const versionId = team?.currentVersionId ?? "";
  const myMember = team?.approval?.members.find((m) => m.personId === parentId);
  const consentWindow = lifecycle === "approval_pending" || lifecycle === "signature_pending";
  const canConsent = !!myMember?.canConsent && consentWindow && myMember.consent === "pending";
  const showSign = !!myMember?.signatureRequired && consentWindow && !myMember.signed;
  // The parent's own roster rows: the server enforces own-signature; the UI
  // narrows to unsigned rows matching the parent member's display name (and
  // falls back to all unsigned rows — a wrong pick gets a clear server error).
  const myName = (myMember as { name?: string } | undefined)?.name;
  const unsignedRows = iep.signers.filter((sg) => !sg.signed);
  const ownSigners = myName && unsignedRows.some((sg) => sg.name === myName)
    ? unsignedRows.filter((sg) => sg.name === myName)
    : unsignedRows;

  const decide = async (decision: "consented" | "consent_declined", reason?: string) => {
    if (!versionId || busy) return;
    setBusy(true);
    const res = await api.recordIepDecision(learnerId, { versionId, authority: "consent", decision, reason });
    setBusy(false);
    if (res.status === "success") {
      setDeclineOpen(false);
      ok(decision === "consented" ? t("consentRecorded") : t("declineRecorded"));
      teamR.reload();
    } else err(res.error?.message);
  };

  const sign = async (signerId: string) => {
    if (typedName.trim().length < 3 || busy) return;
    setBusy(true);
    const res = await api.captureIepSignature(learnerId, signerId, typedName.trim());
    setBusy(false);
    if (res.status === "success") {
      setSignOpen(null);
      setTypedName("");
      ok(t("signRecorded"));
      iepR.reload();
      teamR.reload();
    } else err(res.error?.message);
  };

  const requestChange = async () => {
    if (!versionId || !changeText.trim() || busy) return;
    setBusy(true);
    const res = await api.addIepComment(learnerId, {
      versionId,
      sectionKey: changeSection,
      kind: "change_request",
      body: changeText.trim(),
    });
    setBusy(false);
    if (res.status === "success") {
      setChangeOpen(false);
      setChangeText("");
      ok(t("changeRecorded"));
    } else err(res.error?.message);
  };

  const decideReco = async (reco: IepRecommendationRecord, decision: "approve" | "defer" | "reject") => {
    if (busy) return;
    setBusy(true);
    const res = await api.decideIepRecommendation(reco.id, decision);
    setBusy(false);
    if (res.status === "success") {
      setDecidedRecos((m) => ({ ...m, [reco.id]: res.data?.status ?? decision }));
      ok(t("recoDecided"));
    } else err(res.error?.message);
  };

  const consentRecos = (recosR.data ?? []).filter((r) => r.requires?.consent && !decidedRecos[r.id]);

  return (
    <View>
      <View style={s.headRow}>
        <Avatar text={iep.initials} bg={iep.avatarColor} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.h1} numberOfLines={1}>{t("title", { name: iep.learnerName })}</Text>
          <Tag label={tl(lifecycle as never) ?? lifecycle} tone={lifecycle === "active" ? "info" : "warn"} />
        </View>
      </View>

      {banner ? (
        <View style={[s.banner, banner.kind === "error" ? s.bannerErr : null]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, banner.kind === "error" ? s.bannerTextErr : null]} testID={banner.kind === "ok" ? "iep-review-signed" : "iep-transition-error"}>{banner.text}</Text>
        </View>
      ) : null}

      {/* where we are */}
      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>{t("steps")}</Text>
        <View style={s.stepsRow}>
          {[t("step1"), t("step2"), t("step3"), t("step4")].map((label, i) => (
            <View key={label} style={s.step}>
              <View style={[s.stepDot, i + 1 <= stage ? s.stepDotOn : null]}>
                <Text style={[s.stepNum, i + 1 <= stage ? s.stepNumOn : null]}>{i + 1}</Text>
              </View>
              <Text style={s.stepLabel} numberOfLines={2}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={s.body}>{stageNote}</Text>
      </Card>

      {/* plain-language goals */}
      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>{t("goalsTitle")}</Text>
        {iep.goals.map((g) => (
          <View key={g.id} style={s.item}>
            <Text style={s.itemTitle}>{g.domain}</Text>
            <Text style={s.body}>{g.text}</Text>
            <Text style={s.meta}>{t("goalPlain", { baseline: g.baseline || "—", target: g.target || "—", measure: g.measure || "—" })}</Text>
          </View>
        ))}
      </Card>

      {/* supports + services */}
      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>{t("supportsTitle")}</Text>
        {iep.accommodations.filter((a) => a.enabled).map((a) => (
          <Text key={a.id} style={s.body}>• {a.name}{a.detail ? ` — ${a.detail}` : ""}</Text>
        ))}
        {iep.services.length > 0 ? (
          <>
            <Text style={[s.cardHead, { marginTop: 10 }]}>{t("servicesTitle")}</Text>
            {iep.services.map((sv) => (
              <Text key={sv.id} style={s.body}>• {sv.name} — {sv.freq}{sv.setting ? ` · ${sv.setting}` : ""}</Text>
            ))}
          </>
        ) : null}
      </Card>

      {/* consent — parent-only, only while the window is open */}
      {canConsent ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={s.cardHead}>{t("consentTitle")}</Text>
          <Text style={s.body}>{t("consentBody")}</Text>
          <GradientButton testID="iep-review-sign" label={t("consentGive")} onPress={() => decide("consented")} style={{ marginTop: 10 }} />
          <OutlineButton label={t("consentDecline")} onPress={() => setDeclineOpen((v) => !v)} style={{ marginTop: 8 }} />
          {declineOpen ? (
            <View>
              <TextInput
                value={declineText}
                onChangeText={setDeclineText}
                multiline
                placeholder={t("declineReason")}
                placeholderTextColor={C.muted}
                accessibilityLabel={t("declineReason")}
                style={s.input}
              />
              <OutlineButton label={t("consentDecline")} tint={C.pink} onPress={() => decide("consent_declined", declineText.trim())} />
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* signature — own rows only; foreign rows are status-only */}
      {showSign ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={s.cardHead}>{t("signTitle")}</Text>
          {[t("signAffirm1"), t("signAffirm2"), t("signAffirm3")].map((line) => (
            <Text key={line} style={s.body}>• {line}</Text>
          ))}
          <Text style={s.meta}>{t("signOwnOnly")}</Text>
          {ownSigners.map((sg) => (
            <View key={sg.id} style={s.item}>
              <Text style={s.itemTitle}>{sg.name} · {sg.role}</Text>
              {signOpen === sg.id ? (
                <View>
                  <TextInput
                    value={typedName}
                    onChangeText={setTypedName}
                    placeholder={t("signTypedName")}
                    placeholderTextColor={C.muted}
                    accessibilityLabel={t("signTypedName")}
                    style={s.input}
                  />
                  <GradientButton testID="iep-review-sign" label={t("signButton")} onPress={() => { if (typedName.trim().length >= 3 && !busy) void sign(sg.id); }} />
                </View>
              ) : (
                <OutlineButton label={t("signButton")} onPress={() => setSignOpen(sg.id)} />
              )}
            </View>
          ))}
        </Card>
      ) : null}

      {/* AIVO recommendation consent leg */}
      {consentRecos.map((reco) => (
        <Card key={reco.id} style={s.recoCard}>
          <Text style={s.recoEyebrow}>✦ {t("recoTitle")}</Text>
          <Text style={s.itemTitle}>{reco.title}</Text>
          <Text style={s.body}>{reco.rationale}</Text>
          <Text style={s.meta}>{reco.sufficiencyText}</Text>
          <View style={s.rowWrap}>
            <GradientButton label={t("recoApprove")} onPress={() => decideReco(reco, "approve")} style={{ flexGrow: 1 }} />
            <OutlineButton label={t("recoDefer")} onPress={() => decideReco(reco, "defer")} style={{ flexGrow: 1 }} />
            <OutlineButton label={t("recoDecline")} tint={C.pink} onPress={() => decideReco(reco, "reject")} style={{ flexGrow: 1 }} />
          </View>
        </Card>
      ))}

      {/* request a change — blocks activation until resolved */}
      <Card style={{ marginBottom: 14 }}>
        <Text style={s.cardHead}>{t("changeTitle")}</Text>
        <Text style={s.body}>{t("changeBody")}</Text>
        {changeOpen ? (
          <View>
            <View style={s.rowWrap}>
              {["goals", "accommodations", "services", "plaafp"].map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  onPress={() => setChangeSection(key)}
                  style={[s.chip, changeSection === key ? s.chipOn : null]}
                >
                  <Text style={[s.chipText, changeSection === key ? s.chipTextOn : null]}>{key}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={changeText}
              onChangeText={setChangeText}
              multiline
              placeholder={t("changeBody")}
              placeholderTextColor={C.muted}
              accessibilityLabel={t("changeTitle")}
              style={s.input}
            />
            <GradientButton label={t("changeSend")} onPress={() => { if (changeText.trim() && !busy && versionId) void requestChange(); }} />
          </View>
        ) : (
          <OutlineButton label={t("changeTitle")} onPress={() => setChangeOpen(true)} />
        )}
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  h1: { fontFamily: FONT.heading, fontSize: 20, fontWeight: "700", color: C.slateInk },
  headRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  cardHead: { fontFamily: FONT.heading, fontSize: 15, fontWeight: "700", color: C.slateInk, marginBottom: 8 },
  body: { fontSize: 14, lineHeight: 21, color: C.slateInk2, marginBottom: 4 },
  meta: { fontSize: 12.5, color: C.slateMuted, marginTop: 2 },
  item: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border },
  itemTitle: { fontSize: 14, fontWeight: "800", color: C.slateInk, marginBottom: 3 },
  stepsRow: { flexDirection: "row", gap: 8, marginBottom: 10 },
  step: { flex: 1, alignItems: "center" },
  stepDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.primaryWash2, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  stepDotOn: { backgroundColor: C.primary },
  stepNum: { fontSize: 13, fontWeight: "800", color: C.slateMuted },
  stepNumOn: { color: C.white },
  stepLabel: { fontSize: 11, textAlign: "center", color: C.slateMuted },
  banner: { backgroundColor: C.successWash, borderRadius: RADIUS.md, padding: 10, marginBottom: 12 },
  bannerErr: { backgroundColor: C.dangerWashRose },
  bannerText: { color: C.successInkDeepest, fontSize: 13, fontWeight: "700" },
  bannerTextErr: { color: C.dangerInkRoseDeep },
  input: { minHeight: 72, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, marginVertical: 8, color: C.slateInk, fontSize: 14, textAlignVertical: "top" },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.border, minHeight: 44, justifyContent: "center" },
  chipOn: { backgroundColor: C.primaryWash, borderColor: C.primary },
  chipText: { fontSize: 13, fontWeight: "700", color: C.slateInk2 },
  chipTextOn: { color: C.primaryDeep },
  recoCard: { marginBottom: 14, borderWidth: 1.5, borderColor: C.primary, borderStyle: "dashed" },
  recoEyebrow: { fontSize: 11.5, fontWeight: "800", color: C.primaryDeep, marginBottom: 4 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border, minHeight: 56 },
  pickName: { fontSize: 15, fontWeight: "700", color: C.slateInk },
});
