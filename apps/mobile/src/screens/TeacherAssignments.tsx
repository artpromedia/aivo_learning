import * as React from "react";
import { View, Pressable, ActivityIndicator, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, TARGET, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { PointsGradebook } from "@mobile/shared";
import type { GradeAssignment, GradeCategory, GradePolicy, GradeScoreRow } from "@/lib/contracts/types";
import { masteryColor } from "@/lib/grade";
import { formatDate } from "@/lib/time";
import { parseDueDateInput } from "@mobile/lib/readinessDisplay";
import { useData } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { FieldError, type Res } from "@mobile/components/StateKit";
import { MobileCard, MobileField, MobileState } from "@mobile/components/mobile-foundation";
import { AdaptiveAssignmentsSection } from "@mobile/components/adaptiveAssignments";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";

/**
 * Teacher → assignments (web parity: /teacher/assignments). Full write
 * parity with the web page against the same family-svc gradebook routes:
 *
 *   • weighted grade categories — add / rename+reweight / delete (two-tap);
 *   • point-based assignments — create / edit / delete, with the category
 *     picker (incl. Uncategorized), max-points and a round-trip-validated
 *     YYYY-MM-DD due date (parseDueDateInput — 2026-02-31 is rejected, never
 *     silently rolled into March);
 *   • per-learner score + feedback entry for the EXACT assignment tapped,
 *     persisted in ONE bulk saveAssignmentScores call — success is the
 *     server's confirmed row count, never assumed;
 *   • the computed weighted/letter gradebook (getPointsGradebook), refreshed
 *     after every confirmed write.
 *
 * Failures render the api error envelope's message (family-svc unavailable
 * included) and keep the teacher's draft in place — no fake success, no queue.
 */
export function TeacherAssignments({ tablet }: { tablet?: boolean }) {
  const t = useTranslations("mobile.pages.teacherAssignments");
  const categories = useData<GradeCategory[]>(() => api.listGradeCategories(), [], []);
  const assignments = useData<GradeAssignment[]>(() => api.listGradeAssignments(), [], []);
  const grades = useData<PointsGradebook>(() => api.getPointsGradebook(), [], { categories: [], learners: [] });
  // Grade weighting policy (web /teacher/assignments parity, board 1c): the
  // category editor renders and gates by the SERVER's weight mode — never a
  // local assumption. `relative` mirrors the web page's fallback.
  const policyR = useData<GradePolicy>(() => api.getGradePolicy(), [], { weightMode: "relative", source: "fallback" });
  const weightMode = policyR.data?.weightMode ?? "relative";
  const [scoreFor, setScoreFor] = React.useState<GradeAssignment | null>(null);

  const cats = categories.data ?? [];
  const catName = (id?: string | null) => cats.find((c) => c.id === id)?.name ?? t("uncategorized");
  const reloadAll = () => { categories.reload(); assignments.reload(); grades.reload(); };

  if (scoreFor) {
    return <ScoreEntry assignment={scoreFor} tablet={tablet} onBack={() => setScoreFor(null)} onSaved={reloadAll} />;
  }

  return (
    <View>
      <Text style={s.title} accessibilityRole="header">{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      <View style={tablet ? s.cols : s.stack}>
        <View style={tablet ? s.colLeft : undefined}>
          <CategoriesPanel r={categories} weightMode={weightMode} onChanged={reloadAll} />
        </View>
        <View style={tablet ? s.colRight : s.stack}>
          <AdaptiveAssignmentsSection />
          <AssignmentsPanel r={assignments} cats={cats} catName={catName} onChanged={reloadAll} onEnterScores={setScoreFor} />
          <GradesPanel r={grades} tablet={tablet} />
        </View>
      </View>
    </View>
  );
}

/** Weighted grade categories: list + add + inline edit + two-tap delete. */
function CategoriesPanel({ r, weightMode, onChanged }: {
  r: Res<GradeCategory[]>;
  weightMode: GradePolicy["weightMode"];
  onChanged: () => void;
}) {
  const t = useTranslations("mobile.pages.teacherAssignments");
  const errorText = useErrorText();
  const tw = useTranslations("teacher.assignments");
  const ta = useTranslations("common.actions");
  const tv = useTranslations("common.validation");

  const [name, setName] = React.useState("");
  const [weight, setWeight] = React.useState("1");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  const [editVersion, setEditVersion] = React.useState<string>();
  const [editId, setEditId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editWeight, setEditWeight] = React.useState("1");
  const [editTouched, setEditTouched] = React.useState(false);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);

  const weightNum = Number(weight);
  const nameOk = name.trim().length > 0;
  const weightOk = weight.trim() !== "" && Number.isFinite(weightNum) && weightNum > 0;
  const editWeightNum = Number(editWeight);
  const editNameOk = editName.trim().length > 0;
  const editWeightOk = editWeight.trim() !== "" && Number.isFinite(editWeightNum) && editWeightNum > 0;

  // Live weight totals (web WeightTotalBar parity, board 1c): the drafted row
  // value counts, so the bar and the percent_100 save gate reflect what WOULD
  // be saved. `relative` mode never blocks — each category's share is its
  // weight out of the total.
  const list = r.data ?? [];
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const liveTotal = round2(
    list.reduce(
      (sum, c) => sum + (editId === c.id && editWeightOk ? editWeightNum : c.weight),
      0,
    ),
  );
  const pct = weightMode === "percent_100";
  const pctBlocked = pct && liveTotal !== 100;

  const add = async () => {
    setTouched(true);
    if (!nameOk || !weightOk || busy) return;
    // percent_100 policy: the category set must land on exactly 100 counting
    // the new row — blocked with the named reason, draft kept.
    if (pct && round2(liveTotal + weightNum) !== 100) {
      setErr(tw("saveNeeds100"));
      return;
    }
    setBusy("add");
    setErr(null);
    const res = await api.createGradeCategory({ name: name.trim(), weight: weightNum });
    setBusy(null);
    if (res.status === "success") { setName(""); setWeight("1"); setTouched(false); onChanged(); }
    else setErr(errorText(res.error, tv("saveFailed")));
  };

  const startEdit = (c: GradeCategory) => {
    setEditVersion(c.updatedAt);
    setEditId(c.id); setEditName(c.name); setEditWeight(String(c.weight)); setEditTouched(false); setConfirmId(null); setErr(null);
  };

  const saveEdit = async (id: string) => {
    setEditTouched(true);
    if (!editNameOk || !editWeightOk || busy) return;
    // percent_100 policy: saving is allowed only when the resulting total is
    // exactly 100 (the bar above names the delta) — draft kept.
    if (pctBlocked) {
      setErr(tw("saveNeeds100"));
      return;
    }
    setBusy(`save:${id}`);
    setErr(null);
    const res = await api.updateGradeCategory(id, { name: editName.trim(), weight: editWeightNum }, { ifMatch: editVersion });
    setBusy(null);
    if (res.status === "success") { setEditId(null); onChanged(); }
    else setErr(errorText(res.error, tv("saveFailed")));
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(`del:${id}`);
    setErr(null);
    const res = await api.deleteGradeCategory(id);
    setBusy(null);
    setConfirmId(null);
    if (res.status === "success") onChanged();
    else setErr(errorText(res.error, tv("saveFailed")));
  };

  return (
    <MobileCard>
      <Text style={s.cardTitle} accessibilityRole="header">{tw("categories")}</Text>
      {r.status === "loading" ? <MobileState kind="loading" /> : null}
      {r.status === "error" ? <MobileState kind="unavailable" onRetry={r.reload} /> : null}
      {/* Policy-aware weight bar (board 1c): percent_100 shows the live total
          + the named delta and gates saves; relative states the share rule.
          Hidden until at least one category exists (matrix: 1c empty). */}
      {r.status === "success" && list.length > 0 ? (
        pct ? (
          <View
            style={[s.weightBar, pctBlocked ? s.weightBarOff : s.weightBarOk]}
            accessibilityLiveRegion="polite"
          >
            <Text style={pctBlocked ? s.weightBarTextOff : s.weightBarTextOk}>
              {tw("weightBar.liveTotal", { total: liveTotal })}
              {" · "}
              {!pctBlocked
                ? tw("weightBar.ok")
                : liveTotal < 100
                  ? tw("weightBar.addDelta", { delta: round2(100 - liveTotal) })
                  : tw("weightBar.removeDelta", { delta: round2(liveTotal - 100) })}
            </Text>
          </View>
        ) : (
          <Text style={s.weightNote}>{tw("weightBar.relativeNote", { total: liveTotal })}</Text>
        )
      ) : null}
      {r.status === "success" ? (
        (r.data ?? []).length === 0 ? (
          <Text style={s.emptyText}>{t("categoriesEmpty")}</Text>
        ) : (
          <View style={{ gap: SPACE.sm }}>
            {(r.data ?? []).map((c) => editId === c.id ? (
              <View key={c.id} style={s.formBox}>
                <MobileField label={t("categoryNameLabel")}
                  value={editName}
                  onChangeText={setEditName}
                  editable={busy == null}
                  accessibilityLabel={t("categoryNameLabel")}
                  style={[s.input, editTouched && !editNameOk && s.inputBad]}
                />
                {editTouched && !editNameOk ? <FieldError>{t("categoryNameRequired")}</FieldError> : null}
                <MobileField label={tw("weight")}
                  value={editWeight}
                  onChangeText={setEditWeight}
                  editable={busy == null}
                  keyboardType="numeric"
                  accessibilityLabel={tw("weight")}
                  style={[s.input, editTouched && !editWeightOk && s.inputBad]}
                />
                {editTouched && !editWeightOk ? <FieldError>{t("weightInvalid")}</FieldError> : null}
                <View style={s.btnRow}>
                  <Pressable onPress={() => setEditId(null)} accessibilityRole="button" style={s.ghostBtn}>
                    <Text style={s.ghostBtnText}>{ta("cancel")}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void saveEdit(c.id)}
                    disabled={busy != null}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy != null }}
                    style={[s.primaryBtn, busy === `save:${c.id}` && { opacity: 0.7 }]}
                  >
                    {busy === `save:${c.id}` ? <ActivityIndicator color="#fff" /> : null}
                    <Text style={s.primaryBtnText}>{busy === `save:${c.id}` ? t("saving") : ta("save")}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View key={c.id} style={s.catRow}>
                <Text style={s.catName} numberOfLines={1}>{c.name}</Text>
                <Text style={s.catWeight}>{t("weightTimes", { weight: c.weight })}</Text>
                {/* Relative policy: each category's effective share (web
                    CategoryEditorRow parity). */}
                {!pct && liveTotal > 0 ? (
                  <Text style={s.catShare}>{tw("effectiveShare", { share: Math.round((c.weight / liveTotal) * 100) })}</Text>
                ) : null}
                <Pressable
                  onPress={() => startEdit(c)}
                  accessibilityRole="button"
                  accessibilityLabel={t("editCategoryA11y", { name: c.name })}
                  style={s.miniBtn}
                >
                  <Text style={s.miniBtnText}>{ta("edit")}</Text>
                </Pressable>
                {confirmId === c.id ? (
                  <>
                    <Pressable onPress={() => setConfirmId(null)} accessibilityRole="button" style={s.miniBtn}>
                      <Text style={s.miniBtnText}>{ta("cancel")}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void remove(c.id)}
                      disabled={busy != null}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: busy != null }}
                      accessibilityLabel={t("deleteCategoryA11y", { name: c.name })}
                      style={[s.miniBtn, s.miniBtnDanger]}
                    >
                      <Text style={s.miniBtnDangerText}>{busy === `del:${c.id}` ? t("saving") : t("confirmDelete")}</Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    onPress={() => setConfirmId(c.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t("deleteCategoryA11y", { name: c.name })}
                    style={[s.miniBtn, s.miniBtnDanger]}
                  >
                    <Text style={s.miniBtnDangerText}>{ta("delete")}</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )
      ) : null}

      <View style={s.addBox}>
        <MobileField label={tw("addCategory")}
          value={name}
          onChangeText={setName}
          editable={busy == null}
          accessibilityLabel={t("categoryNameLabel")}
          placeholder={t("categoryNameLabel")}
          placeholderTextColor={C.muted}
          style={[s.input, touched && !nameOk && s.inputBad]}
        />
        {touched && !nameOk ? <FieldError>{t("categoryNameRequired")}</FieldError> : null}
        <MobileField label={tw("weight")}
          value={weight}
          onChangeText={setWeight}
          editable={busy == null}
          keyboardType="numeric"
          accessibilityLabel={tw("weight")}
          style={[s.input, touched && !weightOk && s.inputBad]}
        />
        {touched && !weightOk ? <FieldError>{t("weightInvalid")}</FieldError> : null}
        <Pressable
          onPress={() => void add()}
          disabled={busy != null}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy != null }}
          style={[s.primaryBtn, { marginTop: 10 }, busy === "add" && { opacity: 0.7 }]}
        >
          {busy === "add" ? <ActivityIndicator color="#fff" /> : null}
          <Text style={s.primaryBtnText}>{busy === "add" ? t("saving") : ta("add")}</Text>
        </Pressable>
      </View>

      {err ? (
        <View accessibilityLiveRegion="polite" style={s.errorBox}><Text style={s.errorText}>{err}</Text></View>
      ) : null}
    </MobileCard>
  );
}

