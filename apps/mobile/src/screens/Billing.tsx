import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type {
  BillingState, BillingPlan, PlanId, Learner,
  LearnerPlanInfo, LearnerUsageInfo, LearnerSubjectsInfo,
} from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { GradientButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/**
 * Parent billing & plans — REAL: current subscription (getBilling), the plan catalog (listPlans),
 * and a real plan switch (changePlan → refetch). Tenant comes from the signed-in user.
 *
 * Also hosts the per-learner "Manage learning plan" surface (web
 * /parent/billing/upgrade → LearnerPlanManager parity): the learner's plan
 * (getLearnerPlan), Free weekly usage (getLearnerUsage), and the Pro
 * additional-subject picker (getLearnerSubjects / setLearnerSubjects). The
 * server is authoritative for the selectable-subject limit and for every
 * write — rejections (limit exceeded, not on Pro, invalid subject) surface
 * verbatim instead of being masked by a fake success.
 */
export function Billing({ tablet }: { tablet?: boolean }) {
  const { currentUser, setScreen } = useApp();
  const tid = currentUser?.tenantId ?? "family";
  const plansR = useData<BillingPlan[]>(() => api.listPlans(), [], []);
  const subR = useData<BillingState | undefined>(() => api.getBilling(tid), [tid], undefined as never);

  const [selected, setSelected] = React.useState<PlanId | null>(null);
  const [switching, setSwitching] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = (t: string) => {
    setBanner(t);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2600);
  };
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);

  const plans = plansR.data ?? [];
  const activePlan = subR.data?.plan ?? null;
  const chosen = selected ?? activePlan;
  const planName = (id?: PlanId | null) => plans.find((p) => p.id === id)?.name ?? id ?? "—";

  // Mirrors the web's honest plan actions (SettingsView): a LIVE subscription
  // switches Pro⇄Premium via the real plan-change endpoint, which requires the
  // parent's EXPLICIT price consent (termsAccepted) — the confirm step below.
  // Free/enterprise moves are cancel / contact-sales flows, not this switch.
  const [confirming, setConfirming] = React.useState(false);
  const switchable = (id: PlanId | null | undefined): id is "pro" | "premium" =>
    id === "pro" || id === "premium";

  const apply = async () => {
    if (!chosen || switching) return;
    if (chosen === activePlan) { flash(`You're already on the ${planName(chosen)} plan.`); return; }
    if (!switchable(chosen)) {
      flash("Manage Free or Enterprise moves from your plan settings on the web.");
      return;
    }
    if (!confirming) { setConfirming(true); return; }
    setSwitching(true);
    // termsAccepted: the parent tapped the explicit price-consent confirm step.
    const res = await api.changePlan(tid, chosen, true);
    setSwitching(false);
    setConfirming(false);
    if (res.status === "error") { flash(`Couldn't switch plans — try again.`); return; }
    flash(`Switched to the ${planName(chosen)} plan.`);
    subR.reload();
  };

  // ---- Per-learner plan management (web /parent/billing/upgrade parity) ----
  // The web page receives the learner from the deep-link URL; the phone has no
  // URL routing, so the section carries its own learner picker (the same
  // structural picker every guardian screen uses — see ALLOW_API_DIVERGENCE).
  const parentId = currentUser?.userId ?? "sarah";
  const learnersR = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const learnerList = learnersR.data ?? [];
  const [learnerSel, setLearnerSel] = React.useState<string | null>(null);
  const learner = learnerList.find((l) => l.id === learnerSel) ?? learnerList[0];

  const learnerPlanR = useData<LearnerPlanInfo | undefined>(
    () => (learner ? api.getLearnerPlan(learner.id) : present<LearnerPlanInfo | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const usageR = useData<LearnerUsageInfo | undefined>(
    () => (learner ? api.getLearnerUsage(learner.id) : present<LearnerUsageInfo | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const subjectsR = useData<LearnerSubjectsInfo | undefined>(
    () => (learner ? api.getLearnerSubjects(learner.id) : present<LearnerSubjectsInfo | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );

  // Server-confirmed subject save, held HERE (not in the picker) so the
  // confirmation survives the picker's unmount/remount while subjectsR
  // reloads after a save. Keyed by learner id; cleared when the selection is
  // touched again or another learner is picked.
  const [subjectsSavedFor, setSubjectsSavedFor] = React.useState<string | null>(null);

  const lp = learnerPlanR.status === "success" ? learnerPlanR.data : undefined;
  const usage = usageR.status === "success" ? usageR.data : undefined;
  const limitMins = usage?.weeklyLimitSeconds != null ? Math.round(usage.weeklyLimitSeconds / 60) : null;
  const usedMins = usage ? Math.round(usage.usedSeconds / 60) : 0;
  const usagePct = limitMins ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;
  const periodEnd = lp?.currentPeriodEnd ? new Date(lp.currentPeriodEnd).toDateString() : null;

  return (
    <View>
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>Settings</Text>
      </Pressable>

      <Text style={s.title}>Billing & Plan</Text>
      <Text style={s.sub}>Manage your family's subscription.</Text>

      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner}</Text></View> : null}

      <DataState<BillingState | undefined> r={subR} isEmpty={(d) => !d}>
        {(state) => (
          <View style={s.current}>
            <View style={{ flex: 1 }}>
              <View style={s.curRow}>
                <Text style={s.curName}>{planName(state!.plan)} Plan</Text>
                <View style={s.activePill}><Text style={s.activeText}>{state!.status === "active" ? "Active" : state!.status.replace(/_/g, " ")}</Text></View>
              </View>
              <Text style={s.curMeta}>
                Renews {new Date(state!.renewsAt).toDateString()}
                {state!.paymentMethod ? ` · ${state!.paymentMethod.brand} ····${state!.paymentMethod.last4}` : ""}
              </Text>
            </View>
          </View>
        )}
      </DataState>

      <Text style={s.section}>Choose a plan</Text>
      <DataState<BillingPlan[]> r={plansR} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={[s.plans, tablet && { flexDirection: "row" }]}>
            {list.map((p) => {
              const isChosen = chosen === p.id;
              return (
                <Pressable key={p.id} onPress={() => { setSelected(p.id); setConfirming(false); }} accessibilityRole="button" style={[s.plan, tablet && { flex: 1 }, isChosen && s.planActive]}>
                  <View style={s.planHead}>
                    <Text style={s.planName}>{p.name}</Text>
                    <View style={[s.radio, isChosen && s.radioOn]}>{isChosen ? <Icon name="check" size={12} color="#fff" strokeWidth={2.8} /> : null}</View>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, marginTop: 4 }}>
                    <Text style={s.price}>${p.pricePerMonth}</Text>
                    <Text style={s.cadence}>{p.pricePerMonth > 0 ? "/mo" : ""}</Text>
                  </View>
                  {p.current ? <Text style={s.currentTag}>Current plan</Text> : null}
                  <View style={{ marginTop: 10, gap: 6 }}>
                    {p.features.map((f) => (
                      <View key={f} style={s.featRow}><Icon name="check" size={13} color={C.teal} strokeWidth={2.6} /><Text style={s.featText}>{f}</Text></View>
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </DataState>

      <View style={{ marginTop: 18 }}>
        <GradientButton
          label={
            switching
              ? "Switching…"
              : confirming && chosen && switchable(chosen)
                ? `Confirm — I accept the ${planName(chosen)} price`
                : chosen && chosen !== activePlan
                  ? `Switch to ${planName(chosen)}`
                  : `Keep ${planName(activePlan)} Plan`
          }
          onPress={apply}
        />
      </View>

      {/* ---- Manage learning plan (per learner) — web upgrade-page parity ---- */}
      <Text style={s.section}>Manage learning plan</Text>
      <Text style={s.sectionSub}>Review each learner's plan, included subjects, and weekly time.</Text>

      {learnerList.length > 1 ? (
        <View style={s.learnerChips}>
          {learnerList.map((l) => {
            const on = learner?.id === l.id;
            return (
              <Pressable
                key={l.id}
                onPress={() => setLearnerSel(l.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[s.learnerChip, on && s.learnerChipOn]}
              >
                <Text style={[s.learnerChipText, on && s.learnerChipTextOn]}>{l.firstName}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <DataState<LearnerPlanInfo | undefined> r={learnerPlanR} isEmpty={(d) => !d}>
        {(p) => (
          <View style={s.learnerCard}>
            <View style={s.learnerCardHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.learnerCardKicker}>{learner ? `${learner.firstName}'s plan` : "Current plan"}</Text>
                <Text style={s.learnerCardName}>{p!.displayName}</Text>
                <Text style={s.learnerCardPrice}>{p!.priceLabel}</Text>
              </View>
              <View style={s.statusPill}>
                <Text style={s.statusPillText}>{p!.status === "trialing" ? "Trial" : p!.status.replace(/_/g, " ")}</Text>
              </View>
            </View>
            {p!.status === "trialing" ? (
              <Text style={s.trialNote}>Trial — ends {periodEnd ?? "at the end of the trial period"}. You won't be charged before then.</Text>
            ) : null}
            {p!.cancelAtPeriodEnd ? (
              <Text style={s.cancelNote}>Won't renew after {periodEnd ?? "the current period"}.</Text>
            ) : null}
            {p!.sponsorshipType === "enterprise" ? (
              <Text style={s.orgNote}>This learner is sponsored by an organization. Contact your school or district administrator to change access.</Text>
            ) : null}
          </View>
        )}
      </DataState>

      {/* Free-plan weekly learning-time meter — rendered only when the server
          says usage is metered (web TutorTimeCard parity). */}
      {usage?.usageLimited && limitMins != null ? (
        <View style={s.usageCard}>
          <View style={s.usageRow}>
            <Text style={s.usageTitle}>This week's learning time</Text>
            <Text style={s.usageCount}>{usedMins} / {limitMins} min</Text>
          </View>
          <View style={s.usageTrack}>
            <View style={[s.usageFill, { width: `${usagePct}%` }]} />
          </View>
          {usage.resetsAt ? <Text style={s.usageResets}>Resets {new Date(usage.resetsAt).toLocaleDateString()}</Text> : null}
        </View>
      ) : null}
      {/* Weekly usage metering lives in billing-svc; without it the rest of this
          surface still renders real plan state — say so instead of erroring. */}
      {usageR.status === "error" ? (
        <View style={s.usageCard}>
          <Text style={s.usageUnavailable}>Weekly usage tracking isn't available right now. The plan and subjects here are up to date.</Text>
        </View>
      ) : null}

      {/* Pro additional-subject picker. Rendered exactly when the server says the
          learner is on Pro — the same gate the web page applies. */}
      {lp?.planId === "pro" && subjectsR.status === "success" && subjectsR.data && learner ? (
        <ProSubjectPicker
          learnerId={learner.id}
          data={subjectsR.data}
          onDirty={() => setSubjectsSavedFor(null)}
          onSaved={() => { setSubjectsSavedFor(learner.id); subjectsR.reload(); }}
        />
      ) : null}
      {/* Server-confirmed save banner — only rendered after setLearnerSubjects
          returned the server's success envelope for THIS learner. */}
      {lp?.planId === "pro" && learner && subjectsSavedFor === learner.id ? (
        <View style={s.savedRow} accessibilityLiveRegion="polite">
          <Icon name="check" size={13} color={C.teal} strokeWidth={2.6} />
          <Text style={s.savedText}>Subjects saved — your choices are active.</Text>
        </View>
      ) : null}

      <View style={s.note}>
        <Icon name="lock" size={13} color={C.muted} />
        <Text style={s.noteText}>Secure billing · cancel anytime · account & billing stay with the parent.</Text>
      </View>
    </View>
  );
}

/**
 * Pro additional-subject picker (web ProSubjectPicker parity). The chip states
 * are UX hints only — `selectableSubjectLimit` and `eligibleSubjects` come from
 * the server, and the save is claimed ONLY after api.setLearnerSubjects
 * confirms the write (onSaved is invoked exclusively on the server's success
 * envelope; the caller renders the confirmation). A rejection (limit, non-Pro
 * plan, invalid subject) renders the server's own message.
 */
function ProSubjectPicker({
  learnerId,
  data,
  onDirty,
  onSaved,
}: {
  learnerId: string;
  data: LearnerSubjectsInfo;
  /** The pending selection was touched — any previous saved confirmation is stale. */
  onDirty: () => void;
  /** The server confirmed the write — the caller reloads + confirms. */
  onSaved: () => void;
}) {
  const initial = data.selectedSubjects.map((sub) => sub.id);
  const initialKey = initial.slice().sort().join(",");
  const [pending, setPending] = React.useState<string[]>(initial);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  React.useEffect(() => {
    // re-init when the saved selection (or the learner) changes
    setPending(data.selectedSubjects.map((sub) => sub.id));
    setSaveError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey, learnerId]);

  const limit = data.selectableSubjectLimit; // server-authoritative
  const chosen = new Set(pending);
  const changed = [...chosen].sort().join(",") !== initialKey;

  function toggle(id: string) {
    onDirty();
    setPending((prev) => {
      const cur = new Set(prev);
      if (cur.has(id)) cur.delete(id);
      else if (cur.size < limit) cur.add(id); // UX hint only — the server re-checks on save
      return [...cur];
    });
  }

  async function save() {
    if (saving || !changed) return;
    setSaving(true);
    setSaveError(null);
    const res = await api.setLearnerSubjects(learnerId, pending);
    setSaving(false);
    if (res.status === "success") {
      // Only claim saved once the server confirmed the write.
      onSaved();
      return;
    }
    // Fail LOUD: surface the server's rejection (400/403/409/503) instead of
    // silently reloading as if the selection had been applied.
    setSaveError(res.error?.message ?? "Your subject selection couldn't be saved. Please try again.");
  }

  return (
    <View style={s.subjectsCard}>
      <View style={s.subjectsHead}>
        <Text style={s.subjectsTitle}>Additional subjects (Pro)</Text>
        <Text style={s.subjectsCount}>{chosen.size} / {limit} chosen</Text>
      </View>
      <Text style={s.subjectsSub}>
        Choose up to {limit} subjects for this learner. Speech and Social-Emotional are Premium-only.
      </Text>
      <View style={s.subjectChips}>
        {data.eligibleSubjects.map((sub) => {
          const on = chosen.has(sub.id);
          const atLimit = !on && chosen.size >= limit;
          return (
            <Pressable
              key={sub.id}
              onPress={() => toggle(sub.id)}
              disabled={atLimit}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: atLimit }}
              style={[s.subjectChip, on && s.subjectChipOn, atLimit && s.subjectChipDim]}
            >
              <Text style={[s.subjectChipText, on && s.subjectChipTextOn, atLimit && s.subjectChipTextDim]}>{sub.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.subjectsActions}>
        <Pressable
          onPress={save}
          disabled={!changed || saving}
          accessibilityRole="button"
          accessibilityState={{ disabled: !changed || saving }}
          style={[s.saveBtn, (!changed || saving) && s.saveBtnDim]}
        >
          <Text style={s.saveBtnText}>{saving ? "Saving…" : "Save subjects"}</Text>
        </Pressable>
        {changed ? <Text style={s.unsavedHint}>Unsaved changes</Text> : null}
      </View>
      {saveError ? (
        <Text style={s.saveError} accessibilityLiveRegion="polite" accessibilityRole="alert">{saveError}</Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.body },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  current: { flexDirection: "row", alignItems: "center", backgroundColor: C.primary, borderRadius: RADIUS.card, padding: 18, ...shadow(4) },
  curRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  curName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: "#fff" },
  activePill: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 3 },
  activeText: { color: "#fff", fontWeight: "800", fontSize: 11, textTransform: "capitalize" },
  curMeta: { fontSize: 12.5, color: "rgba(255,255,255,0.85)", marginTop: 4, fontWeight: "600" },
  section: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginTop: 20, marginBottom: 10 },
  sectionSub: { fontSize: 13, color: C.muted, marginTop: -6, marginBottom: 12, fontFamily: FONT.body },
  plans: { gap: 12 },
  plan: { backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  planActive: { borderColor: C.primary, backgroundColor: C.primaryWash },
  planHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  planName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 17, color: C.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  radioOn: { backgroundColor: C.primary, borderColor: C.primary },
  price: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.ink },
  cadence: { fontSize: 13, color: C.muted, fontWeight: "700", marginBottom: 5 },
  currentTag: { fontSize: 11.5, fontWeight: "800", color: C.teal, marginTop: 6 },
  featRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  featText: { fontSize: 13, color: C.ink2, fontWeight: "600" },
  note: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, justifyContent: "center" },
  noteText: { fontSize: 12, color: C.muted, fontWeight: "600" },

  // ---- per-learner plan management ----
  learnerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  learnerChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 7 },
  learnerChipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  learnerChipText: { fontWeight: "800", fontSize: 13, color: C.ink2 },
  learnerChipTextOn: { color: C.primary },
  learnerCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  learnerCardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  learnerCardKicker: { fontSize: 11, fontWeight: "800", color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  learnerCardName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, marginTop: 2 },
  learnerCardPrice: { fontSize: 12.5, color: C.muted, marginTop: 2, fontWeight: "600" },
  statusPill: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 4 },
  statusPillText: { color: C.primary, fontWeight: "800", fontSize: 11.5, textTransform: "capitalize" },
  trialNote: { marginTop: 10, fontSize: 12.5, fontWeight: "700", color: "#0369A1" },
  cancelNote: { marginTop: 10, fontSize: 12.5, fontWeight: "700", color: "#B45309" },
  orgNote: { marginTop: 10, fontSize: 12.5, color: C.muted, fontWeight: "600", lineHeight: 18 },
  usageCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 12, ...shadow(2) },
  usageRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  usageTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink },
  usageCount: { fontSize: 12.5, color: C.muted, fontWeight: "700" },
  usageTrack: { height: 10, borderRadius: RADIUS.pill, backgroundColor: C.primaryWash2, overflow: "hidden" },
  usageFill: { height: "100%", borderRadius: RADIUS.pill, backgroundColor: C.primary },
  usageResets: { marginTop: 8, fontSize: 11.5, color: C.muted, fontWeight: "600" },
  usageUnavailable: { fontSize: 12.5, color: C.muted, fontWeight: "600", lineHeight: 18 },

  // ---- Pro subject picker ----
  subjectsCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 12, ...shadow(2) },
  subjectsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  subjectsTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15.5, color: C.ink },
  subjectsCount: { fontSize: 12, fontWeight: "800", color: C.muted },
  subjectsSub: { fontSize: 12.5, color: C.muted, marginBottom: 12, lineHeight: 18, fontFamily: FONT.body },
  subjectChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  subjectChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 7 },
  subjectChipOn: { borderColor: C.primary, backgroundColor: C.primary },
  subjectChipDim: { opacity: 0.55, backgroundColor: C.slateBorderSoft },
  subjectChipText: { fontWeight: "800", fontSize: 12.5, color: C.ink2 },
  subjectChipTextOn: { color: "#fff" },
  subjectChipTextDim: { color: C.muted },
  subjectsActions: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  saveBtn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, paddingVertical: 11 },
  saveBtnDim: { opacity: 0.45 },
  saveBtnText: { color: "#fff", fontWeight: "800", fontSize: 13.5 },
  unsavedHint: { fontSize: 12, color: C.muted, fontWeight: "700" },
  savedRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 10, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10 },
  savedText: { color: C.teal, fontWeight: "800", fontSize: 12.5, flex: 1 },
  saveError: { marginTop: 12, color: "#DC2626", fontWeight: "800", fontSize: 12.5 },
});
