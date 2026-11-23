import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import {
  EDUCATION_SCHOOLING_MODES,
  EDUCATION_SCHEDULE_RHYTHMS,
  EDUCATION_CURRICULUM_FRAMEWORKS,
  EDUCATION_SUBJECTS,
  EDUCATION_SCHOOL_BOUND_MODES,
  academicYearOptions,
} from "@/lib/assessment/constructs";
import { SchoolStep, type CollectedSchoolBinding } from "@mobile/components/onboarding/SchoolStep";

/**
 * Mobile education-context step (CTX program) — the Parent Assessment's
 * FIRST step, web EducationContextSection parity on the plain-value answer
 * track. The ONE onboarding surface that asks the schooling mode:
 *
 *  - closed vocabularies only (shared with web constructs.ts); values are
 *    stored as PLAIN strings under `educationContext.EDU-*` keys, so the
 *    same BFF submit route runs the SAME canonical projection for both
 *    clients — no divergent capture or projection logic exists;
 *  - the embedded SchoolStep runs in `collect` variant with the mode
 *    SUPPLIED (no second mode selector); homeschool / not_in_school /
 *    unknown never see a district search;
 *  - EDU-SCHOOL / EDU-SUBJECTS are structured JSON strings written only by
 *    this UI; clearing writes "" (an explicit cleared value — PATCH merges,
 *    so omission would silently keep stale state);
 *  - confirmation is an explicit checkbox; unchecked = honestly unconfirmed.
 *
 * Copy resolves from the SAME web i18n catalogs (assessmentEcosystem.*).
 */

export const EDU_SECTION_KEY = "educationContext";
export const EDU_IDS = [
  "EDU-MODE",
  "EDU-YEAR",
  "EDU-RHYTHM",
  "EDU-FRAME",
  "EDU-SCHOOL",
  "EDU-SUBJECTS",
  "EDU-CONFIRM",
] as const;

export type EduBag = Partial<Record<(typeof EDU_IDS)[number], string>>;

/** Parse an EDU-SUBJECTS JSON string; [] on absence or bad JSON. */
export function parseSubjectMap(v: string | undefined): Array<{ subject: string; source: "school" | "home" }> {
  if (!v || !v.trim()) return [];
  try {
    const parsed = JSON.parse(v) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: Array<{ subject: string; source: "school" | "home" }> = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as { subject?: unknown; source?: unknown };
      if (typeof rec.subject === "string" && (rec.source === "school" || rec.source === "home")) {
        out.push({ subject: rec.subject, source: rec.source });
      }
    }
    return out;
  } catch {
    return [];
  }
}

/** Parse an EDU-SCHOOL JSON string; null on absence or bad JSON. */
export function parseSchoolBinding(v: string | undefined): Partial<CollectedSchoolBinding> | null {
  if (!v || !v.trim()) return null;
  try {
    const parsed = JSON.parse(v) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Partial<CollectedSchoolBinding>;
  } catch {
    return null;
  }
}

/**
 * Local completeness for the step's Continue (bare EDU-* ids with a problem).
 * Mirrors the server's mode-dependent 422 problems so the parent never
 * round-trips to hit them: mode is required; a CONFIRMED school-bound
 * context needs a binding; hybrid needs ≥1 subject mapping.
 */
export function validateEduBag(bag: EduBag): string[] {
  const problems: string[] = [];
  const mode = (bag["EDU-MODE"] ?? "").trim();
  if (!mode) problems.push("EDU-MODE");
  const bound = EDUCATION_SCHOOL_BOUND_MODES.has(mode);
  const confirmed = bag["EDU-CONFIRM"] === "confirm_accurate";
  const binding = parseSchoolBinding(bag["EDU-SCHOOL"]);
  const hasBinding = !!binding && (!!binding.districtId || !!binding.externalSchool?.name);
  if (bound && confirmed && !hasBinding) problems.push("EDU-SCHOOL");
  if (mode === "hybrid" && parseSubjectMap(bag["EDU-SUBJECTS"]).length === 0) {
    problems.push("EDU-SUBJECTS");
  }
  return problems;
}

