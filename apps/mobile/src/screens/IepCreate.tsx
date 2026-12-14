import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT, SPACE } from "@mobile/theme";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { api } from "@mobile/shared";
import { apiUrl } from "@/lib/api/wire/base";
import type { AuthorableLearner, IepPerson, CreateIepDraftInput } from "@/lib/api";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { Loading, ErrorState, FieldError } from "@mobile/components/StateKit";
import { Avatar, Card, Tag, GradientButton, OutlineButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { IEP_CREATE_DRAFT_KEY } from "@mobile/lib/iepCanonicalCache";
import { saveWizardToCanonical, type ItemIds, type NotSavedHere } from "@mobile/lib/iepCanonicalAuthoring";

type StepId = "learner" | "levels" | "goals" | "accom" | "services" | "staff" | "dates" | "review";
const STEPS: StepId[] = ["learner", "levels", "goals", "accom", "services", "staff", "dates", "review"];
// Catalog labels (iep.create.steps.*): the "dates" step is titled "Review dates"
// (steps.review) and the final step "Review & submit" (steps.submit) — the same
// naming the web wizard's catalog uses.
const STEP_LABEL_KEY: Record<StepId, string> = {
  learner: "steps.learner", levels: "steps.levels", goals: "steps.goals", accom: "steps.accom",
  services: "steps.services", staff: "steps.staff", dates: "steps.review", review: "steps.submit",
};

interface Draft {
  learnerId: string;
  schoolYear: string;
  reviewDate: string;
  reevalDue: string;
  eligibilityPrimary: string;
  eligibilitySecondary: string;
  signLangs: string;
  presentLevels: Array<{ area: string; text: string }>;
  goals: Array<{ domain: string; standard: string; text: string; baseline: string; target: string; measure: string }>;
  accommodations: Array<{ name: string; detail: string; kind: "accommodation" | "modification" }>;
  services: Array<{ name: string; freq: string; setting: string; providerName: string; minutesPerWeek: string }>;
  signers: Array<{ personId: string; role: string; required: boolean }>;
}

const emptyDraft = (learnerId = ""): Draft => ({
  learnerId, schoolYear: "2025–2026", reviewDate: "", reevalDue: "",
  eligibilityPrimary: "", eligibilitySecondary: "", signLangs: "English",
  presentLevels: [], goals: [], accommodations: [], services: [], signers: [],
});

/** Keep every entry that `saveWizardToCanonical` cannot persist to the server (D15 Phase 0 / IA-9). */
function retainUnsavedDraft(draft: Draft): Draft {
  return {
    learnerId: draft.learnerId,
    schoolYear: draft.schoolYear,
    reviewDate: draft.reviewDate,
    reevalDue: draft.reevalDue,
    eligibilityPrimary: draft.eligibilityPrimary,
    eligibilitySecondary: draft.eligibilitySecondary,
    signLangs: draft.signLangs,
    presentLevels: [],
    goals: draft.goals.filter((g) => g.measure.trim() || g.standard.trim()),
    accommodations: draft.accommodations.filter((a) => a.kind === "modification"),
    services: draft.services,
    signers: draft.signers,
  };
}

/** On-device wizard resume blob (best-effort; SecureStore values are small). */
const DRAFT_KEY = IEP_CREATE_DRAFT_KEY;

/**
 * Native from-scratch IEP authoring wizard — the mobile port of the web
 * IepCreateWizard (same 8 steps, same validation, same api.createIepDraft
 * persistence for BOTH "Save draft" and "Create"). The in-progress form is also
 * mirrored to the device secure store so an interrupted session resumes where
 * it left off; the durable draft itself always lives server-side.
 */
export function IepCreate() {
  const t = useTranslations("iep.create");
  const errorText = useErrorText();
  const tm = useTranslations("iep.mobile");
  const tf = useTranslations("mobileFoundation");
  const { detail, setDetail, setScreen, currentUser } = useApp();
  // The draft is stamped with the actor/tenant/role it was written under and
  // is discarded (never offered) under any other scope.
  const draftScope = JSON.stringify([currentUser?.userId ?? null, currentUser?.tenantId ?? null, currentUser?.role ?? null, "iep.create"]);
  const preselectId = detail?.kind === "learner" ? detail.id : "";
  const learners = useData<AuthorableLearner[]>(() => api.listAuthorableLearners(), [], []);
  const people = useData<IepPerson[]>(() => api.listIepPeople(), [], []);
  const [stepIdx, setStepIdx] = React.useState(0);
  const [draft, setDraft] = React.useState<Draft>(emptyDraft(preselectId));
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [resumable, setResumable] = React.useState<{ draft: Draft; stepIdx: number } | null>(null);
  const [armDiscardDraft, setArmDiscardDraft] = React.useState(false);
  const [resumeKey, setResumeKey] = React.useState(0);
  // Stable ids for this wizard's items on the canonical draft: a retried save is the same write.
  const canonicalIds = React.useRef<ItemIds>({});
  const [canonicalSaved, setCanonicalSaved] = React.useState<{ submitted: boolean; notSavedHere: NotSavedHere[]; wantedReview: boolean } | null>(null);
  const hydrated = React.useRef(false);
  const pendingWebEntryRef = React.useRef<NotSavedHere[] | null>(null);

  // Offer to resume a locally saved wizard session (explicit — never silent).
  React.useEffect(() => {
    let alive = true;
    if (!currentUser?.userId) { hydrated.current = true; return; }
    // Keep writes paused until this scope's read settles: logging in flips
    // hydrated on, and an early write would overwrite the unread draft.
    hydrated.current = false;
    secureKeyValueStore.getItem(DRAFT_KEY).then((raw) => {
      hydrated.current = true;
      if (!alive || !raw) return;
      try {
        const parsed = JSON.parse(raw) as { draft: Draft; stepIdx: number; scope?: string };
        if (parsed?.scope !== draftScope) {
          secureKeyValueStore.removeItem(DRAFT_KEY).catch(() => {});
          return;
        }
        if (parsed?.draft?.learnerId !== undefined) setResumable({ draft: parsed.draft, stepIdx: parsed.stepIdx });
      } catch { /* corrupt blob — ignore */ }
    }).catch(() => { hydrated.current = true; });
    return () => { alive = false; };
  }, [draftScope, currentUser?.userId]);

  // Mirror every edit to the device store (fire-and-forget, size-capped store).
  React.useEffect(() => {
    if (!hydrated.current || !currentUser?.userId || pendingWebEntryRef.current) return;
    secureKeyValueStore.setItem(DRAFT_KEY, JSON.stringify({ draft, stepIdx, scope: draftScope })).catch(() => {});
  }, [draft, stepIdx, draftScope, currentUser?.userId]);

  const clearLocalDraft = () => { secureKeyValueStore.removeItem(DRAFT_KEY).catch(() => {}); };

  const step = STEPS[stepIdx];
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const validateStep = (): boolean => {
    setError(null);
    if (step === "learner" && !draft.learnerId) { setError(t("errors.learnerRequired")); return false; }
    if (step === "dates" && !draft.eligibilityPrimary.trim()) { setError(t("errors.eligibilityRequired")); return false; }
    if (step === "review" && draft.goals.filter((g) => g.text.trim()).length === 0) { setError(t("errors.goalRequired")); return false; }
    return true;
  };

  const next = () => { if (validateStep() && stepIdx < STEPS.length - 1) setStepIdx((i) => i + 1); };
  const prev = () => { setError(null); if (stepIdx > 0) setStepIdx((i) => i - 1); };

  const toInput = (): CreateIepDraftInput => ({
    learnerId: draft.learnerId,
    schoolYear: draft.schoolYear || undefined,
    reviewDate: draft.reviewDate && !Number.isNaN(new Date(draft.reviewDate).getTime()) ? new Date(draft.reviewDate).toISOString() : undefined,
    reevalDue: draft.reevalDue || undefined,
    eligibilityPrimary: draft.eligibilityPrimary,
    eligibilitySecondary: draft.eligibilitySecondary || undefined,
    signLangs: draft.signLangs || undefined,
    presentLevels: draft.presentLevels.filter((p) => p.area.trim() && p.text.trim()),
    goals: draft.goals.filter((g) => g.text.trim()).map((g) => ({ domain: g.domain, standard: g.standard, text: g.text, baseline: g.baseline, target: g.target, measure: g.measure })),
    accommodations: draft.accommodations.filter((a) => a.name.trim()),
    services: draft.services.filter((x) => x.name.trim()).map((x) => ({ name: x.name, freq: x.freq, setting: x.setting, providerName: x.providerName, minutesPerWeek: x.minutesPerWeek ? Number(x.minutesPerWeek) : undefined })),
    signers: draft.signers.filter((x) => x.personId && x.role.trim()),
  });

  const persist = async (kind: "save" | "submit") => {
    if (busy) return;
    if (!draft.learnerId) { setStepIdx(STEPS.indexOf("learner")); setError(t("errors.learnerRequired")); return; }
    if (kind === "submit" && !validateStep()) return;
    if (!draft.eligibilityPrimary.trim()) { setStepIdx(STEPS.indexOf("dates")); setError(t("errors.eligibilityRequired")); return; }
    setBusy(true);
    // The canonical IEP record first. Only a district that has not moved to it
    // (`not_enabled`) keeps the earlier draft path below.
    const canonical = await saveWizardToCanonical(draft, kind, canonicalIds.current);
    if (canonical.kind !== "not_enabled") {
      setBusy(false);
      if (canonical.kind === "saved") {
        if (canonical.notSavedHere.length > 0) {
          // D15 Phase 0 / IA-9: never discard entries the server did not save.
          // Keep them on this device with pendingWebEntry so the educator can
          // finish entering them on the web without re-typing from scratch.
          const retained = retainUnsavedDraft(draft);
          pendingWebEntryRef.current = canonical.notSavedHere;
          secureKeyValueStore.setItem(
            DRAFT_KEY,
            JSON.stringify({ draft: retained, stepIdx, scope: draftScope, pendingWebEntry: canonical.notSavedHere }),
          ).catch(() => {});
        } else {
          // Every entered field landed on the canonical record; safe to clear the device copy.
          pendingWebEntryRef.current = null;
          clearLocalDraft();
        }
        setCanonicalSaved({ submitted: canonical.submitted, notSavedHere: canonical.notSavedHere, wantedReview: kind === "submit" });
      } else if (canonical.kind === "incomplete") {
        setError(tm("canonical.incomplete", { gaps: canonical.gaps.join("; ") }));
      } else {
        const key = { no_plan_head: "noPlanHead",
        not_case_manager: "notCaseManager", plan_in_force: "planInForce", draft_under_review: "underReview", existing_draft: "existingDraft", stale_version: "changed", draft_incomplete: "notReady", failed: "failed" }[canonical.code];
        setError(tm(`canonical.refusal.${key}`));
      }
      return;
    }
    const res = await api.createIepDraft(toInput());
    setBusy(false);
    if (res.status === "success" && res.data) {
      pendingWebEntryRef.current = null;
      clearLocalDraft();
      const learner = (learners.data ?? []).find((l) => l.id === res.data!.learnerId);
      setDetail({ kind: "learner", id: res.data.learnerId, title: learner?.name ?? "" });
      setScreen("iep-living");
    } else {
      setError(errorText(res.error, t("errors.create")));
    }
  };

  const selectedLearner = (learners.data ?? []).find((l) => l.id === draft.learnerId);

  return (
    <MobileThemeProvider tone="adult">
    <View testID="iep-create-root">
      <Pressable onPress={() => setScreen("iep")} accessibilityRole="button" accessibilityLabel={t("back")} style={s.backRow}>
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.slateMuted} /></View>
        <Text style={s.backText}>{t("back")}</Text>
      </Pressable>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>

      {canonicalSaved ? (
        <View style={s.resumeCard} accessibilityLiveRegion="polite" testID="iep-create-canonical-saved">
          <Text style={[s.resumeText, { fontWeight: "800" }]}>{tm("canonical.savedTitle")}</Text>
          <Text style={s.resumeText}>{canonicalSaved.submitted ? tm("canonical.submittedBody") : tm("canonical.savedBody")}</Text>
          {canonicalSaved.wantedReview && !canonicalSaved.submitted ? <Text style={s.resumeText}>{tm("canonical.refusal.notReady")}</Text> : null}
          {canonicalSaved.notSavedHere.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={s.resumeText} testID="iep-create-not-saved-here">
                {tm("canonical.notSavedHere", { items: canonicalSaved.notSavedHere.map((item) => tm(`canonical.item.${item}`)).join(", ") })}
              </Text>
              <Text style={s.resumeText}>{tf("keptOnDeviceForWeb")}</Text>
              <Pressable
                testID="iep-create-open-web"
                accessibilityRole="button"
                onPress={() => void WebBrowser.openBrowserAsync(apiUrl(`/learners/${draft.learnerId}/iep`)).catch(() => {})}
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text style={[s.resumeText, { fontWeight: "800", color: C.primary }]}>{tf("openPlanOnWeb")}</Text>
              </Pressable>
            </View>
          ) : null}
          <Pressable
            testID="iep-create-canonical-continue"
            accessibilityRole="button"
            onPress={() => {
              const learner = (learners.data ?? []).find((l) => l.id === draft.learnerId);
              setDetail({ kind: "learner", id: draft.learnerId, title: learner?.name ?? "" });
              setScreen("iep-living");
            }}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={[s.resumeText, { fontWeight: "800", color: C.primary }]}>{tm("canonical.continue")}</Text>
          </Pressable>
        </View>
      ) : null}

      {resumable ? (
        <View style={s.resumeCard} accessibilityLiveRegion="polite">
          <Text style={s.resumeText}>{tm("draftFound")}</Text>
          <View style={s.resumeRow}>
            <Pressable
              onPress={() => {
                setArmDiscardDraft(false);
                setDraft(resumable.draft);
                setResumeKey((key) => key + 1);
                setStepIdx(Math.min(Math.max(resumable.stepIdx, 0), STEPS.length - 1));
                setResumable(null);
              }}
              accessibilityRole="button"
              accessibilityLabel={tm("resumeDraft")}
              style={s.miniPrimary}
            >
              <Text style={s.miniPrimaryText}>{tm("resumeDraft")}</Text>
            </Pressable>
            {!armDiscardDraft ? (
              <Pressable
                onPress={() => setArmDiscardDraft(true)}
                accessibilityRole="button"
                accessibilityLabel={tm("discardDraft")}
                style={s.miniBtn}
              >
                <Text style={s.miniBtnText}>{tm("discardDraft")}</Text>
              </Pressable>
            ) : null}
          </View>
          {armDiscardDraft ? (
            <View style={{ marginTop: SPACE.xs, gap: SPACE.xs }}>
              <Text style={s.resumeText}>{tm("confirmDiscardDraft")}</Text>
              <View style={s.resumeRow}>
                <Pressable
                  onPress={() => {
                    setArmDiscardDraft(false);
                    clearLocalDraft();
                    setResumable(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={tm("confirmDiscardBtn")}
                  style={s.miniPrimary}
                >
                  <Text style={s.miniPrimaryText}>{tm("confirmDiscardBtn")}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setArmDiscardDraft(false)}
                  accessibilityRole="button"
                  accessibilityLabel={tm("cancel")}
                  style={s.miniBtn}
                >
                  <Text style={s.miniBtnText}>{tm("cancel")}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={s.stepper} accessibilityRole="tablist">
        {STEPS.map((sid, i) => {
          const state = i === stepIdx ? "active" : i < stepIdx ? "done" : "todo";
          return (
            <Pressable
              key={sid}
              onPress={() => { if (i < stepIdx) { setError(null); setStepIdx(i); } }}
              accessibilityRole="tab"
              accessibilityState={{ selected: state === "active" }}
              accessibilityLabel={t(STEP_LABEL_KEY[sid])}
              style={[s.stepChip, state === "active" && s.stepChipActive, state === "done" && s.stepChipDone]}
            >
              <Text style={[s.stepText, state === "active" && s.stepTextActive, state === "done" && s.stepTextDone]}>
                {i + 1} · {t(STEP_LABEL_KEY[sid])}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card>
        {step === "learner" ? <LearnerStep learners={learners} selectedId={draft.learnerId} onSelect={(id) => set("learnerId", id)} /> : null}
        {step === "levels" ? <LevelsStep draft={draft} set={set} /> : null}
        {step === "goals" ? <GoalsStep draft={draft} set={set} /> : null}
        {step === "accom" ? <AccomStep draft={draft} set={set} /> : null}
        {step === "services" ? <ServicesStep draft={draft} set={set} /> : null}
        {step === "staff" ? <StaffStep draft={draft} set={set} people={people} /> : null}
        {step === "dates" ? <DatesStep key={`dates-${resumeKey}`} draft={draft} set={set} /> : null}
        {step === "review" ? <ReviewStep draft={draft} learnerName={selectedLearner?.name} /> : null}

        {error ? <FieldError>{error}</FieldError> : null}

        <View style={s.navRow}>
          {stepIdx > 0 ? <OutlineButton label={t("back")} onPress={prev} style={{ flexGrow: 1 }} /> : null}
          <OutlineButton testID="iep-draft-saved" label={busy ? "…" : t("saveDraft")} onPress={() => void persist("save")} style={{ flexGrow: 1 }} />
          {step === "review" ? (
            <GradientButton testID="iep-submit-review" label={busy ? "…" : t("submit")} onPress={() => void persist("submit")} style={{ flexGrow: 1 }} />
          ) : (
            <GradientButton label={t("next")} onPress={next} style={{ flexGrow: 1 }} />
          )}
        </View>
      </Card>
    </View>
    </MobileThemeProvider>
  );
}

type SetFn = <K extends keyof Draft>(k: K, v: Draft[K]) => void;
type LearnersRes = { status: "loading" | "error" | "success"; data?: AuthorableLearner[]; reload: () => void };
type PeopleRes = { status: "loading" | "error" | "success"; data?: IepPerson[]; reload: () => void };

function LearnerStep({ learners, selectedId, onSelect }: { learners: LearnersRes; selectedId: string; onSelect: (id: string) => void }) {
  const t = useTranslations("iep.create.learner");
  if (learners.status === "loading") return <Loading />;
  if (learners.status === "error") return <ErrorState onRetry={learners.reload} />;
  const list = learners.data ?? [];
  return (
    <View>
      <Text style={s.stepTitle}>{t("title")}</Text>
      {list.length === 0 ? <Text style={s.hint}>{t("empty")}</Text> : (
        <View style={{ gap: 8 }}>
          {list.map((l) => {
            const selected = selectedId === l.id;
            return (
              <Pressable
                key={l.id}
                testID={`iep-create-learner-${l.id}`}
                onPress={() => onSelect(l.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={l.name}
                style={[s.learnerRow, selected && s.learnerRowActive]}
              >
                <Avatar text={l.initials} bg={l.avatarColor} size={38} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.itemTitle} numberOfLines={1}>{l.name}</Text>
                  <Text style={s.hint} numberOfLines={1}>{l.grade}</Text>
                </View>
                {l.hasActive ? <Tag label={t("hasIep")} tone="ok" /> : l.hasDraft ? <Tag label={t("hasDraft")} tone="warn" /> : null}
                {selected ? <Icon name="check" size={16} color={C.primary} strokeWidth={3} /> : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function RowShell({ children, onRemove, removeLabel }: { children: React.ReactNode; onRemove: () => void; removeLabel: string }) {
  return (
    <View style={s.rowCard}>
      {children}
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={removeLabel} style={{ marginTop: 8, alignSelf: "flex-start" }}>
        <Text style={s.removeText}>{removeLabel}</Text>
      </Pressable>
    </View>
  );
}

function LevelsStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.levels");
  const items = draft.presentLevels;
  const update = (i: number, patch: Partial<Draft["presentLevels"][number]>) =>
    set("presentLevels", items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  return (
    <View>
      <Text style={s.stepTitle}>{t("title")}</Text>
      <Text style={s.hint}>{t("hint")}</Text>
      <View style={{ gap: 10 }}>
        {items.map((item, i) => (
          <RowShell key={i} removeLabel={t("remove")} onRemove={() => set("presentLevels", items.filter((_, j) => j !== i))}>
            <TextInput value={item.area} onChangeText={(v) => update(i, { area: v })} placeholder={t("areaPlaceholder")} placeholderTextColor={C.muted} accessibilityLabel={t("area")} style={s.input} />
            <TextInput value={item.text} onChangeText={(v) => update(i, { text: v })} multiline placeholder={t("textPlaceholder")} placeholderTextColor={C.muted} accessibilityLabel={t("text")} style={[s.inputMulti, { marginTop: 8 }]} />
          </RowShell>
        ))}
      </View>
      <OutlineButton label={t("add")} onPress={() => set("presentLevels", [...items, { area: "", text: "" }])} style={{ marginTop: 10 }} />
    </View>
  );
}

function GoalsStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.goals");
  const items = draft.goals;
  const update = (i: number, patch: Partial<Draft["goals"][number]>) =>
    set("goals", items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  return (
    <View>
      <Text style={s.stepTitle}>{t("title")}</Text>
      <Text style={s.hint}>{t("hint")}</Text>
      <View style={{ gap: 10 }}>
        {items.map((item, i) => (
          <RowShell key={i} removeLabel={t("remove")} onRemove={() => set("goals", items.filter((_, j) => j !== i))}>
            <View style={s.twoCol}>
              <TextInput value={item.domain} onChangeText={(v) => update(i, { domain: v })} placeholder={t("domain")} placeholderTextColor={C.muted} accessibilityLabel={t("domain")} style={[s.input, { flex: 1 }]} />
              <TextInput value={item.standard} onChangeText={(v) => update(i, { standard: v })} placeholder={t("standard")} placeholderTextColor={C.muted} accessibilityLabel={t("standard")} style={[s.input, { flex: 1 }]} />
            </View>
            <TextInput value={item.text} onChangeText={(v) => update(i, { text: v })} multiline placeholder={t("textPlaceholder", { date: "2027" })} placeholderTextColor={C.muted} accessibilityLabel={t("text")} style={[s.inputMulti, { marginTop: 8 }]} />
            <View style={[s.twoCol, { marginTop: 8 }]}>
              <TextInput value={item.baseline} onChangeText={(v) => update(i, { baseline: v })} placeholder={t("baseline")} placeholderTextColor={C.muted} accessibilityLabel={t("baseline")} style={[s.input, { flex: 1 }]} />
              <TextInput value={item.target} onChangeText={(v) => update(i, { target: v })} placeholder={t("target")} placeholderTextColor={C.muted} accessibilityLabel={t("target")} style={[s.input, { flex: 1 }]} />
            </View>
            <TextInput value={item.measure} onChangeText={(v) => update(i, { measure: v })} placeholder={t("measure")} placeholderTextColor={C.muted} accessibilityLabel={t("measure")} style={[s.input, { marginTop: 8 }]} />
          </RowShell>
        ))}
      </View>
      <OutlineButton
        label={t("add")}
        onPress={() => set("goals", [...items, { domain: "", standard: "", text: "", baseline: "", target: "", measure: "" }])}
        style={{ marginTop: 10 }}
      />
    </View>
  );
}

function AccomStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.accom");
  const items = draft.accommodations;
  const update = (i: number, patch: Partial<Draft["accommodations"][number]>) =>
    set("accommodations", items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  return (
    <View>
      <Text style={s.stepTitle}>{t("title")}</Text>
      <Text style={s.hint}>{t("hint")}</Text>
      <View style={{ gap: 10 }}>
        {items.map((item, i) => (
          <RowShell key={i} removeLabel={t("remove")} onRemove={() => set("accommodations", items.filter((_, j) => j !== i))}>
            <TextInput value={item.name} onChangeText={(v) => update(i, { name: v })} placeholder={t("name")} placeholderTextColor={C.muted} accessibilityLabel={t("name")} style={s.input} />
            <View style={[s.twoCol, { marginTop: 8 }]}>
              {(["accommodation", "modification"] as const).map((kind) => {
                const selected = item.kind === kind;
                return (
                  <Pressable
                    key={kind}
                    onPress={() => update(i, { kind })}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={kind === "accommodation" ? t("kindAccommodation") : t("kindModification")}
                    style={[s.kindChip, selected && s.kindChipActive]}
                  >
                    <Text style={[s.kindText, selected && s.kindTextActive]}>
                      {kind === "accommodation" ? t("kindAccommodation") : t("kindModification")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput value={item.detail} onChangeText={(v) => update(i, { detail: v })} placeholder={t("detail")} placeholderTextColor={C.muted} accessibilityLabel={t("detail")} style={[s.input, { marginTop: 8 }]} />
          </RowShell>
        ))}
      </View>
      <OutlineButton
        label={t("add")}
        onPress={() => set("accommodations", [...items, { name: "", detail: "", kind: "accommodation" }])}
        style={{ marginTop: 10 }}
      />
    </View>
  );
}

function ServicesStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.services");
  const items = draft.services;
  const update = (i: number, patch: Partial<Draft["services"][number]>) =>
    set("services", items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  return (
    <View>
      <Text style={s.stepTitle}>{t("title")}</Text>
      <Text style={s.hint}>{t("hint")}</Text>
      <View style={{ gap: 10 }}>
        {items.map((item, i) => (
          <RowShell key={i} removeLabel={t("remove")} onRemove={() => set("services", items.filter((_, j) => j !== i))}>
            <TextInput value={item.name} onChangeText={(v) => update(i, { name: v })} placeholder={t("name")} placeholderTextColor={C.muted} accessibilityLabel={t("name")} style={s.input} />
            <View style={[s.twoCol, { marginTop: 8 }]}>
              <TextInput value={item.freq} onChangeText={(v) => update(i, { freq: v })} placeholder={t("freq")} placeholderTextColor={C.muted} accessibilityLabel={t("freq")} style={[s.input, { flex: 1 }]} />
              <TextInput value={item.setting} onChangeText={(v) => update(i, { setting: v })} placeholder={t("setting")} placeholderTextColor={C.muted} accessibilityLabel={t("setting")} style={[s.input, { flex: 1 }]} />
            </View>
            <View style={[s.twoCol, { marginTop: 8 }]}>
              <TextInput value={item.providerName} onChangeText={(v) => update(i, { providerName: v })} placeholder={t("provider")} placeholderTextColor={C.muted} accessibilityLabel={t("provider")} style={[s.input, { flex: 1 }]} />
              <TextInput value={item.minutesPerWeek} onChangeText={(v) => update(i, { minutesPerWeek: v })} keyboardType="numeric" placeholder={t("minutes")} placeholderTextColor={C.muted} accessibilityLabel={t("minutes")} style={[s.input, { flex: 1 }]} />
            </View>
          </RowShell>
        ))}
      </View>
      <OutlineButton
        label={t("add")}
        onPress={() => set("services", [...items, { name: "", freq: "", setting: "", providerName: "", minutesPerWeek: "" }])}
        style={{ marginTop: 10 }}
      />
    </View>
  );
}

function StaffStep({ draft, set, people }: { draft: Draft; set: SetFn; people: PeopleRes }) {
  const t = useTranslations("iep.create.staff");
  if (people.status === "loading") return <Loading />;
  if (people.status === "error") return <ErrorState onRetry={people.reload} />;
  const opts = people.data ?? [];
  const items = draft.signers;
  const update = (i: number, patch: Partial<Draft["signers"][number]>) =>
    set("signers", items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  return (
    <View>
      <Text style={s.stepTitle}>{t("title")}</Text>
      <Text style={s.hint}>{t("hint")}</Text>
      {opts.length === 0 ? <Text style={s.hint}>{t("empty")}</Text> : (
        <View style={{ gap: 10 }}>
          {items.map((sg, i) => (
            <RowShell key={i} removeLabel={t("remove")} onRemove={() => set("signers", items.filter((_, j) => j !== i))}>
              <View style={s.peopleWrap}>
                {opts.map((p) => {
                  const selected = sg.personId === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => update(i, { personId: p.id, role: sg.role || p.role })}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${p.name} · ${p.role}`}
                      style={[s.kindChip, selected && s.kindChipActive]}
                    >
                      <Text style={[s.kindText, selected && s.kindTextActive]} numberOfLines={1}>{p.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput value={sg.role} onChangeText={(v) => update(i, { role: v })} placeholder={t("role")} placeholderTextColor={C.muted} accessibilityLabel={t("role")} style={[s.input, { marginTop: 8 }]} />
              <Pressable
                onPress={() => update(i, { required: !sg.required })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: sg.required }}
                accessibilityLabel={t("required")}
                style={s.consentRow}
              >
                <View style={[s.checkbox, sg.required && s.checkboxOn]}>
                  {sg.required ? <Icon name="check" size={12} color="#fff" strokeWidth={3} /> : null}
                </View>
                <Text style={s.hint}>{t("required")}</Text>
              </Pressable>
            </RowShell>
          ))}
          <OutlineButton label={t("add")} onPress={() => set("signers", [...items, { personId: "", role: "", required: true }])} />
        </View>
      )}
    </View>
  );
}

function DatesStep({ draft, set }: { draft: Draft; set: SetFn }) {
  const t = useTranslations("iep.create.dates");
  const tm = useTranslations("iep.mobile");
  const [initialEligibility] = React.useState(draft.eligibilityPrimary);
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.stepTitle}>{t("title")}</Text>
      <Field label={t("eligibilityPrimary")}>
        <TextInput testID="iep-eligibility-primary" defaultValue={initialEligibility} onChangeText={(v) => set("eligibilityPrimary", v)} placeholderTextColor={C.muted} accessibilityLabel={t("eligibilityPrimary")} clearButtonMode="while-editing" style={s.input} />
      </Field>
      <Field label={t("eligibilitySecondary")}>
        <TextInput value={draft.eligibilitySecondary} onChangeText={(v) => set("eligibilitySecondary", v)} placeholderTextColor={C.muted} accessibilityLabel={t("eligibilitySecondary")} style={s.input} />
      </Field>
      <Field label={t("schoolYear")}>
        <TextInput value={draft.schoolYear} onChangeText={(v) => set("schoolYear", v)} placeholderTextColor={C.muted} accessibilityLabel={t("schoolYear")} style={s.input} />
      </Field>
      <Field label={t("reviewDate")}>
        <TextInput value={draft.reviewDate} onChangeText={(v) => set("reviewDate", v)} placeholder={tm("dateHint")} placeholderTextColor={C.muted} accessibilityLabel={t("reviewDate")} style={s.input} />
      </Field>
      <Field label={t("reevalDue")}>
        <TextInput value={draft.reevalDue} onChangeText={(v) => set("reevalDue", v)} placeholderTextColor={C.muted} accessibilityLabel={t("reevalDue")} style={s.input} />
      </Field>
      <Field label={t("signLangs")}>
        <TextInput value={draft.signLangs} onChangeText={(v) => set("signLangs", v)} placeholderTextColor={C.muted} accessibilityLabel={t("signLangs")} style={s.input} />
      </Field>
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View>
      <Text style={s.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function ReviewStep({ draft, learnerName }: { draft: Draft; learnerName?: string }) {
  const t = useTranslations("iep.create.review");
  const tc = useTranslations("iep.create");
  return (
    <View>
      <Text style={s.stepTitle}>{t("title")}</Text>
      <View style={s.kvRow}>
        <Text style={s.kvKey}>{t("learner")}</Text>
        <Text style={s.kvVal}>{learnerName ?? draft.learnerId}</Text>
      </View>
      <View style={s.kvRow}>
        <Text style={s.kvKey}>{t("eligibility")}</Text>
        <Text style={s.kvVal}>{draft.eligibilityPrimary || tc("errors.eligibilityRequired")}</Text>
      </View>
      <Text style={[s.hint, { marginTop: 8 }]}>
        {t("counts", {
          levels: draft.presentLevels.filter((p) => p.text.trim()).length,
          goals: draft.goals.filter((g) => g.text.trim()).length,
          accom: draft.accommodations.filter((a) => a.name.trim()).length,
          services: draft.services.filter((x) => x.name.trim()).length,
          signers: draft.signers.filter((x) => x.personId).length,
        })}
      </Text>
      <View style={s.noteCard}>
        <Text style={s.noteText}>{t("note")}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  backRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10, alignSelf: "flex-start" },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 16, color: C.muted, marginBottom: 14, lineHeight: 24 },
  resumeCard: { backgroundColor: C.primaryWash, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 12, padding: 12, marginBottom: 12 },
  resumeText: { color: C.primaryDeep, fontWeight: "700", fontSize: 14, lineHeight: 20 },
  resumeRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  stepper: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  stepChip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  stepChipActive: { borderColor: C.primary, backgroundColor: C.primary },
  stepChipDone: { borderColor: C.successBorder, backgroundColor: C.successWash },
  stepText: { fontWeight: "800", fontSize: 12, color: C.muted },
  stepTextActive: { color: C.white },
  stepTextDone: { color: C.successInkDeep },
  stepTitle: { fontWeight: "800", fontSize: 16, color: C.ink, marginBottom: 4 },
  hint: { fontSize: 14, color: C.muted, lineHeight: 20, marginBottom: 8 },
  learnerRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  learnerRowActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  itemTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  rowCard: { borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 12 },
  removeText: { color: C.dangerInkDeep, fontWeight: "800", fontSize: 12 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: C.ink, fontWeight: "600" },
  inputMulti: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 76, fontSize: 16, color: C.ink, fontWeight: "600", textAlignVertical: "top" },
  twoCol: { flexDirection: "row", gap: 8 },
  kindChip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  kindChipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  kindText: { fontWeight: "800", fontSize: 14, color: C.muted },
  kindTextActive: { color: C.primary },
  peopleWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  consentRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: C.borderSoft, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  checkboxOn: { backgroundColor: C.primary, borderColor: C.primary },
  fieldLabel: { fontSize: 14, fontWeight: "800", color: C.muted, marginBottom: 4 },
  navRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  kvRow: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 3 },
  kvKey: { fontSize: 14, color: C.muted, fontWeight: "700" },
  kvVal: { fontSize: 14, color: C.ink, fontWeight: "700", flexShrink: 1, textAlign: "right" },
  miniBtn: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  miniBtnText: { color: C.ink2, fontWeight: "800", fontSize: 14 },
  miniPrimary: { backgroundColor: C.primary, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  miniPrimaryText: { color: C.white, fontWeight: "800", fontSize: 14 },
  noteCard: { backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: 8, padding: 12, marginTop: 10 },
  noteText: { color: C.warnInkOlive, fontSize: 14, lineHeight: 20, fontWeight: "600" },
});
