import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import {
  getAssignment,
  listTeacherAssignments,
  patchAssignment,
  withdrawAssignment,
  type LearnerAssignment,
  type AssignmentDetail,
} from "@/lib/api/lesson-shell";
import { formatDate } from "@/lib/time";
import { parseDueDateInput } from "@mobile/lib/readinessDisplay";
import { useData } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { Loading, ErrorState, EmptyState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";

/**
 * D05 teacher surface (web AdaptiveAssignmentsSection twin): the teacher's
 * OWN adaptive assignments from the shared api — versioned, expandable for
 * priorVersions, edit PATCHes with a changeReason, withdraw is a two-tap
 * confirm (idempotent server-side). Every error renders the api envelope;
 * no fake success, no queue. Lives on the same /teacher/assignments route
 * as the web section.
 */

function AssignmentRow({ a, onChanged }: { a: LearnerAssignment; onChanged: () => void }) {
  const t = useTranslations("teacher.adaptiveAssignments");
  const { locale } = useLocale();
  const errorText = useErrorText();
  const [open, setOpen] = React.useState(false);
  const [detail, setDetail] = React.useState<AssignmentDetail | null>(null);
  const [detailErr, setDetailErr] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [dueAt, setDueAt] = React.useState(a.dueAt?.slice(0, 10) ?? "");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const withdrawn = a.status === "withdrawn";

  const expand = () => {
    const next = !open;
    setOpen(next);
    if (next && !detail) {
      void getAssignment(a.id).then((res) => {
        if (res.status === "success" && res.data) setDetail(res.data);
        else setDetailErr(true);
      });
    }
  };

  const save = () => {
    const parsed = parseDueDateInput(dueAt);
    if (!parsed.ok) { setErr(t("dueAt")); return; }
    setBusy(true);
    setErr(null);
    void patchAssignment(a.id, { dueAt: parsed.iso, changeReason: reason.trim() || undefined }).then((res) => {
      setBusy(false);
      if (res.status === "success") { setEditing(false); setDetail(null); onChanged(); }
      else setErr(errorText(res.error, t("save")));
    });
  };

  const withdraw = () => {
    if (!confirming) { setConfirming(true); return; }
    setBusy(true);
    void withdrawAssignment(a.id).then((res) => {
      setBusy(false);
      setConfirming(false);
      if (res.status === "success") onChanged();
      else setErr(errorText(res.error, t("save")));
    });
  };

  return (
    <View testID={`teacher-assignment-${a.id}`} style={s.row}>
      <Pressable onPress={expand} accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.rowHead}>
        <View style={s.rowBody}>
          <Text style={s.rowTitle}>
            {a.title} · {a.subject} <Text style={s.rowMeta}>{t("version", { v: a.version })}</Text>
            {withdrawn ? <Text style={s.withdrawn}> {t("withdrawn")}</Text> : null}
          </Text>
          {a.dueAt ? <Text style={s.rowMeta}>{formatDate(a.dueAt, locale)}</Text> : null}
        </View>
        <Text style={s.chevron} accessibilityElementsHidden>{open ? "▾" : "▸"}</Text>
      </Pressable>
      {open ? (
        <View style={s.rowDetail}>
          {detailErr ? <ErrorState /> : null}
          {detail && detail.priorVersions.length > 0 ? (
            <View style={s.versions}>
              <Text style={s.versionsLabel}>{t("versions")}</Text>
              {detail.priorVersions.map((v) => (
                <Text key={v.version} style={s.versionRow}>
                  {t("version", { v: v.version })} — {v.changeReason ?? "—"} · {formatDate(v.createdAt, locale)}
                </Text>
              ))}
            </View>
          ) : null}
          {err ? <Text style={s.err} accessibilityLiveRegion="polite">{err}</Text> : null}
          {!withdrawn ? (
            editing ? (
              <View style={s.editForm}>
                <Text style={s.label}>{t("dueAt")}</Text>
                <TextInput
                  testID={`assignment-due-${a.id}`}
                  value={dueAt}
                  onChangeText={setDueAt}
                  placeholder={t("dueAtPlaceholder")}
                  style={s.input}
                  autoCapitalize="none"
                />
                <Text style={s.label}>{t("changeReason")}</Text>
                <TextInput
                  testID={`assignment-reason-${a.id}`}
                  value={reason}
                  onChangeText={setReason}
                  style={s.input}
                />
                <View style={s.actions}>
                  <Pressable testID={`assignment-save-${a.id}`} disabled={busy} onPress={save}
                    accessibilityRole="button" style={[s.btn, s.btnPrimary, busy && s.dim]}>
                    <Text style={s.btnPrimaryText}>{t("save")}</Text>
                  </Pressable>
                  <Pressable onPress={() => setEditing(false)} accessibilityRole="button" style={[s.btn, s.btnGhost]}>
                    <Text style={s.btnGhostText}>{t("cancel")}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={s.actions}>
                <Pressable testID={`assignment-edit-${a.id}`} onPress={() => setEditing(true)}
                  accessibilityRole="button" style={[s.btn, s.btnGhost]}>
                  <Text style={s.btnGhostText}>{t("edit")}</Text>
                </Pressable>
                <Pressable testID={`assignment-withdraw-${a.id}`} disabled={busy} onPress={withdraw}
                  accessibilityRole="button" style={[s.btn, s.btnDanger, busy && s.dim]}>
                  <Text style={s.btnDangerText}>{confirming ? t("withdrawConfirm") : t("withdraw")}</Text>
                </Pressable>
              </View>
            )
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function AdaptiveAssignmentsSection() {
  const t = useTranslations("teacher.adaptiveAssignments");
  const list = useData<LearnerAssignment[]>(() => listTeacherAssignments(), [], []);

  return (
    <Card testID="adaptive-assignments" style={s.card}>
      <Text style={s.sectionTitle} accessibilityRole="header">{t("section")}</Text>
      {list.status === "loading" ? <Loading /> : null}
      {list.status === "error" ? <ErrorState onRetry={list.reload} /> : null}
      {list.status === "success" && (list.data ?? []).length === 0 ? (
        <EmptyState title={t("section")} body={t("empty")} />
      ) : null}
      {list.status === "success" && (list.data ?? []).length > 0
        ? (list.data ?? []).map((a) => <AssignmentRow key={a.id} a={a} onChanged={list.reload} />)
        : null}
    </Card>
  );
}

const s = StyleSheet.create({
  card: { marginTop: 12 },
  sectionTitle: { fontFamily: FONT.adultBold, fontSize: 15, color: C.ink, marginBottom: 8 },
  row: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, marginBottom: 8, overflow: "hidden" },
  rowHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 12, minHeight: TARGET.min },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  rowMeta: { fontFamily: FONT.adultMd, fontSize: 12, color: C.muted },
  withdrawn: { color: C.warnInk, fontFamily: FONT.adultMd },
  chevron: { color: C.muted, fontSize: 14, marginLeft: 8 },
  rowDetail: { borderTopWidth: 1, borderTopColor: C.border, paddingHorizontal: 12, paddingVertical: 10 },
  versions: { marginBottom: 8 },
  versionsLabel: { fontFamily: FONT.adultBold, fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  versionRow: { fontFamily: FONT.adultMd, fontSize: 12, color: C.ink, marginTop: 3 },
  label: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink, marginTop: 8 },
  input: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6, fontFamily: FONT.adultMd, fontSize: 13, color: C.ink, marginTop: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  btn: { borderRadius: RADIUS.pill, paddingHorizontal: 16, paddingVertical: 8, minHeight: TARGET.min, justifyContent: "center" },
  btnPrimary: { backgroundColor: C.primary },
  btnPrimaryText: { color: C.white, fontFamily: FONT.adultBold, fontSize: 12 },
  btnGhost: { borderWidth: 1, borderColor: C.border },
  btnGhostText: { color: C.ink, fontFamily: FONT.adultBold, fontSize: 12 },
  btnDanger: { borderWidth: 1, borderColor: C.dangerAccent },
  btnDangerText: { color: C.dangerInkDeep, fontFamily: FONT.adultBold, fontSize: 12 },
  dim: { opacity: 0.5 },
  err: { color: C.dangerInkDeep, fontFamily: FONT.adultMd, fontSize: 11, marginTop: 6 },
  editForm: { marginTop: 4 },
});