/** Assignments: list + create + inline edit + two-tap delete + score entry. */
function AssignmentsPanel({ r, cats, catName, onChanged, onEnterScores }: {
  r: Res<GradeAssignment[]>;
  cats: GradeCategory[];
  catName: (id?: string | null) => string;
  onChanged: () => void;
  onEnterScores: (a: GradeAssignment) => void;
}) {
  const t = useTranslations("mobile.pages.teacherAssignments");
  const errorText = useErrorText();
  const tw = useTranslations("teacher.assignments");
  const ta = useTranslations("common.actions");
  const tv = useTranslations("common.validation");
  const { locale } = useLocale();
  const [formFor, setFormFor] = React.useState<"new" | GradeAssignment | null>(null);
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const list = r.data ?? [];

  const remove = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setErr(null);
    const res = await api.deleteGradeAssignment(id);
    setBusyId(null);
    setConfirmId(null);
    if (res.status === "success") onChanged();
    else setErr(errorText(res.error, tv("saveFailed")));
  };

  return (
    <MobileCard>
      <View style={s.panelHead}>
        <Text style={s.cardTitle} accessibilityRole="header">{t("title")}</Text>
        <Pressable
          onPress={() => setFormFor(formFor === "new" ? null : "new")}
          accessibilityRole="button"
          accessibilityState={{ expanded: formFor === "new" }}
          style={s.primaryBtnSm}
        >
          <Text style={s.primaryBtnText}>{tw("newAssignment")}</Text>
        </Pressable>
      </View>
      <Text style={s.meta} testID="teacher-assignments-gradebook-badge">{t("gradebookRecordBadge")}</Text>

      {formFor === "new" ? (
        <AssignmentForm cats={cats} onDone={() => { setFormFor(null); onChanged(); }} onCancel={() => setFormFor(null)} />
      ) : null}

      {r.status === "loading" ? <MobileState kind="loading" /> : null}
      {r.status === "error" ? <MobileState kind="unavailable" onRetry={r.reload} /> : null}
      {r.status === "success" && list.length === 0 ? <Text style={s.emptyText}>{tw("noAssignments")}</Text> : null}
      {list.length > 0 ? (
        <View style={{ gap: SPACE.sm }}>
          {list.map((a) => (formFor !== null && formFor !== "new" && formFor.id === a.id) ? (
            <AssignmentForm
              key={a.id}
              initial={a}
              cats={cats}
              onDone={() => { setFormFor(null); onChanged(); }}
              onCancel={() => setFormFor(null)}
            />
          ) : (
            <View key={a.id} style={s.asgRow}>
              <View style={{ minWidth: 0 }}>
                <Text style={s.asgTitle} numberOfLines={1}>{a.title || t("assignmentFallback")}</Text>
                <Text style={s.meta}>
                  {[
                    catName(a.categoryId),
                    t("points", { count: a.maxPoints }),
                    a.dueDate ? t("due", { date: formatDate(a.dueDate, locale) }) : null,
                    typeof a.scoredCount === "number" && Number.isFinite(a.scoredCount) ? t("graded", { count: a.scoredCount }) : null,
                  ].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <View style={s.asgBtns}>
                <Pressable onPress={() => onEnterScores(a)} accessibilityRole="button" style={[s.miniBtn, s.miniBtnAccent]}>
                  <Text style={s.miniBtnAccentText}>{tw("enterScores")}</Text>
                </Pressable>
                <Pressable
                  onPress={() => { setFormFor(a); setConfirmId(null); }}
                  accessibilityRole="button"
                  accessibilityLabel={t("editAssignmentA11y", { title: a.title })}
                  style={s.miniBtn}
                >
                  <Text style={s.miniBtnText}>{ta("edit")}</Text>
                </Pressable>
                {confirmId === a.id ? (
                  <>
                    <Pressable onPress={() => setConfirmId(null)} accessibilityRole="button" style={s.miniBtn}>
                      <Text style={s.miniBtnText}>{ta("cancel")}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void remove(a.id)}
                      disabled={busyId != null}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: busyId != null }}
                      accessibilityLabel={t("deleteAssignmentA11y", { title: a.title })}
                      style={[s.miniBtn, s.miniBtnDanger]}
                    >
                      <Text style={s.miniBtnDangerText}>{busyId === a.id ? t("saving") : t("confirmDelete")}</Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    onPress={() => setConfirmId(a.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t("deleteAssignmentA11y", { title: a.title })}
                    style={[s.miniBtn, s.miniBtnDanger]}
                  >
                    <Text style={s.miniBtnDangerText}>{ta("delete")}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {err ? (
        <View accessibilityLiveRegion="polite" style={s.errorBox}><Text style={s.errorText}>{err}</Text></View>
      ) : null}
    </MobileCard>
  );
}

/** Create/edit form — same contract as the web NewAssignmentModal, plus edit. */
function AssignmentForm({ initial, cats, onDone, onCancel }: {
  initial?: GradeAssignment;
  cats: GradeCategory[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("mobile.pages.teacherAssignments");
  const errorText = useErrorText();
  const tw = useTranslations("teacher.assignments");
  const ta = useTranslations("common.actions");
  const tv = useTranslations("common.validation");
  const [title, setTitle] = React.useState(initial?.title ?? "");
  const [catId, setCatId] = React.useState<string>(initial?.categoryId ?? "");
  const [maxPointsInput, setMaxPointsInput] = React.useState(String(initial?.maxPoints ?? 100));
  const [dueInput, setDueInput] = React.useState(initial?.dueDate ? String(initial.dueDate).slice(0, 10) : "");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const titleOk = title.trim().length > 0;
  const maxNum = Number(maxPointsInput);
  const maxOk = maxPointsInput.trim() !== "" && Number.isFinite(maxNum) && maxNum > 0;
  // Round-trip calendar validation (shared helper): "" is a valid no-due-date,
  // anything else must be a REAL YYYY-MM-DD date.
  const due = parseDueDateInput(dueInput);

  const submit = async () => {
    setTouched(true);
    if (!titleOk || !maxOk || !due.ok || busy) return;
    setBusy(true);
    setErr(null);
    const input = { title: title.trim(), categoryId: catId || null, maxPoints: maxNum, dueDate: due.iso };
    const res = initial ? await api.updateGradeAssignment(initial.id, input, { ifMatch: initial.updatedAt }) : await api.createGradeAssignment(input);
    setBusy(false);
    if (res.status === "success") onDone();
    else setErr(errorText(res.error, tv("saveFailed")));
  };

  return (
    <View style={[s.formBox, { marginBottom: 10 }]}>
      <Text style={s.formTitle} accessibilityRole="header">{initial ? t("editAssignmentTitle") : tw("newAssignment")}</Text>

      <MobileField label={t("assignmentTitleLabel")}
        value={title}
        onChangeText={setTitle}
        editable={!busy}
        accessibilityLabel={t("assignmentTitleLabel")}
        style={[s.input, touched && !titleOk && s.inputBad]}
      />
      {touched && !titleOk ? <FieldError>{t("titleRequired")}</FieldError> : null}

      <Text style={[s.label, { marginTop: 10 }]}>{tw("category")}</Text>
      <View style={s.chipsWrap}>
        <Pressable
          onPress={() => setCatId("")}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ selected: catId === "" }}
          style={[s.chip, catId === "" && s.chipOn]}
        >
          <Text style={[s.chipText, catId === "" && s.chipTextOn]}>{t("uncategorized")}</Text>
        </Pressable>
        {cats.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => setCatId(c.id)}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ selected: catId === c.id }}
            style={[s.chip, catId === c.id && s.chipOn]}
          >
            <Text style={[s.chipText, catId === c.id && s.chipTextOn]}>{c.name}</Text>
          </Pressable>
        ))}
      </View>

      <MobileField label={tw("maxPoints")}
        value={maxPointsInput}
        onChangeText={setMaxPointsInput}
        editable={!busy}
        keyboardType="numeric"
        accessibilityLabel={tw("maxPoints")}
        style={[s.input, touched && !maxOk && s.inputBad]}
      />
      {touched && !maxOk ? <FieldError>{t("maxPointsInvalid")}</FieldError> : null}

      <MobileField label={tw("dueDate")}
        value={dueInput}
        onChangeText={setDueInput}
        editable={!busy}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={tw("dueDate")}
        placeholder={t("dueDatePlaceholder")}
        placeholderTextColor={C.muted}
        style={[s.input, touched && !due.ok && s.inputBad]}
      />
      {touched && !due.ok ? <FieldError>{t("dueInvalid")}</FieldError> : null}

      {err ? (
        <View accessibilityLiveRegion="polite" style={s.errorBox}><Text style={s.errorText}>{err}</Text></View>
      ) : null}

      <View style={s.btnRow}>
        <Pressable onPress={onCancel} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{ta("cancel")}</Text>
        </Pressable>
        <Pressable
          onPress={() => void submit()}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={[s.primaryBtn, busy && { opacity: 0.7 }]}
        >
          {busy ? <ActivityIndicator color="#fff" /> : null}
          <Text style={s.primaryBtnText}>{busy ? t("saving") : ta("save")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Score entry for ONE assignment: per-learner points + family-visible feedback, bulk-saved. */
function ScoreEntry({ assignment, tablet, onBack, onSaved }: {
  assignment: GradeAssignment;
  tablet?: boolean;
  onBack: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("mobile.pages.teacherAssignments");
  const errorText = useErrorText();
  const tw = useTranslations("teacher.assignments");
  const tv = useTranslations("common.validation");
  const tact = useTranslations("mobile.actions");

  const scores = useData<{ assignment: { id: string; title: string; maxPoints: number; scoreVersion?: string }; scores: GradeScoreRow[] }>(
    () => api.getAssignmentScores(assignment.id),
    [assignment.id],
    { assignment: { id: assignment.id, title: assignment.title, maxPoints: assignment.maxPoints }, scores: [] },
  );

  const [draft, setDraft] = React.useState<Record<string, { points: string; notes: string }>>({});
  const [saving, setSaving] = React.useState(false);
  const [saveErr, setSaveErr] = React.useState<string | null>(null);
  const [savedInfo, setSavedInfo] = React.useState<string | null>(null);
  const [leaveArmed, setLeaveArmed] = React.useState(false);

  // Seed (and re-seed after each confirmed save's reload) from the server rows.
  React.useEffect(() => {
    if (scores.status === "success" && scores.data) {
      const init: Record<string, { points: string; notes: string }> = {};
      for (const row of scores.data.scores) {
        init[row.learnerId] = { points: row.pointsEarned == null ? "" : String(row.pointsEarned), notes: row.notes ?? "" };
      }
      setDraft(init);
    }
  }, [scores.status, scores.data]);

  const rows: GradeScoreRow[] = scores.data?.scores ?? [];
  const maxPoints = scores.data?.assignment.maxPoints ?? assignment.maxPoints;

  // Blank means "not graded" (null); anything typed must be 0 <= points <= maxPoints.
  const errorFor = (learnerId: string): string | null => {
    const raw = (draft[learnerId]?.points ?? "").trim();
    if (raw === "") return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > maxPoints) return t("scoreRange", { max: maxPoints });
    return null;
  };
  const invalid = rows.some((row) => errorFor(row.learnerId) != null);

  const dirty = rows.some((row) => {
    const d = draft[row.learnerId];
    if (!d) return false;
    const basePoints = row.pointsEarned == null ? "" : String(row.pointsEarned);
    return d.points.trim() !== basePoints || d.notes !== (row.notes ?? "");
  });
  useUnsavedChanges("teacher-assignment-scores", dirty && !saving, t("unsavedScores"));

  const edit = (learnerId: string, patch: Partial<{ points: string; notes: string }>) => {
    setSavedInfo(null);
    setLeaveArmed(false);
    setDraft((d) => {
      const prev = d[learnerId] ?? { points: "", notes: "" };
      return { ...d, [learnerId]: { ...prev, ...patch } };
    });
  };

  const save = async () => {
    if (saving || invalid || scores.status !== "success" || rows.some((row) => !draft[row.learnerId])) return;
    setSaving(true);
    setSaveErr(null);
    const payload = rows.map((row) => {
      const d = draft[row.learnerId] ?? { points: "", notes: "" };
      const raw = d.points.trim();
      const notes = d.notes.trim();
      return { learnerId: row.learnerId, pointsEarned: raw === "" ? null : Number(raw), notes: notes === "" ? null : notes };
    });
    const res = await api.saveAssignmentScores(assignment.id, payload, { ifMatch: scores.data?.assignment.scoreVersion });
    setSaving(false);
    if (res.status === "success" && res.data?.saved === payload.length) {
      // Server-confirmed: surface the count the SERVER reports as written,
      // then refresh the rows and the computed gradebook.
      setSavedInfo(t("savedCount", { count: res.data?.saved ?? 0 }));
      scores.reload();
      onSaved();
    } else {
      // Nothing was claimed saved, so the draft stays exactly as typed.
      setSaveErr(errorText(res.error, tv("saveFailed")));
    }
  };

  const back = () => {
    if (dirty && !leaveArmed) { setLeaveArmed(true); return; }
    onBack();
  };

  return (
    <View style={tablet ? { maxWidth: 680 } : undefined}>
      <View style={s.scoreHead}>
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={tact("back")} style={s.miniBtn}>
          <Text style={s.miniBtnText}>{tact("back")}</Text>
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.title} numberOfLines={1}>{assignment.title || t("assignmentFallback")}</Text>
          <Text style={s.meta}>{tw("maxPoints")} · {t("points", { count: maxPoints })}</Text>
          <Text style={s.meta} testID="teacher-scores-gradebook-badge">{t("gradebookRecordBadge")}</Text>
        </View>
      </View>

      {leaveArmed ? (
        <View style={s.warnBox} accessibilityLiveRegion="polite">
          <Text style={s.warnText}>{tact("discardBody")}</Text>
          <View style={s.btnRow}>
            <Pressable onPress={() => setLeaveArmed(false)} accessibilityRole="button" style={s.ghostBtn}>
              <Text style={s.ghostBtnText}>{tact("discardCancel")}</Text>
            </Pressable>
            <Pressable onPress={onBack} accessibilityRole="button" style={[s.miniBtn, s.miniBtnDanger]}>
              <Text style={s.miniBtnDangerText}>{tact("discardConfirm")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <MobileCard>
        {scores.status === "loading" ? <MobileState kind="loading" /> : null}
        {scores.status === "error" ? <MobileState kind="unavailable" onRetry={scores.reload} /> : null}
        {scores.status === "success" && rows.length === 0 ? <Text style={s.emptyText}>{t("noRoster")}</Text> : null}
        {scores.status === "success" && rows.length > 0 ? (
          <View style={{ gap: 14 }}>
            {rows.map((row) => {
              const d = draft[row.learnerId] ?? { points: "", notes: "" };
              const rowErr = errorFor(row.learnerId);
              return (
                <View key={row.learnerId} style={s.scoreRow}>
                  <View style={s.scoreLine}>
                    <Text style={s.scoreName} numberOfLines={1}>{row.name}</Text>
                    <MobileField label={t("pointsFor", { name: row.name })}
                      value={d.points}
                      onChangeText={(v) => edit(row.learnerId, { points: v })}
                      editable={!saving}
                      keyboardType="numeric"
                      accessibilityLabel={t("pointsFor", { name: row.name })}
                      placeholder=""
                      placeholderTextColor={C.muted}
                      style={[s.input, s.pointsInput, rowErr != null && s.inputBad]}
                    />
                    <Text style={s.outOf}>{t("outOf", { max: maxPoints })}</Text>
                  </View>
                  {rowErr != null ? <FieldError>{rowErr}</FieldError> : null}
                  <MobileField label={t("notesFor", { name: row.name })}
                    value={d.notes}
                    onChangeText={(v) => edit(row.learnerId, { notes: v })}
                    editable={!saving}
                    multiline
                    accessibilityLabel={t("notesFor", { name: row.name })}
                    placeholder={t("notesLabel")}
                    placeholderTextColor={C.muted}
                    style={[s.input, s.notesInput]}
                  />
                  <Text style={s.meta} testID={`teacher-notes-visibility-${row.learnerId}`}>{t("notesFamilyVisibility")}</Text>
                </View>
              );
            })}

            {saveErr ? (
              <View accessibilityLiveRegion="polite" style={s.errorBox}><Text style={s.errorText}>{saveErr}</Text></View>
            ) : null}
            {savedInfo ? (
              <Text style={s.savedText} accessibilityLiveRegion="polite">{savedInfo}</Text>
            ) : null}

            <Pressable
              onPress={() => void save()}
              disabled={saving || invalid}
              accessibilityRole="button"
              accessibilityState={{ disabled: saving || invalid }}
              style={[s.primaryBtn, (saving || invalid) && { opacity: 0.6 }]}
            >
              {saving ? <ActivityIndicator color="#fff" /> : null}
              <Text style={s.primaryBtnText}>{saving ? t("saving") : tw("saveScores")}</Text>
            </Pressable>
          </View>
        ) : null}
      </MobileCard>
    </View>
  );
}

/** Computed weighted/letter grades — web table parity (cards on phone, grid on tablet). */
function GradesPanel({ r, tablet }: { r: Res<PointsGradebook>; tablet?: boolean }) {
  const t = useTranslations("mobile.pages.teacherAssignments");
  const tw = useTranslations("teacher.assignments");
  const pg = r.data ?? { categories: [], learners: [] };
  const hasScores = pg.learners.some((l) => l.scoredCount > 0);

  return (
    <MobileCard>
      <Text style={s.cardTitle} accessibilityRole="header">{tw("gradesTitle")}</Text>
      {r.status === "loading" ? <MobileState kind="loading" /> : null}
      {r.status === "error" ? <MobileState kind="unavailable" onRetry={r.reload} /> : null}
      {r.status === "success" && (pg.learners.length === 0 || !hasScores) ? (
        <Text style={s.emptyText}>{tw("noGrades")}</Text>
      ) : null}
      {r.status === "success" && pg.learners.length > 0 && hasScores ? (
        tablet ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              <View style={s.gridHead}>
                <Text style={[s.gridHeadCell, s.gridStudentCol]}>{t("student")}</Text>
                {pg.categories.map((c) => (
                  <Text key={c.id} style={[s.gridHeadCell, s.gridCol]} numberOfLines={1}>{c.name}</Text>
                ))}
                <Text style={[s.gridHeadCell, s.gridCol]}>{t("grade")}</Text>
              </View>
              {pg.learners.map((l) => (
                <View key={l.learnerId} style={s.gridRow}>
                  <Text style={[s.gridCell, s.gridStudentCol, s.gridName]} numberOfLines={1}>{l.name}</Text>
                  {pg.categories.map((c) => {
                    const avg = l.categoryAverages[c.name];
                    return (
                      <Text key={c.id} style={[s.gridCell, s.gridCol, avg != null && { color: masteryColor(avg), fontWeight: "700" }]}>
                        {avg != null ? `${avg}%` : ""}
                      </Text>
                    );
                  })}
                  <Text style={[s.gridCell, s.gridCol, l.scoredCount > 0 && { color: masteryColor(l.weightedGrade), fontWeight: "800" }]}>
                    {l.scoredCount > 0 ? `${l.weightedGrade}% ${l.letterGrade}` : ""}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
        ) : (
          <View style={{ gap: SPACE.sm }}>
            {pg.learners.map((l) => (
              <View key={l.learnerId} style={s.gradeCard}>
                <View style={s.gradeCardHead}>
                  <Text style={s.asgTitle} numberOfLines={1}>{l.name}</Text>
                  <Text style={[s.gradeBig, l.scoredCount > 0 && { color: masteryColor(l.weightedGrade) }]}>
                    {l.scoredCount > 0 ? `${l.weightedGrade}% ${l.letterGrade}` : ""}
                  </Text>
                </View>
                {pg.categories.map((c) => {
                  const avg = l.categoryAverages[c.name];
                  return (
                    <View key={c.id} style={s.gradeLine}>
                      <Text style={s.meta}>{c.name}</Text>
                      <Text style={[s.gradeLineVal, avg != null && { color: masteryColor(avg) }]}>
                        {avg != null ? `${avg}%` : ""}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )
      ) : null}
    </MobileCard>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: 14, fontFamily: FONT.adultRegular },
  stack: { gap: 14 },
  cols: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  colLeft: { width: 320 },
  colRight: { flex: 1, minWidth: 0, gap: 14 },
  cardTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 16, color: C.ink, marginBottom: 10 },
  panelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm, marginBottom: SPACE.xs },
  emptyText: { fontSize: 14, color: C.muted, lineHeight: 18, fontFamily: FONT.adultRegular },
  label: { fontWeight: "800", fontSize: 12, color: C.ink, marginBottom: 6, fontFamily: FONT.adultBold },
  input: { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: TARGET.min, fontSize: 14, color: C.ink, fontFamily: FONT.adultRegular },
  inputBad: { borderColor: C.dangerAccent },
  btnRow: { flexDirection: "row", gap: SPACE.sm, marginTop: SPACE.md, justifyContent: "flex-end" },
  primaryBtn: { flexDirection: "row", gap: SPACE.sm, backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.lg },
  primaryBtnSm: { backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: 13 },
  primaryBtnText: { color: C.white, fontWeight: "800", fontSize: 14 },
  ghostBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, backgroundColor: C.card },
  ghostBtnText: { color: C.ink2, fontWeight: "800", fontSize: 14 },
  miniBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.sm, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, backgroundColor: C.card },
  miniBtnText: { fontSize: 12, fontWeight: "800", color: C.ink2 },
  miniBtnAccent: { borderColor: C.primary, backgroundColor: C.primaryWash },
  miniBtnAccentText: { fontSize: 12, fontWeight: "800", color: C.primary },
  miniBtnDanger: { borderColor: C.dangerBorderWarm, backgroundColor: C.dangerWashWarm },
  miniBtnDangerText: { fontSize: 12, fontWeight: "800", color: C.dangerInkDeep },
  catRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: SPACE.sm, flexWrap: "wrap" },
  // policy-aware weight bar (board 1c)
  weightBar: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: 9, marginBottom: 10 },
  weightBarOk: { backgroundColor: C.successWash, borderColor: C.successBorder },
  weightBarOff: { backgroundColor: C.warnWash, borderColor: C.warnBorderGoldSoft },
  weightBarTextOk: { color: C.teal, fontWeight: "800", fontSize: 12 },
  weightBarTextOff: { color: C.warnInk, fontWeight: "800", fontSize: 12 },
  weightNote: { fontSize: 12, color: C.muted, fontWeight: "600", lineHeight: 17, marginBottom: 10 },
  catShare: { fontSize: 12, fontWeight: "700", color: C.muted },
  catName: { flexGrow: 1, flexShrink: 1, minWidth: 90, fontSize: 14, fontWeight: "800", color: C.ink },
  catWeight: { fontSize: 12, fontWeight: "700", color: C.muted },
  addBox: { marginTop: SPACE.md, borderTopWidth: 1, borderTopColor: C.divider, paddingTop: SPACE.md },
  formBox: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: SPACE.md },
  formTitle: { fontWeight: "800", fontSize: 14, color: C.ink, marginBottom: 10, fontFamily: FONT.adultBold },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm },
  chip: { borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, minHeight: TARGET.min, justifyContent: "center", backgroundColor: C.card },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontSize: 14, fontWeight: "700", color: C.ink2 },
  chipTextOn: { color: C.primary, fontWeight: "800" },
  asgRow: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, gap: SPACE.sm },
  asgTitle: { fontSize: 14, fontWeight: "800", color: C.ink, flexShrink: 1 },
  asgBtns: { flexDirection: "row", gap: SPACE.sm, flexWrap: "wrap" },
  meta: { fontSize: 12, color: C.muted, marginTop: 2, fontFamily: FONT.adultRegular },
  errorBox: { backgroundColor: C.dangerWashWarm, borderWidth: 1, borderColor: C.dangerBorderWarm, borderRadius: RADIUS.md, padding: SPACE.md, marginTop: SPACE.md },
  errorText: { color: C.dangerInkDeep, fontWeight: "700", fontSize: 14, fontFamily: FONT.adultRegular },
  warnBox: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderTan, borderRadius: RADIUS.md, padding: SPACE.md, marginBottom: SPACE.md },
  warnText: { color: C.warnInk, fontWeight: "700", fontSize: 14, fontFamily: FONT.adultRegular },
  scoreHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: SPACE.md },
  scoreRow: { gap: 6 },
  scoreLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  scoreName: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: "800", color: C.ink },
  pointsInput: { width: 90, textAlign: "right" },
  outOf: { fontSize: 12, color: C.muted, width: 74, fontFamily: FONT.adultRegular },
  notesInput: { paddingVertical: 10, textAlignVertical: "top", minHeight: TARGET.min },
  savedText: { color: C.successInkGreen, fontWeight: "800", fontSize: 14 },
  gridHead: { flexDirection: "row", gap: SPACE.sm, borderBottomWidth: 1, borderBottomColor: C.border, paddingBottom: 6 },
  gridHeadCell: { fontSize: 12, fontWeight: "800", color: C.muted,  letterSpacing: 0.5 },
  gridRow: { flexDirection: "row", gap: SPACE.sm, borderBottomWidth: 1, borderBottomColor: C.divider, paddingVertical: 9 },
  gridCell: { fontSize: 14, color: C.muted },
  gridName: { fontWeight: "800", color: C.ink },
  gridStudentCol: { width: 150 },
  gridCol: { width: 110 },
  gradeCard: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: SPACE.md, gap: 6 },
  gradeCardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm },
  gradeBig: { fontSize: 16, fontWeight: "800", color: C.muted },
  gradeLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  gradeLineVal: { fontSize: 12, fontWeight: "800", color: C.muted },
});
