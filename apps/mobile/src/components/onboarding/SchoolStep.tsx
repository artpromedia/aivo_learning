import * as React from "react";
import { View, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { api } from "@mobile/shared";
import type { AffiliationResolveResult, CurriculumHub } from "@/lib/api";
import {
  buildAffiliationPayload,
  confirmFailureFrom,
  hasSchoolBinding,
  type ConfirmFailure,
} from "@/lib/onboarding/build-affiliation-payload";
import { GradientButton } from "@mobile/components/ui";
import { RateLimited } from "@mobile/components/StateKit";

/**
 * Onboarding "School & curriculum" station — mobile half of the web
 * SchoolAffiliationForm (GEN-ED Curriculum Alignment, ADR 0013), same
 * identity-svc contract: api.resolveAffiliation → candidate pick →
 * api.confirmAffiliation (PATCH /api/users/learners/:id/affiliation with
 * schoolingMode / districtId / externalSchool / academicYear / gradeLevel /
 * classroomHint / confirmed:true / evidence).
 *
 * Web invariants honored here:
 *  - homeschool / not_in_school / unknown NEVER see a district search
 *  - ZIP or city only — no street address field exists
 *  - confirmation is ALWAYS an explicit parent action (checkbox-gated CTA);
 *    nothing auto-confirms even with exactly one candidate
 *  - zero candidates is never a dead end (retry, search-by-name, skip)
 *  - skippable at every point, exactly like the web step: skip writes NOTHING
 *    (lessons fall back to standards; a school can be connected later from
 *    the Curriculum tab) and simply advances the flow.
 */

const MODES = ["in_school", "homeschool", "hybrid", "not_in_school", "unknown"] as const;
const SCHOOL_BOUND: ReadonlySet<string> = new Set(["in_school", "hybrid"]);
const SCHOOL_TYPES = ["public", "charter", "private", "virtual", "homeschool_program"] as const;
const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
const YEARS = ["2025-2026", "2026-2027", "2027-2028"] as const;
const DEFAULT_ACADEMIC_YEAR = "2026-2027";

/** School identity the COLLECT variant reports upward (assessment cell) —
 *  same wire shape as the web SchoolAffiliationForm's collect variant. */
export interface CollectedSchoolBinding {
  districtId?: string;
  districtName?: string;
  externalSchool?: { name: string; type?: string };
  gradeLevel?: string;
  classroomHint?: string;
  evidence: {
    candidates: number;
    pickedRank: number | null;
    queryKind: string | null;
    dataSource: "nces_database" | "parent_external_school";
  };
}

export function SchoolStep({
  learnerId,
  who,
  onConfirmed,
  onSkip,
  variant = "editor",
  fixedMode,
  initialBinding,
  onCollect,
}: {
  learnerId: string;
  who: string;
  /** Fired ONLY after the PATCH persisted (server-confirmed write). */
  onConfirmed?: () => void;
  /** Skip = no write; the flow advances and standards remain the fallback. */
  onSkip?: () => void;
  /**
   * "editor" (default): the full station — mode chips, explicit confirmation
   * checkbox, the PATCH write on confirm, and the post-confirm curriculum
   * truth panel.
   * "collect" (assessment-embedded details mode, CTX program): the schooling
   * mode is SUPPLIED via `fixedMode` (never re-asked — no second mode
   * selector exists), nothing is written here, and every school-identity
   * change is reported through `onCollect` for the assessment cell; the ONE
   * projection at submit persists it. The academic year is owned by the
   * assessment's own question, so the year chips are hidden too.
   */
  variant?: "editor" | "collect";
  /** collect: the schooling mode chosen in the assessment section. */
  fixedMode?: string;
  /** collect: rehydrated binding from a resumed draft (prefills the fields). */
  initialBinding?: Partial<CollectedSchoolBinding> | null;
  /** collect: reports the current school identity (or null when empty). */
  onCollect?: (binding: CollectedSchoolBinding | null) => void;
}) {
  const ts = useTranslations("onboarding.school");
  const collect = variant === "collect";

  const [modeState, setMode] = React.useState<string>("");
  const mode = collect ? (fixedMode ?? "") : modeState;
  const schoolBound = SCHOOL_BOUND.has(mode);

  // ---- location + resolve state (school-bound modes only)
  const [country, setCountry] = React.useState("US");
  const [zip, setZip] = React.useState("");
  const [city, setCity] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [resolving, setResolving] = React.useState(false);
  const [resolved, setResolved] = React.useState<AffiliationResolveResult | null>(null);
  const [resolveErr, setResolveErr] = React.useState<null | "error" | "rateLimited">(null);
  const [nameSearchOpen, setNameSearchOpen] = React.useState(false);
  const [nameQuery, setNameQuery] = React.useState("");
  const [picked, setPicked] = React.useState(-1);
  const lastQuery = React.useRef("");

  // ---- details + confirmation state (collect: prefilled from a resumed draft)
  const initialExternalNameValue = initialBinding?.externalSchool?.name ?? "";
  const [externalName, setExternalName] = React.useState(initialExternalNameValue);
  const [externalType, setExternalType] = React.useState<string>(initialBinding?.externalSchool?.type ?? "public");
  const [grade, setGrade] = React.useState(initialBinding?.gradeLevel ?? "");
  const [year, setYear] = React.useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [classroomHint, setClassroomHint] = React.useState(initialBinding?.classroomHint ?? "");
  const [checked, setChecked] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [confirmErr, setConfirmErr] = React.useState<ConfirmFailure | null>(null);
  // After a school-bound confirmation persisted, the step resolves the
  // learner's EFFECTIVE curriculum through the canonical resolver (family-svc
  // curriculum hub → brain-svc precedence tiers) and shows the honest result
  // before advancing. null = not confirmed yet; checking = resolver read in
  // flight; hub = the resolved truth (or null when the read failed — shown
  // honestly, never blocking onboarding).
  const [postConfirm, setPostConfirm] = React.useState<null | { checking: boolean; hub: CurriculumHub | null }>(null);

  const candidates = React.useMemo(() => resolved?.candidates ?? [], [resolved]);
  const framework = resolved?.frameworkFallback?.framework ?? null;
  const canFind = zip.trim().length > 0 || city.trim().length > 0;
  const pickedCand = picked >= 0 ? candidates[picked] : null;

  // COLLECT variant: report the current school identity upward on every
  // change (web SchoolAffiliationForm parity). A previously collected
  // district (rehydrated via `initialBinding`) is KEPT while no new candidate
  // is picked, and dropped only when the parent replaces it with a NEW
  // external-only school.
  const onCollectRef = React.useRef(onCollect);
  onCollectRef.current = onCollect;
  const initialDistrictId = initialBinding?.districtId ?? null;
  const initialDistrictName = initialBinding?.districtName ?? null;
  const initialExternalName = initialExternalNameValue.trim();
  React.useEffect(() => {
    if (!collect) return;
    const emit = onCollectRef.current;
    if (!emit) return;
    const externalNameTrim = externalName.trim();
    const picked_ = picked >= 0 ? candidates[picked] : null;
    const replacesDistrictWithExternal =
      !picked_ && !!externalNameTrim && externalNameTrim !== initialExternalName;
    const kept =
      !picked_ && initialDistrictId && !replacesDistrictWithExternal
        ? { districtId: initialDistrictId, districtName: initialDistrictName ?? "" }
        : null;
    const candidate = picked_
      ? { districtId: picked_.districtId, districtName: picked_.districtName }
      : kept;
    const gradeTrim = grade.trim();
    const hintTrim = classroomHint.trim();
    if (!candidate && !externalNameTrim && !gradeTrim && !hintTrim) {
      emit(null);
      return;
    }
    emit({
      ...(candidate ? { districtId: candidate.districtId, districtName: candidate.districtName } : {}),
      ...(externalNameTrim
        ? { externalSchool: { name: externalNameTrim, ...(externalType ? { type: externalType } : {}) } }
        : {}),
      ...(gradeTrim ? { gradeLevel: gradeTrim } : {}),
      ...(hintTrim ? { classroomHint: hintTrim } : {}),
      evidence: {
        candidates: candidates.length,
        pickedRank: picked_ ? picked : null,
        queryKind: resolved?.queryKind ?? null,
        dataSource: candidate ? "nces_database" : "parent_external_school",
      },
    });
  }, [
    collect,
    picked,
    candidates,
    externalName,
    externalType,
    grade,
    classroomHint,
    resolved,
    initialDistrictId,
    initialDistrictName,
    initialExternalName,
  ]);

  /**
   * A selected district is only meaningful for the search that produced it.
   * Changing the location inputs, the schooling mode, or the name query
   * EXPLICITLY clears the selection (and the confirmation tick that vouched
   * for it) instead of silently keeping a candidate from a stale search.
   */
  const clearPickedDistrict = () => {
    if (picked >= 0) {
      setPicked(-1);
      setChecked(false);
    }
  };
  const locationField = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    clearPickedDistrict();
  };

  const runResolve = async (input: { schoolName?: string }) => {
    if (resolving) return;
    setResolving(true);
    setResolveErr(null);
    setPicked(-1);
    setChecked(false);
    const byName = !!input.schoolName?.trim();
    lastQuery.current = byName ? input.schoolName!.trim() : zip.trim() || city.trim();
    const res = await api.resolveAffiliation({
      country: country.trim().toUpperCase() || "US",
      // Search-by-name intentionally drops the ZIP (web parity): the resolver
      // only falls through to name matching when location found nothing.
      ...(byName
        ? { city: city.trim() || input.schoolName!.trim(), schoolName: input.schoolName!.trim() }
        : {
            ...(zip.trim() ? { postalCode: zip.trim() } : {}),
            ...(city.trim() ? { city: city.trim() } : {}),
          }),
      ...(region.trim() ? { region: region.trim() } : {}),
      ...(grade ? { gradeLevel: grade } : {}),
    });
    setResolving(false);
    if (res.status === "success" && res.data) {
      setResolved(res.data);
    } else {
      setResolved(null);
      setResolveErr(res.status === "error" && res.error?.code === "SVC_429" ? "rateLimited" : "error");
    }
  };

  const confirm = async () => {
    if (confirming) return;
    setConfirming(true);
    setConfirmErr(null);
    // The shared builder OMITS district fields when no candidate is picked —
    // an external-school-only confirmation must never send districtId: null
    // (identity-svc's schema rejects nulls it can't treat as "clear").
    const res = await api.confirmAffiliation(
      learnerId,
      buildAffiliationPayload({
        schoolingMode: mode,
        schoolBound,
        pickedCandidate: picked >= 0 ? candidates[picked] : null,
        pickedRank: picked,
        candidateCount: candidates.length,
        externalSchoolName: externalName,
        externalSchoolType: externalType,
        academicYear: year,
        gradeLevel: grade,
        classroomHint,
        queryKind: resolved?.queryKind ?? null,
      }),
    );
    setConfirming(false);
    if (res.status === "success" && res.data) {
      if (!schoolBound) {
        // Homeschool / not-in-school / unknown: no district claim exists to
        // verify — the flow advances exactly as before.
        onConfirmed?.();
        return;
      }
      // District identification is NOT curriculum connection. Resolve what is
      // actually connected before the parent moves on — the hub's per-subject
      // `state` is computed server-side from active, effective-dated,
      // PUBLISHED assignments; this client never invents a "connected" claim.
      setPostConfirm({ checking: true, hub: null });
      const hub = await api.getCurriculumHub(learnerId);
      setPostConfirm({ checking: false, hub: hub.status === "success" ? (hub.data ?? null) : null });
    } else {
      setConfirmErr(confirmFailureFrom(res.status === "error" ? res.error : null));
    }
  };

  const canConfirmSchoolBound =
    checked &&
    hasSchoolBinding({
      pickedCandidate: picked >= 0 ? candidates[picked] : null,
      externalSchoolName: externalName,
    });

  if (postConfirm) {
    return (
      <CurriculumStatusPanel
        who={who}
        checking={postConfirm.checking}
        hub={postConfirm.hub}
        fallbackFramework={framework}
        fallbackDistrictName={pickedCand?.districtName ?? null}
        onContinue={() => onConfirmed?.()}
        ts={ts}
      />
    );
  }

  return (
    <View>
      {/* collect: the assessment section renders its own header, and the mode
          chips must NOT exist — the assessment's EDU-MODE is the one mode ask. */}
      {!collect ? (
        <>
          <Text style={s.title}>{who ? ts("title", { name: who }) : ts("titleGeneric")}</Text>
          <Text style={s.sub}>{ts("subtitle")}</Text>

          {/* ---- schooling mode chips ---- */}
          <Text style={s.label}>{ts("modeLabel")}</Text>
          <View style={s.wrap}>
            {MODES.map((m) => {
              const on = mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => {
                    setMode(m);
                    setPicked(-1);
                    setChecked(false);
                    setConfirmErr(null);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  style={[s.chip, on && s.chipOn]}
                >
                  <Text style={[s.chipText, on && s.chipTextOn]}>{ts(`modes.${m}`)}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {/* ---- non-school modes: NO district search, ever ---- */}
      {!collect && mode && !schoolBound ? (
        <View>
          <View style={s.noteBox}>
            <Icon name="lock" size={15} color={C.teal} />
            <Text style={s.noteText}>{ts("homeschoolNote")}</Text>
          </View>
          {confirmErr ? <ConfirmErrorNotice failure={confirmErr} ts={ts} /> : null}
          <View style={{ marginTop: 14 }}>
            <GradientButton
              label={ts("confirmCta")}
              onPress={confirming ? undefined : confirm}
              style={confirming ? { opacity: 0.55 } : undefined}
            />
          </View>
        </View>
      ) : null}

      {/* ---- school-bound: location → resolve → confirm ---- */}
      {schoolBound ? (
        <View>
          <Text style={s.label}>{ts("locationLabel")}</Text>
          <View style={s.grid2}>
            <Field label={ts("countryLabel")} initialValue={country} onChange={locationField(setCountry)} autoCapitalize="characters" testID="school-country-input" />
            <Field label={ts("zipLabel")} initialValue={zip} onChange={locationField(setZip)} keyboardType="number-pad" clearButtonMode="while-editing" testID="school-zip-input" />
            <Field label={ts("cityLabel")} initialValue={city} onChange={locationField(setCity)} testID="school-city-input" />
            <Field label={ts("regionLabel")} initialValue={region} onChange={locationField(setRegion)} testID="school-region-input" />
          </View>
          {/* Privacy invariant: ZIP is enough — no street-address field exists. */}
          <View style={s.privacyRow}>
            <Icon name="lock" size={13} color={C.slateMuted} />
            <Text style={s.privacyText}>{ts("privacy")}</Text>
          </View>

          <Pressable
            onPress={() => void runResolve({})}
            disabled={!canFind || resolving}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canFind || resolving }}
            style={[s.findBtn, (!canFind || resolving) && { opacity: 0.5 }]}
          >
            <Icon name="stages" size={15} color={C.primary} />
            <Text style={s.findText}>{ts("findDistricts")}</Text>
          </Pressable>

          {/* ---- async results (announced) ---- */}
          <View accessibilityLiveRegion="polite">
            {resolving ? (
              <View style={s.searchingRow}>
                <ActivityIndicator color={C.primary} size="small" />
                <Text style={s.searchingText}>{ts("searching")}</Text>
              </View>
            ) : null}

            {resolveErr === "rateLimited" ? <RateLimited seconds={60} /> : null}
            {resolveErr === "error" ? (
              <View style={s.warnBox}>
                <Text style={s.warnText}>{ts("resolveError")}</Text>
                <View style={s.rowGap}>
                  <SmallGhost label={ts("findDistricts")} onPress={() => void runResolve({})} />
                  <SmallGhost label={ts("noneOfThese")} onPress={() => setNameSearchOpen(true)} />
                </View>
              </View>
            ) : null}

            {!resolving && resolved && candidates.length > 0 ? (
              <View style={{ marginTop: 14 }}>
                <Text style={s.candHead}>{ts("candidatesTitle", { location: lastQuery.current })}</Text>
                <View style={{ gap: 8 }}>
                  {candidates.map((cand, i) => {
                    const on = picked === i;
                    const zipEvidence = cand.evidence?.includes("postal_code_overlap") && zip.trim();
                    return (
                      <Pressable
                        key={`${cand.districtId}-${i}`}
                        testID={`school-district-${cand.districtId}`}
                        onPress={() => setPicked(i)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on, checked: on }}
                        accessibilityLabel={on ? ts("candidateSelectedA11y", { district: cand.districtName }) : cand.districtName}
                        style={[s.cand, on && s.candOn]}
                      >
                        <View style={s.candRow}>
                          {/* Explicit selection control: an empty radio circle until
                              picked, a filled purple check after — a pale border
                              alone was invisible on a reflective iPad screen. */}
                          {on ? (
                            <View style={s.radioOn}>
                              <Icon name="check" size={12} color="#fff" strokeWidth={3} />
                            </View>
                          ) : (
                            <View style={s.radioOff} />
                          )}
                          <Text style={[s.candName, on && s.candNameOn]}>{cand.districtName}</Text>
                          {cand.region ? <Text style={s.candRegion}>{cand.region}</Text> : null}
                        </View>
                        {zipEvidence ? (
                          <Text style={[s.candBadge, { color: cand.confidence >= 0.6 ? C.teal : C.warnInk }]}>
                            {ts(cand.confidence >= 0.6 ? "confidenceMost" : "confidenceBorders", { zip: zip.trim() })}
                          </Text>
                        ) : null}
                        {cand.schoolName ? <Text style={s.candSchool}>{cand.schoolName}</Text> : null}
                        <Text style={s.candSource}>{ts("candidateSource")}</Text>
                        {on ? (
                          <View style={s.selectedTag} testID="school-district-selected-indicator">
                            <Icon name="check" size={13} color={C.primary} strokeWidth={3} />
                            <Text style={s.selectedTagText}>{ts("selectedIndicator")}</Text>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable onPress={() => setNameSearchOpen(true)} accessibilityRole="button" style={s.noneBtn}>
                  <Text style={s.noneText}>{ts("noneOfThese")}</Text>
                </Pressable>
              </View>
            ) : null}

            {/* NO_MATCH — honest, and never a dead end */}
            {!resolving && resolved && candidates.length === 0 ? (
              <View style={s.noMatchBox}>
                <Text style={s.noMatchTitle}>{ts("noMatchTitle")}</Text>
                <Text style={s.noMatchBody}>
                  {framework && who ? ts("noMatchBody", { name: who, framework }) : ts("noMatchBodyNoFramework")}
                </Text>
                <View style={s.rowGap}>
                  <SmallGhost label={ts("findDistricts")} onPress={() => void runResolve({})} />
                  <SmallGhost label={ts("noneOfThese")} onPress={() => setNameSearchOpen(true)} />
                  {onSkip ? <SmallGhost label={ts("skipCta")} onPress={onSkip} /> : null}
                </View>
              </View>
            ) : null}
          </View>

          {/* ---- free district-name search ---- */}
          {nameSearchOpen ? (
            <View style={{ marginTop: 12 }}>
              <Field label={ts("searchDistrictPlaceholder")} initialValue={nameQuery} onChange={setNameQuery} grow />
              <View style={{ marginTop: 8 }}>
                <SmallGhost
                  label={ts("findDistricts")}
                  disabled={!nameQuery.trim() || resolving}
                  onPress={() => void runResolve({ schoolName: nameQuery })}
                />
              </View>
            </View>
          ) : null}

          {/* ---- honest preview after a district selection ---- */}
          {picked >= 0 && framework ? (
            <View style={s.previewBox}>
              <Text style={s.previewText}>
                {ts("previewAligned", { framework })} <Text style={s.previewDim}>{ts("previewDisclaimer")}</Text>
              </Text>
            </View>
          ) : null}

          {/* ---- optional school + details ---- */}
          <Text style={s.label}>{ts("schoolLabel")}</Text>
          <TextInput
            defaultValue={initialExternalNameValue}
            onChangeText={setExternalName}
            placeholder={ts("schoolPlaceholder")}
            placeholderTextColor={C.slateMutedLight}
            clearButtonMode="while-editing"
            style={s.input}
            testID="school-external-name-input"
          />
          <Text style={s.hint}>{ts("externalSchoolHint")}</Text>
          <View style={[s.wrap, { marginTop: 8 }]}>
            {SCHOOL_TYPES.map((st) => {
              const on = externalType === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => setExternalType(st)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  style={[s.chipSm, on && s.chipOn]}
                >
                  <Text style={[s.chipSmText, on && s.chipTextOn]}>{ts(`schoolTypes.${st}`)}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={s.label}>{ts("gradeLabel")}</Text>
          <View style={s.wrap}>
            {GRADES.map((g) => {
              const on = grade === g;
              return (
                <Pressable
                  key={g}
                  testID={`edu-grade-chip-${g}`}
                  onPress={() => setGrade(on ? "" : g)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  style={[s.chipSm, s.chipGrade, on && s.chipOn]}
                >
                  <Text style={[s.chipSmText, on && s.chipTextOn]}>{g}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* collect: the assessment's own EDU-YEAR question owns the year */}
          {!collect ? (
            <>
              <Text style={s.label}>{ts("yearLabel")}</Text>
              <View style={s.wrap}>
                {YEARS.map((y) => {
                  const on = year === y;
                  return (
                    <Pressable
                      key={y}
                      onPress={() => setYear(y)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on, checked: on }}
                      style={[s.chipSm, on && s.chipOn]}
                    >
                      <Text style={[s.chipSmText, on && s.chipTextOn]}>{y}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          <Text style={s.label}>{ts("classroomLabel")}</Text>
          <TextInput
            value={classroomHint}
            onChangeText={setClassroomHint}
            placeholderTextColor={C.slateMutedLight}
            style={s.input}
          />

          {/* ---- persistent selected-district summary (immediately above the
                  confirmation gate). Honest by construction: a directory pick
                  can only ever claim the jurisdiction-standards fallback here —
                  "district identified" is NOT "district curriculum connected",
                  and pacing stays "not connected" until a published assignment
                  is resolved server-side after confirmation. ---- */}
          {pickedCand ? (
            <View style={s.summaryBox} testID="school-district-summary" accessibilityLiveRegion="polite">
              <Text style={s.summaryEyebrow}>{ts("selectedDistrict")}</Text>
              <Text style={s.summaryName}>
                {pickedCand.districtName}
                {pickedCand.region ? `, ${pickedCand.region}` : ""}
              </Text>
              <View style={s.summaryRow}>
                <Text style={s.summaryKey}>{ts("summaryCurriculumLabel")}</Text>
                <Text style={s.summaryVal}>{framework ?? ts("summaryCurriculumStandards")}</Text>
              </View>
              <View style={s.summaryRow}>
                <Text style={s.summaryKey}>{ts("summaryPacingLabel")}</Text>
                <Text style={s.summaryVal}>{ts("summaryPacingNotConnected")}</Text>
              </View>
            </View>
          ) : null}

          {/* ---- explicit confirmation gate (never auto-confirmed).
                  collect: confirmation lives in the assessment's own
                  EDU-CONFIRM question; nothing is written from here. ---- */}
          {!collect ? (
            <>
              <Pressable
                onPress={() => setChecked((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                style={s.consent}
              >
                <View style={[s.check, checked && { backgroundColor: C.primary, borderColor: C.primary }]}>
                  {checked ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}
                </View>
                <Text style={s.consentText}>{ts("confirmCheck")}</Text>
              </Pressable>

              {confirmErr ? <ConfirmErrorNotice failure={confirmErr} ts={ts} /> : null}

              <View style={{ marginTop: 14 }}>
                <GradientButton
                  label={ts("confirmCta")}
                  onPress={!canConfirmSchoolBound || confirming ? undefined : confirm}
                  style={!canConfirmSchoolBound || confirming ? { opacity: 0.5 } : undefined}
                />
              </View>
            </>
          ) : null}
        </View>
      ) : null}

      {/* Skip stays available at every point — onboarding is never blocked here. */}
      {!collect && onSkip ? (
        <Pressable onPress={onSkip} accessibilityRole="button" style={s.skipBtn}>
          <Text style={s.skipText}>{ts("skipCta")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Post-confirmation curriculum truth (GEN-ED Curriculum Alignment):
 * "district identified" and "district curriculum connected" are DIFFERENT
 * facts, and this panel renders whichever one is actually true.
 *
 * The per-subject `state` strings come from the family-svc curriculum hub,
 * which derives them server-side from the brain-svc resolver: a
 * DISTRICT_CONNECTED / CLASSROOM_CONNECTED claim exists only behind an
 * active, effective-dated, PUBLISHED curriculum assignment. Everything else
 * renders the jurisdiction-standards fallback with "district pacing is not
 * connected yet" — NCES directory presence alone never produces a connected
 * claim. A failed hub read is shown honestly and never blocks onboarding.
 */
function CurriculumStatusPanel({
  who,
  checking,
  hub,
  fallbackFramework,
  fallbackDistrictName,
  onContinue,
  ts,
}: {
  who: string;
  checking: boolean;
  hub: CurriculumHub | null;
  fallbackFramework: string | null;
  fallbackDistrictName: string | null;
  onContinue: () => void;
  ts: (key: string, vals?: Record<string, string | number>) => string;
}) {
  if (checking) {
    return (
      <View style={s.statusWrap} accessibilityLiveRegion="polite" testID="school-curriculum-status">
        <ActivityIndicator color={C.primary} />
        <Text style={s.statusChecking}>{ts("statusChecking")}</Text>
      </View>
    );
  }

  const subjects = hub?.subjects ?? [];
  const districtName = hub?.affiliation.districtName ?? fallbackDistrictName;
  // Server-computed truth states only — never re-derived from ids.
  const connected = subjects.filter((sub) => sub.state === "DISTRICT_CONNECTED");
  const classroom = subjects.filter((sub) => sub.state === "CLASSROOM_CONNECTED");
  const framework = subjects.find((sub) => sub.framework)?.framework ?? fallbackFramework;
  const versionId = connected.find((sub) => sub.source?.versionId)?.source?.versionId ?? null;
  const subjectList = (rows: typeof subjects) =>
    rows.map((sub) => sub.subject.replace(/[_-]+/g, " ")).join(" · ");

  return (
    <View testID="school-curriculum-status">
      <Text style={s.title}>{ts("statusTitle", { name: who })}</Text>

      {connected.length > 0 ? (
        <View style={[s.statusBox, s.statusBoxConnected]} testID="school-curriculum-status-connected">
          <Text style={s.statusHead}>
            {districtName ? ts("statusConnectedTitle", { district: districtName }) : ts("statusConnectedTitleGeneric")}
          </Text>
          <Text style={s.statusLine}>{subjectList(connected)}</Text>
          {versionId ? <Text style={s.statusDim}>{ts("statusVersion", { version: versionId })}</Text> : null}
        </View>
      ) : classroom.length > 0 ? (
        <View style={[s.statusBox, s.statusBoxConnected]} testID="school-curriculum-status-classroom">
          <Text style={s.statusHead}>{ts("statusClassroomTitle")}</Text>
          <Text style={s.statusLine}>{subjectList(classroom)}</Text>
        </View>
      ) : (
        <View style={s.statusBox} testID="school-curriculum-status-fallback">
          {districtName ? (
            <>
              <Text style={s.statusEyebrow}>{ts("statusIdentified")}</Text>
              <Text style={s.statusHead}>{districtName}</Text>
            </>
          ) : null}
          <Text style={s.statusLine}>
            {framework ? ts("statusFallback", { framework }) : ts("statusFallbackNoFramework")}
          </Text>
          <Text style={s.statusDim}>{ts("statusPacingNotConnected")}</Text>
        </View>
      )}

      {!hub ? <Text style={s.statusUnverified}>{ts("statusCheckFailed")}</Text> : null}

      {connected.length === 0 && classroom.length === 0 ? (
        <Text style={s.statusHint}>{ts("statusActionsHint")}</Text>
      ) : null}

      <View style={{ marginTop: 16 }}>
        <GradientButton label={ts("statusContinue")} onPress={onContinue} testID="school-curriculum-continue" />
      </View>
    </View>
  );
}

function Field({
  label,
  initialValue,
  onChange,
  keyboardType,
  autoCapitalize,
  clearButtonMode,
  grow,
  testID,
}: {
  label: string;
  initialValue: string;
  onChange: (v: string) => void;
  keyboardType?: "number-pad";
  autoCapitalize?: "characters";
  clearButtonMode?: React.ComponentProps<typeof TextInput>["clearButtonMode"];
  grow?: boolean;
  testID?: string;
}) {
  // Restore parent state on remount without re-sending edits to the native input.
  const [initialText] = React.useState(initialValue);
  return (
    <View style={grow ? { flex: 1 } : s.fieldHalf}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        defaultValue={initialText}
        onChangeText={onChange}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize ?? "none"}
        clearButtonMode={clearButtonMode}
        placeholderTextColor={C.slateMutedLight}
        style={s.input}
        accessibilityLabel={label}
        testID={testID}
      />
    </View>
  );
}

/**
 * Honest confirmation-failure notice: the mapped, code-specific message plus
 * (outside production builds) the sanitized support reference — never a
 * learner id, school name, email, or token.
 */
function ConfirmErrorNotice({
  failure,
  ts,
}: {
  failure: ConfirmFailure;
  ts: (key: string, vals?: Record<string, string | number>) => string;
}) {
  return (
    <View accessibilityLiveRegion="polite">
      <Text style={s.error}>
        {failure.kind === "generic" ? ts("confirmError") : ts(`confirmErrors.${failure.kind}`)}
      </Text>
      {failure.ref && process.env.EXPO_PUBLIC_ENV !== "production" ? (
        <Text style={s.errorRef}>{ts("confirmErrorRef", { ref: failure.ref })}</Text>
      ) : null}
    </View>
  );
}

function SmallGhost({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[s.ghostBtn, disabled && { opacity: 0.5 }]}
    >
      <Text style={s.ghostText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 4, marginBottom: 4, lineHeight: 20, fontFamily: FONT.adultRegular },
  label: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2, marginTop: 16, marginBottom: 9 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  chip: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, minHeight: TARGET.min, justifyContent: "center" },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2 },
  chipTextOn: { color: C.primary },
  chipSm: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, minHeight: 40, justifyContent: "center" },
  chipGrade: { minWidth: 44, alignItems: "center" },
  chipSmText: { fontWeight: "800", fontSize: 13, color: C.slateInk2 },
  noteBox: { flexDirection: "row", alignItems: "flex-start", gap: 9, backgroundColor: C.tealWash, borderRadius: RADIUS.md, padding: 12, marginTop: 16 },
  noteText: { flex: 1, fontSize: 12.5, color: C.teal, fontWeight: "600", lineHeight: 18 },
  grid2: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  fieldHalf: { flexBasis: "47%", flexGrow: 1 },
  fieldLabel: { fontWeight: "800", fontSize: 12, color: C.slateMuted, marginBottom: 5 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  privacyRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 9 },
  privacyText: { flex: 1, fontSize: 12, color: C.slateMuted, fontWeight: "600" },
  findBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1.5, borderColor: C.primary, backgroundColor: C.primaryWash, borderRadius: RADIUS.md, minHeight: TARGET.min, paddingHorizontal: 16, marginTop: 14 },
  findText: { fontWeight: "800", fontSize: 14, color: C.primary },
  searchingRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 12 },
  searchingText: { fontSize: 13, color: C.slateMuted, fontWeight: "700" },
  warnBox: { borderWidth: 1, borderColor: C.warnBorderSand, backgroundColor: C.warnWash, borderRadius: RADIUS.md, padding: 13, marginTop: 12 },
  warnText: { fontSize: 13, color: C.warnInk, fontWeight: "700", lineHeight: 18 },
  rowGap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  ghostBtn: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 13, minHeight: 40, justifyContent: "center" },
  ghostText: { fontWeight: "800", fontSize: 13, color: C.slateInk2 },
  candHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15.5, color: C.slateInk, marginBottom: 8 },
  cand: { borderWidth: 1.5, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, padding: 13, minHeight: TARGET.min },
  candOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  candRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  candName: { fontWeight: "800", fontSize: 14.5, color: C.slateInk },
  candNameOn: { color: C.primary },
  radioOff: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.slateBorder, backgroundColor: C.card },
  radioOn: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  selectedTag: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  selectedTagText: { fontWeight: "800", fontSize: 12.5, color: C.primary },
  summaryBox: { borderWidth: 1.5, borderColor: C.primary, backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 14, marginTop: 18 },
  summaryEyebrow: { fontWeight: "800", fontSize: 11, color: C.primary, letterSpacing: 0.8, textTransform: "uppercase" },
  summaryName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.slateInk, marginTop: 3 },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginTop: 7 },
  summaryKey: { fontWeight: "700", fontSize: 12.5, color: C.slateMuted },
  summaryVal: { fontWeight: "800", fontSize: 12.5, color: C.slateInk2, flexShrink: 1, textAlign: "right" },
  statusWrap: { alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 32 },
  statusChecking: { fontSize: 13.5, color: C.slateMuted, fontWeight: "700" },
  statusBox: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 14, marginTop: 14 },
  statusBoxConnected: { borderColor: C.successBorder, backgroundColor: C.successWash },
  statusEyebrow: { fontWeight: "800", fontSize: 11, color: C.slateMuted, letterSpacing: 0.8, textTransform: "uppercase" },
  statusHead: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16.5, color: C.slateInk, marginTop: 2 },
  statusLine: { fontSize: 13.5, color: C.slateInk2, fontWeight: "700", marginTop: 6, lineHeight: 19 },
  statusDim: { fontSize: 12.5, color: C.slateMuted, fontWeight: "600", marginTop: 4, lineHeight: 18 },
  statusUnverified: { fontSize: 12.5, color: C.warnInk, fontWeight: "700", marginTop: 10, lineHeight: 18 },
  statusHint: { fontSize: 12.5, color: C.slateMuted, marginTop: 10, lineHeight: 18, fontFamily: FONT.adultRegular },
  candRegion: { fontSize: 12.5, color: C.slateMuted, fontWeight: "700" },
  candBadge: { fontSize: 12, fontWeight: "800", marginTop: 3 },
  candSchool: { fontSize: 12.5, color: C.slateMuted, marginTop: 2 },
  candSource: { fontSize: 11.5, color: C.slateMutedLight, fontWeight: "600", marginTop: 4 },
  noneBtn: { minHeight: TARGET.min, justifyContent: "center", marginTop: 4 },
  noneText: { fontWeight: "800", fontSize: 13, color: C.primary },
  noMatchBox: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 14, marginTop: 12 },
  noMatchTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15, color: C.slateInk },
  noMatchBody: { fontSize: 13, color: C.slateMuted, marginTop: 4, lineHeight: 19, fontFamily: FONT.adultRegular },
  previewBox: { borderWidth: 1, borderColor: C.primaryBorderSoft, backgroundColor: C.primaryWash2, borderRadius: RADIUS.md, padding: 12, marginTop: 14 },
  previewText: { fontSize: 13, color: C.slateInk, fontWeight: "700", lineHeight: 19 },
  previewDim: { color: C.slateMuted, fontWeight: "600" },
  hint: { fontSize: 11.5, color: C.slateMutedLight, marginTop: 6 },
  consent: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18, minHeight: TARGET.min },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontSize: 13, color: C.slateInk2, fontWeight: "600", lineHeight: 18 },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13.5, marginTop: 12 },
  errorRef: { color: C.slateMuted, fontWeight: "600", fontSize: 11.5, marginTop: 4 },
  skipBtn: { alignItems: "center", padding: 14, marginTop: 6, minHeight: TARGET.min, justifyContent: "center" },
  skipText: { fontWeight: "800", fontSize: 13.5, color: C.slateMuted },
});