export function EducationContextStep({
  learnerId,
  who,
  bag,
  set,
  errors,
}: {
  learnerId: string;
  who: string;
  /** Bare EDU-* id → plain stored value ("" = explicitly cleared). */
  bag: EduBag;
  /** Write one bare id; "" clears (PATCH merge semantics — never omit). */
  set: (id: (typeof EDU_IDS)[number], value: string) => void;
  /** Bare ids currently flagged (local validation or server 422 missing[]). */
  errors: ReadonlySet<string>;
}) {
  const ti = useTranslations("assessmentEcosystem.instrument");
  const te = useTranslations("assessmentEcosystem.educationSection");

  const mode = (bag["EDU-MODE"] ?? "").trim();
  const schoolBound = EDUCATION_SCHOOL_BOUND_MODES.has(mode);
  const confirmed = bag["EDU-CONFIRM"] === "confirm_accurate";
  const years = React.useMemo(() => academicYearOptions(), []);
  const subjects = parseSubjectMap(bag["EDU-SUBJECTS"]);

  // Rehydrated binding for the embedded collect form's prefill — frozen at
  // the FIRST render where the school block is actually applicable. On a
  // resumed draft that render happens only after AssessmentForm's async
  // hydration (mode arrives with it), so the prefill sees the saved
  // binding; a mount-time snapshot would freeze the pre-hydration empty bag
  // and SchoolStep's report effect would then "" -clear the saved cell.
  const initialBindingRef = React.useRef<ReturnType<typeof parseSchoolBinding> | undefined>(
    undefined,
  );
  if (schoolBound && initialBindingRef.current === undefined) {
    initialBindingRef.current = parseSchoolBinding(bag["EDU-SCHOOL"]);
  }
  const initialBinding = initialBindingRef.current ?? null;

  const pickMode = (m: string) => {
    set("EDU-MODE", m);
    // Inapplicable structured cells are EXPLICITLY cleared, never left stale.
    if (!EDUCATION_SCHOOL_BOUND_MODES.has(m)) set("EDU-SCHOOL", "");
    if (m !== "hybrid") set("EDU-SUBJECTS", "");
  };

  const setSubject = (subject: string, source: "school" | "home" | null) => {
    const next = subjects.filter((e) => e.subject !== subject);
    if (source) next.push({ subject, source });
    set("EDU-SUBJECTS", next.length ? JSON.stringify(next) : "");
  };

  // Latest bag/set behind refs so handleCollect stays identity-stable (a new
  // identity per render would re-fire the collect effect and loop).
  const bagRef = React.useRef(bag);
  bagRef.current = bag;
  const setRef = React.useRef(set);
  setRef.current = set;
  const handleCollect = React.useCallback((binding: CollectedSchoolBinding | null) => {
    const next = binding ? JSON.stringify(binding) : "";
    if ((bagRef.current["EDU-SCHOOL"] ?? "") === next) return;
    setRef.current("EDU-SCHOOL", next);
  }, []);

  const q = (id: string, children: React.ReactNode, errored?: boolean) => (
    <View style={{ marginTop: 18 }}>
      <Text style={s.qLabel}>{ti(`q.parent.educationContext.${id}.stem`, { name: who })}</Text>
      {children}
      {errored ? <Text style={s.fieldErr}>{te("needsAnswer")}</Text> : null}
    </View>
  );

  const chipRow = (
    opts: readonly string[],
    selected: (opt: string) => boolean,
    onPress: (opt: string) => void,
    label: (opt: string) => string,
  ) => (
    <View style={s.wrap}>
      {opts.map((opt) => {
        const on = selected(opt);
        return (
          <Pressable
            key={opt}
            onPress={() => onPress(opt)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            style={[s.chip, on && s.chipOn]}
          >
            <Text style={[s.chipText, on && s.chipTextOn]}>{label(opt)}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View>
      <Text style={s.eyebrow}>
        {ti("sections.parent.educationContext.eyebrow", { name: who }).toUpperCase()}
      </Text>
      <Text style={s.title}>{ti("sections.parent.educationContext.title", { name: who })}</Text>
      <Text style={s.sub}>{ti("sections.parent.educationContext.sub", { name: who })}</Text>

      {/* EDU-MODE — the ONLY schooling-mode question anywhere in onboarding. */}
      {q(
        "EDU-MODE",
        chipRow(
          EDUCATION_SCHOOLING_MODES,
          (m) => mode === m,
          pickMode,
          (m) => ti(`opts.${m}`),
        ),
        errors.has("EDU-MODE"),
      )}

      {/* EDU-YEAR — closed year chips (tap again to clear). */}
      {q(
        "EDU-YEAR",
        chipRow(
          years,
          (y) => bag["EDU-YEAR"] === y,
          (y) => set("EDU-YEAR", bag["EDU-YEAR"] === y ? "" : y),
          (y) => y.replace("-", "–"),
        ),
        errors.has("EDU-YEAR"),
      )}

      {/* EDU-RHYTHM */}
      {q(
        "EDU-RHYTHM",
        chipRow(
          EDUCATION_SCHEDULE_RHYTHMS,
          (r) => bag["EDU-RHYTHM"] === r,
          (r) => set("EDU-RHYTHM", bag["EDU-RHYTHM"] === r ? "" : r),
          (r) => ti(`opts.${r}`),
        ),
        errors.has("EDU-RHYTHM"),
      )}

      {/* EDU-FRAME (optional) */}
      {q(
        "EDU-FRAME",
        chipRow(
          EDUCATION_CURRICULUM_FRAMEWORKS,
          (f) => bag["EDU-FRAME"] === f,
          (f) => set("EDU-FRAME", bag["EDU-FRAME"] === f ? "" : f),
          (f) => ti(`opts.${f}`),
        ),
      )}

      {/* EDU-SCHOOL — embedded details ONLY for school-bound modes; the
          non-bound modes get the honest no-school note, never a search. */}
      {mode
        ? q(
            "EDU-SCHOOL",
            schoolBound ? (
              <View style={{ marginTop: 4 }}>
                <SchoolStep
                  variant="collect"
                  fixedMode={mode}
                  learnerId={learnerId}
                  who={who}
                  initialBinding={initialBinding}
                  onCollect={handleCollect}
                />
              </View>
            ) : (
              <View style={s.noteBox}>
                <Icon name="lock" size={15} color={C.teal} />
                <Text style={s.noteText}>{te("schoolNaNote")}</Text>
              </View>
            ),
            errors.has("EDU-SCHOOL"),
          )
        : null}

      {/* EDU-SUBJECTS — hybrid only: the first subject-source mapping. */}
      {mode === "hybrid"
        ? q(
            "EDU-SUBJECTS",
            <View>
              <Text style={s.hint}>{te("subjectsHint")}</Text>
              <Text style={s.progressText} accessibilityLiveRegion="polite">
                {te("subjectsProgress", {
                  mapped: subjects.length,
                  total: EDUCATION_SUBJECTS.length,
                })}
              </Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {EDUCATION_SUBJECTS.map((subject) => {
                  const entry = subjects.find((e) => e.subject === subject);
                  return (
                    <View key={subject} style={s.subjectRow}>
                      <Text style={s.subjectName}>{ti(`opts.${subject}`)}</Text>
                      <View style={s.subjectToggles} accessibilityRole="radiogroup" accessibilityLabel={ti(`opts.${subject}`)}>
                        {(["school", "home"] as const).map((source) => {
                          const on = entry?.source === source;
                          return (
                            <Pressable
                              key={source}
                              onPress={() => setSubject(subject, on ? null : source)}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: on, checked: on }}
                              style={[s.chipSm, on && s.chipOn]}
                            >
                              <Text style={[s.chipSmText, on && s.chipTextOn]}>
                                {te(source === "school" ? "subjectSchool" : "subjectHome")}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>,
            errors.has("EDU-SUBJECTS"),
          )
        : null}

      {/* EDU-CONFIRM — explicit act; unchecked = honestly unconfirmed. */}
      {q(
        "EDU-CONFIRM",
        <View>
          <Pressable
            testID="edu-confirm-checkbox"
            onPress={() => set("EDU-CONFIRM", confirmed ? "" : "confirm_accurate")}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: confirmed }}
            style={s.consent}
          >
            <View style={[s.check, confirmed && { backgroundColor: C.primary, borderColor: C.primary }]}>
              {confirmed ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}
            </View>
            <Text style={s.consentText}>{te("confirmLabel")}</Text>
          </Pressable>
          <Text style={s.hint}>{te("confirmHint")}</Text>
        </View>,
        errors.has("EDU-CONFIRM"),
      )}
    </View>
  );
}

const s = StyleSheet.create({
  eyebrow: { fontWeight: "800", fontSize: 11, color: C.teal, letterSpacing: 1, marginBottom: 6 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 26, color: C.slateInk },
  sub: { fontSize: 14.5, color: C.slateMuted, marginTop: 6, lineHeight: 21, fontFamily: FONT.adultRegular },
  qLabel: { fontFamily: FONT.heading, fontWeight: "600", fontSize: 18, color: C.slateInk, marginBottom: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  chip: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, minHeight: TARGET.min, justifyContent: "center" },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2 },
  chipTextOn: { color: C.primary },
  chipSm: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 8, minHeight: 38, justifyContent: "center" },
  chipSmText: { fontWeight: "800", fontSize: 13, color: C.slateInk2 },
  noteBox: { flexDirection: "row", alignItems: "flex-start", gap: 9, backgroundColor: C.tealWash, borderRadius: RADIUS.md, padding: 12 },
  noteText: { flex: 1, fontSize: 12.5, color: C.teal, fontWeight: "600", lineHeight: 18 },
  hint: { fontSize: 12.5, color: C.slateMuted, lineHeight: 18, fontFamily: FONT.adultRegular, marginTop: 6 },
  progressText: { fontWeight: "800", fontSize: 12.5, color: C.slateMutedLight, marginTop: 6 },
  subjectRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, borderWidth: 1.5, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.lg, paddingHorizontal: 13, paddingVertical: 9 },
  subjectName: { flex: 1, fontWeight: "800", fontSize: 14, color: C.slateInk },
  subjectToggles: { flexDirection: "row", gap: 7 },
  consent: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: TARGET.min },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontSize: 13.5, color: C.slateInk2, fontWeight: "700", lineHeight: 19 },
  fieldErr: { color: C.dangerInk, fontWeight: "700", fontSize: 13, marginTop: 8 },
});
