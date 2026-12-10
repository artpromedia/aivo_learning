import * as React from "react";
import { digestStringAsync, CryptoDigestAlgorithm } from "expo-crypto";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { usePendingOfficialReview } from "@/lib/onboarding/use-pending-official-review";
import { finishOfficialReview, matchesOfficialReview, readyForOfficialEvidence } from "@/lib/onboarding/official-record-review";
import { View, Pressable, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Files from "expo-file-system/legacy";
import { classifyUploadOutcome } from "@/lib/onboarding/official-record-station";
import { C, FONT } from "@mobile/theme";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { api } from "@mobile/shared";
import type { IepIngestion, IepIngestionItem } from "@/lib/contracts/types";
import { useApp } from "@mobile/AppContext";
import { Loading, EmptyState, PermissionDenied, FieldError } from "@mobile/components/StateKit";
import { Card, Tag, GradientButton, OutlineButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { importPrivateFamilyDraft, shareFamilyDraft } from "@mobile/lib/api/iepCanonical";
import { documentedWeeklyMinutes, reviewedDate, suggestedReviewDate, type ReviewedImportSchedule } from "@/lib/iep/import-schedule";
import { importReviewToCanonical } from "@mobile/lib/iepCanonicalAuthoring";

const nativeReviewStore = {
  ...secureKeyValueStore,
  digest: (input: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, input),
};

type Phase = "upload" | "extracting" | "review" | "done";

const CONF_KEY: Record<IepIngestionItem["confidence"], string> = { high: "conf.high", medium: "conf.medium", low: "conf.low" };
const TYPE_KEY: Record<IepIngestionItem["kind"], string> = {
  goal: "type.goal", service: "type.service", accommodation: "type.accommodation", present_level: "type.present_level",
};
const CONF_TONE: Record<IepIngestionItem["confidence"], "ok" | "warn" | undefined> = { high: "ok", medium: "warn", low: "warn" };

/**
 * Native IEP import (WS7) — the mobile port of the web IepIngestionFlow
 * against the SAME canonical assessment-svc document pipeline: paste the
 * document text (works everywhere) or attach a photo/scan via
 * expo-image-picker. The asset uploads as a REAL multipart file part
 * ({ uri, name, type } — never base64) through the BFF; server-side it is
 * validated, malware-scanned (fail-closed in production), stored, and
 * extracted — scanned images go through the hardened OCR provider contract,
 * whose unavailability surfaces as an honest banner (the document is stored,
 * nothing is faked). Every extracted item is reviewed by a human (accept /
 * edit / reject); only then does "Create draft IEP" promote the accepted set
 * into a DRAFT profile — nothing auto-finalizes and nothing goes active from
 * this flow.
 */
export function IepImport({ officialRecord }: {
  officialRecord?: { learnerId: string; onRecorded: (receipt: api.IepOfficialEvidenceResult) => void };
} = {}) {
  const submission = useTranslations("d1Routes.submission");
  const t = useTranslations("iep.ingestion");
  const errorText = useErrorText();
  const tm = useTranslations("iep.mobile");
  const { role, detail, setScreen, currentUser } = useApp();
  const actions = useTranslations("parent.journey.checklist.actions");
  const common = useTranslations("common.states");
  const privateFamily = !officialRecord && role === "parent";
  const learnerId = officialRecord?.learnerId ?? (detail?.kind === "learner" ? detail.id : null);

  const pending = usePendingOfficialReview(api, nativeReviewStore, learnerId,
    officialRecord && currentUser ? { ...currentUser, role } : null);
  const [phase, setPhase] = React.useState<Phase>("upload");
  const [ing, setIng] = React.useState<IepIngestion | null>(null);
  const [text, setText] = React.useState("");
  const [denied, setDenied] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [draftId, setDraftId] = React.useState<string | null>(null);
  const [shared, setShared] = React.useState(false);
  const [requireSchedule, setRequireSchedule] = React.useState(false);
  const [canonicalResult, setCanonicalResult] = React.useState<{ imported: number; needsStructuredEntry: number } | null>(null);

  if (!learnerId) {
    return (
      <MobileThemeProvider tone="adult">
      <View testID="iep-import-root">
        <EmptyState title={t("title")} body={tm("noLearner")} />
        <OutlineButton label={t("back")} onPress={() => setScreen("iep")} />
      </View>
      </MobileThemeProvider>
    );
  }

  const resume = async () => {
    setBanner(null);
    setPhase("extracting");
    const current = await pending.restore();
    if (!current) {
      setBanner(common("errorBody"));
      setPhase("upload");
      return;
    }
    setIng(current);
    setPhase("review");
  };

  const submit = async (fileName: string, source: api.IepUploadSource) => {
    if (!source.file && !source.text?.trim()) { setBanner(t("errors.empty")); return; }
    setBanner(null);
    setPhase("extracting");
    const r = await api.createIepIngestion(learnerId, fileName, source, { privateFamily });
    if (r.status === "success" && r.data) {
      if (officialRecord && r.data.document?.scanStatus !== "clean") {
        setBanner(t("errors.save"));
        setPhase("upload");
        return;
      }
      if (r.data.ingestion && (!officialRecord || matchesOfficialReview(r.data.ingestion, learnerId))) {
        if (officialRecord) await pending.remember(r.data.ingestion.id);
        setIng(r.data.ingestion);
        setPhase("review");
        return;
      }
      // Stored + scanned, but not reviewable yet (OCR unavailable / no
      // readable text) — show the server's honest state verbatim.
      setBanner(r.data.extractionMessage ?? t("errors.extract"));
      setPhase("upload");
      return;
    }
    if (r.error?.code === "FORBIDDEN" || r.error?.code === "UNAUTHENTICATED") { setDenied(true); setPhase("upload"); return; }
    const issue = classifyUploadOutcome(r);
    setBanner(issue?.kind === "rejected" && issue.copyKey
      ? t(`reject.${issue.copyKey}`)
      : errorText(r.error, t("errors.extract")));
    setPhase("upload");
  };

  const pickDocument = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "text/plain", "image/*"],
        copyToCacheDirectory: true,
      });
      const file = picked.canceled ? undefined : picked.assets[0];
      if (!file) return;
      try {
        await submit(file.name, { file: { uri: file.uri, name: file.name, type: file.mimeType } });
      } finally {
        // Delete only the picker's temporary copy, never the selected original.
        if (Files.cacheDirectory && file.uri.startsWith(Files.cacheDirectory)) {
          await Files.deleteAsync(file.uri, { idempotent: true }).catch(() => {});
        }
      }
    } catch {
      setBanner(t("errors.extract"));
      setPhase("upload");
    }
  };

  // Photo/scan import (existing expo-image-picker dep — same pattern as the
  // Homework intake). WS7: NO base64 — the picked asset's uri rides a real
  // multipart file part ({ uri, name, type }) through the shared api client
  // into the canonical assessment-svc pipeline.
  const pickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
      const asset = res.canceled ? undefined : res.assets?.[0];
      if (!asset?.uri) return;
      const name = asset.fileName ?? "IEP-scan.jpg";
      await submit(name, { file: { uri: asset.uri, name, type: asset.mimeType ?? "image/jpeg" } });
    } catch {
      setBanner(t("errors.extract"));
    }
  };

  const decide = async (itemId: string, decision: IepIngestionItem["decision"], editedText?: string) => {
    if (!ing || busy) return;
    setBusy(true);
    const r = await api.decideIngestionItem(ing.id, itemId, decision, editedText);
    if (officialRecord && ["FORBIDDEN", "UNAUTHENTICATED", "NOT_FOUND"].includes(r.error?.code ?? "")) {
      setDenied(true);
      await pending.clear(ing.id);
      setBusy(false);
      return;
    }
    setBusy(false);
    if (r.status === "success" && r.data && (!officialRecord || matchesOfficialReview(r.data, learnerId, ing.id))) {
      setBanner(null);
      // Decision responses omit the upload text. Keep it in this review only.
      setIng(officialRecord ? { ...r.data, sourceText: ing.sourceText } : r.data);
    }
    else setBanner(errorText(r.error, t("errors.save")));
  };

  const finish = async (schedule: ReviewedImportSchedule) => {
    if (!ing || busy) return;
    setBusy(true);
    if (officialRecord) {
      const result = await finishOfficialReview(api, ing, learnerId);
      if (result.kind === "recorded" || result.kind === "denied") await pending.clear(ing.id);
      setBusy(false);
      if (result.kind === "recorded") officialRecord.onRecorded(result.evidence);
      else if (result.kind === "denied") setDenied(true);
      else if (result.kind === "changed") {
        setIng({ ...result.latest, sourceText: ing.sourceText });
        setBanner(submission("refreshRequired"));
      } else setBanner(t("errors.save"));
      return;
    }
    if (privateFamily) {
      const result = await importPrivateFamilyDraft(learnerId, ing.id);
      setBusy(false);
      if (result.status === "success" && result.data) {
        setDraftId(result.data.draft.id);
        setShared(Boolean(result.data.draft.sharedRequestId));
        setBanner(null);
        setPhase("done");
      } else setBanner(errorText(result.error, t("errors.save")));
      return;
    }
    // The canonical IEP record first: the reviewed items go into the learner's
    // canonical draft, exactly once (the key is this import's id, so a retry
    // is the same import). Only a district that has not moved to the
    // canonical record keeps the earlier finalize below.
    const canonical = await importReviewToCanonical(learnerId, ing.id, `import-${ing.id}`);
    if (canonical.kind !== "not_enabled") {
      setBusy(false);
      if (canonical.kind === "imported") {
        setBanner(null);
        setCanonicalResult({ imported: canonical.imported, needsStructuredEntry: canonical.needsStructuredEntry });
        setPhase("done");
      } else {
        const key = { no_plan_head: "noPlanHead", not_case_manager: "notCaseManager", plan_in_force: "planInForce", draft_under_review: "underReview", review_incomplete: "importIncomplete", failed: "failed" }[canonical.code];
        setBanner(tm(`canonical.refusal.${key}`));
      }
      return;
    }
    if (!requireSchedule) {
      setRequireSchedule(true);
      setBusy(false);
      setBanner(t("review.confirmSchedule"));
      return;
    }
    const r = await api.finalizeIepIngestion(ing.id, schedule);
    setBusy(false);
    if (r.status === "success") { setBanner(null); setPhase("done"); }
    else setBanner(errorText(r.error, t("errors.finalize")));
  };

  const share = async () => {
    if (!draftId || busy) return;
    setBusy(true);
    const result = await shareFamilyDraft(draftId, { clientRequestId: `share-${draftId}` });
    setBusy(false);
    if (result.status === "success") { setShared(true); setBanner(null); }
    else setBanner(errorText(result.error, t("errors.save")));
  };

  if (denied) return <MobileThemeProvider tone="adult"><View testID="iep-import-root"><PermissionDenied title={t("denied")} /></View></MobileThemeProvider>;

  return (
    <MobileThemeProvider tone="adult">
    <View testID="iep-import-root">
      {!officialRecord && <>
      <Pressable onPress={() => setScreen("iep")} accessibilityRole="button" accessibilityLabel={t("back")} style={s.backRow}>
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.slateMuted} /></View>
        <Text style={s.backText}>{t("back")}</Text>
      </Pressable>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>

      <View style={s.stepRow} accessibilityRole="progressbar" accessibilityLabel={`${phase === "done" ? 3 : phase === "review" ? 2 : 1}/3`}>
        {[t("step.upload"), t("step.review"), t("step.created")].map((label, i) => {
          const idx = phase === "done" ? 3 : phase === "review" ? 2 : 1;
          const n = i + 1;
          const state = n < idx ? "done" : n === idx ? "active" : "todo";
          return (
            <View key={label} style={[s.stepPill, state === "active" && s.stepPillActive, state === "done" && s.stepPillDone]}>
              <Text style={[s.stepPillText, state === "active" && s.stepPillTextActive, state === "done" && s.stepPillTextDone]}>{n} · {label}</Text>
            </View>
          );
        })}
      </View>

      </>}
      {banner ? (
        <View style={s.errBanner} accessibilityLiveRegion="polite">
          <Text style={s.errBannerText}>{banner}</Text>
        </View>
      ) : null}

      {phase === "upload" && pending.available && (
        <OutlineButton label={`${actions("resume")} · ${t("step.review")}`} onPress={() => void resume()} />
      )}
      {phase === "upload" ? (
        <View style={{ gap: 12 }}>
          <Card>
            <Text style={s.cardHead}>{t("upload.drop")}</Text>
            {officialRecord && <OutlineButton label={t("upload.choose")} onPress={() => void pickDocument()} />}
            <Text style={s.mutedNote}>{t("upload.pasteToggle")}</Text>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder={t("upload.pastePlaceholder")}
              placeholderTextColor={C.muted}
              accessibilityLabel={t("upload.pastePlaceholder")}
              style={s.pasteInput}
            />
            <View style={{ marginTop: 10 }}>
              <GradientButton label={t("upload.extract")} onPress={() => void submit("Pasted IEP.txt", { text })} />
            </View>
          </Card>
          <Card>
            <Text style={s.cardHead}>{tm("photoImport")}</Text>
            <Text style={s.mutedNote}>{tm("photoHint")}</Text>
            <View style={s.photoRow}>
              <OutlineButton label={tm("photoImport")} icon="notes" onPress={() => void pickPhoto()} style={{ flexGrow: 1 }} />
            </View>
          </Card>
          <View style={s.infoCard}>
            <Icon name="lock" size={16} color={C.blue} />
            <Text style={s.infoText}>{t("upload.secure")}</Text>
          </View>
        </View>
      ) : null}

      {phase === "extracting" ? (
        <View accessibilityLiveRegion="polite">
          <Loading />
          <Text style={s.extractTitle}>{t("extracting.title")}</Text>
          <Text style={[s.mutedNote, { textAlign: "center" }]}>{t("extracting.hint")}</Text>
        </View>
      ) : null}

      {phase === "review" && ing ? (
        <ReviewPhase ing={ing} official={!!officialRecord} requireSchedule={requireSchedule} privateFamily={privateFamily} busy={busy} onDecide={decide} onFinish={finish} />
      ) : null}

      {phase === "done" && draftId ? (
        <Card>
          <Text accessibilityLiveRegion="polite" style={s.doneTitle}>{t(shared ? "done.shared" : "done.privateTitle")}</Text>
          {!shared && <><Text style={s.mutedNote}>{t("done.privateBody")}</Text>
            <OutlineButton label={t("done.share")} onPress={() => void share()} /></>}
          <OutlineButton label={t("back")} onPress={() => setScreen("iep")} />
        </Card>
      ) : null}
      {phase === "done" && !privateFamily && ing ? (
        <Card style={{ alignItems: "center" }}>
          <View style={s.doneCircle}>
            <Icon name="check" size={30} color={C.green} strokeWidth={2.6} />
          </View>
          <Text style={s.doneTitle}>{t("done.title")}</Text>
          {canonicalResult ? (
            <View testID="iep-import-canonical-result">
              <Text style={[s.mutedNote, { textAlign: "center", marginBottom: 6 }]}>{tm("canonical.importedBody", { count: canonicalResult.imported })}</Text>
              {canonicalResult.needsStructuredEntry > 0 ? (
                <Text style={[s.mutedNote, { textAlign: "center", marginBottom: 12 }]}>{tm("canonical.importNeedsEntry", { count: canonicalResult.needsStructuredEntry })}</Text>
              ) : null}
            </View>
          ) : (
            <Text style={[s.mutedNote, { textAlign: "center", marginBottom: 12 }]}>{t("done.body", { count: ing.counts.accepted })}</Text>
          )}
          <GradientButton label={t("done.open")} onPress={() => setScreen("iep-living")} />
        </Card>
      ) : null}
    </View>
    </MobileThemeProvider>
  );
}

function ReviewPhase({ ing, official, busy, requireSchedule, privateFamily, onDecide, onFinish }: {
  requireSchedule: boolean;
  privateFamily: boolean;
  official: boolean;
  ing: IepIngestion;
  busy: boolean;
  onDecide: (id: string, d: IepIngestionItem["decision"], edited?: string) => Promise<void>;
  onFinish: (schedule: ReviewedImportSchedule) => void;
}) {
  const t = useTranslations("iep.ingestion");
  const [reviewDate, setReviewDate] = React.useState(() => suggestedReviewDate(ing.sourceText));
  const [weeklyMinutes, setWeeklyMinutes] = React.useState<Record<string, number>>({});
  const unresolved = ing.items.filter((item) => item.kind === "service" &&
    (item.decision === "accepted" || item.decision === "amended") && documentedWeeklyMinutes(item.text) === null);
  const validSchedule = !requireSchedule || (reviewedDate(reviewDate) !== null && unresolved.every(({ id }) =>
    Number.isInteger(weeklyMinutes[id]) && weeklyMinutes[id] > 0 && weeklyMinutes[id] <= 10_080));
  const record = useTranslations("onboarding.officialRecord");
  const canFinish = official ? readyForOfficialEvidence(ing, ing.learnerId) : ing.counts.accepted > 0 && ing.counts.pending === 0 && validSchedule;
  return (
    <View style={{ gap: 12 }}>
      <View style={s.countRow}>
        <Tag label={t("review.accepted", { count: ing.counts.accepted })} tone="ok" />
        <Tag label={t("review.pending", { count: ing.counts.pending })} tone="warn" />
        <Tag label={t("review.rejected", { count: ing.counts.rejected })} />
      </View>
      <Card>
        <View style={s.fileRow}>
          <Icon name="notes" size={15} color={C.muted} />
          <Text style={s.fileName} numberOfLines={1}>{ing.fileName}</Text>
        </View>
        <Text style={s.sourceText} numberOfLines={official ? undefined : 10}>{ing.sourceText.trim() ? ing.sourceText : t("source.unavailable")}</Text>
      </Card>
      {ing.items.map((it) => <ReviewItem key={it.id} it={it} onDecide={onDecide} />)}
      {requireSchedule && <Card>
        <Text style={s.cardHead}>{t("review.documentDate")}</Text>
        <TextInput accessibilityLabel={t("review.documentDate")} placeholder={t("review.dateFormatPlaceholder")} value={reviewDate} onChangeText={setReviewDate} style={s.editInput} />
        {unresolved.map((item) => <View key={item.id}>
          <Text>{t("review.verifiedMinutes", { service: item.text })}</Text>
          <TextInput accessibilityLabel={t("review.verifiedMinutes", { service: item.text })} keyboardType="number-pad" value={weeklyMinutes[item.id] ? String(weeklyMinutes[item.id]) : ""}
            onChangeText={(value) => setWeeklyMinutes((prev) => ({ ...prev, [item.id]: Number(value) }))} style={s.editInput} />
        </View>)}
      </Card>}
      <GradientButton
        label={busy ? "…" : official ? record("title") : t(privateFamily ? "review.savePrivate" : "review.create")}
        onPress={() => { if (canFinish && !busy) onFinish({ reviewDate, weeklyMinutes }); }}
        style={!canFinish ? { opacity: 0.55 } : undefined}
      />
      {official && ing.counts.pending === 0 && ing.counts.accepted === 0 && <FieldError>{t("review.finishNoAccepted")}</FieldError>}
      {!canFinish && ing.counts.pending > 0 ? <FieldError>{t("review.pending", { count: ing.counts.pending })}</FieldError> : null}
    </View>
  );
}

function ReviewItem({ it, onDecide }: {
  it: IepIngestionItem;
  onDecide: (id: string, d: IepIngestionItem["decision"], edited?: string) => Promise<void>;
}) {
  const t = useTranslations("iep.ingestion");
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(it.text);
  const decided = it.decision !== "pending";
  const badge = it.decision === "accepted" ? t("badge.accepted") : it.decision === "amended" ? t("badge.amended") : it.decision === "rejected" ? t("badge.rejected") : "";

  return (
    <Card style={it.decision === "rejected" ? { opacity: 0.6 } : undefined}>
      <View style={s.chipWrap}>
        <Tag label={t(TYPE_KEY[it.kind])} tone="info" />
        <Tag label={t(CONF_KEY[it.confidence])} tone={CONF_TONE[it.confidence]} />
        {decided ? <Tag label={badge} tone={it.decision === "rejected" ? undefined : "ok"} /> : null}
      </View>
      {editing ? (
        <View style={{ gap: 8 }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            placeholder={t("item.edit")}
            placeholderTextColor={C.muted}
            accessibilityLabel={t("item.edit")}
            style={s.editInput}
          />
          <View style={s.decisionRow}>
            <Pressable
              onPress={() => { void onDecide(it.id, "amended", draft); setEditing(false); }}
              accessibilityRole="button"
              accessibilityLabel={t("item.save")}
              style={s.miniPrimary}
            >
              <Text style={s.miniPrimaryText}>{t("item.save")}</Text>
            </Pressable>
            <Pressable
              onPress={() => { setDraft(it.text); setEditing(false); }}
              accessibilityRole="button"
              accessibilityLabel={t("item.cancel")}
              style={s.miniBtn}
            >
              <Text style={s.miniBtnText}>{t("item.cancel")}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View>
          <Text style={s.itemText}>{it.text}</Text>
          {it.flag && !decided ? (
            <View style={s.flagCard}>
              <Text style={s.flagText}>{it.flag}</Text>
            </View>
          ) : null}
          {!decided ? (
            <View style={s.decisionRow}>
              <Pressable onPress={() => void onDecide(it.id, "accepted")} accessibilityRole="button" accessibilityLabel={`${t("item.accept")}: ${it.text}`} style={[s.miniPrimary, { backgroundColor: C.green }]}>
                <Text style={s.miniPrimaryText}>{t("item.accept")}</Text>
              </Pressable>
              <Pressable onPress={() => { setDraft(it.text); setEditing(true); }} accessibilityRole="button" accessibilityLabel={`${t("item.edit")}: ${it.text}`} style={s.miniBtn}>
                <Text style={s.miniBtnText}>{t("item.edit")}</Text>
              </Pressable>
              <Pressable onPress={() => void onDecide(it.id, "rejected")} accessibilityRole="button" accessibilityLabel={`${t("item.reject")}: ${it.text}`} style={s.miniBtn}>
                <Text style={[s.miniBtnText, { color: C.dangerInkDeep }]}>{t("item.reject")}</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => void onDecide(it.id, "pending")} accessibilityRole="button" accessibilityLabel={t("item.undo")} style={{ marginTop: 8, alignSelf: "flex-start" }}>
              <Text style={s.undoText}>{t("item.undo")}</Text>
            </Pressable>
          )}
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  backRow: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10, alignSelf: "flex-start" },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 16, color: C.muted, marginBottom: 14, lineHeight: 24 },
  stepRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  stepPill: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  stepPillActive: { borderColor: C.primary, backgroundColor: C.primary },
  stepPillDone: { borderColor: C.successBorder, backgroundColor: C.successWash },
  stepPillText: { fontWeight: "800", fontSize: 12, color: C.muted },
  stepPillTextActive: { color: C.white },
  stepPillTextDone: { color: C.successInkDeep },
  errBanner: { backgroundColor: C.dangerWashWarm, borderWidth: 1, borderColor: C.dangerBorderStrong, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  errBannerText: { color: C.dangerInkDeep, fontWeight: "800", fontSize: 16 },
  cardHead: { fontWeight: "800", fontSize: 16, color: C.ink2, marginBottom: 4 },
  mutedNote: { fontSize: 16, color: C.muted, lineHeight: 24 },
  pasteInput: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 140, fontSize: 16, color: C.ink, fontWeight: "600", textAlignVertical: "top", marginTop: 8 },
  photoRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  infoCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.infoWash, borderWidth: 1, borderColor: C.infoWashStrong, borderRadius: 8, padding: 14 },
  infoText: { flex: 1, color: C.infoInkDeep, fontSize: 16, lineHeight: 24, fontWeight: "600" },
  extractTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.ink, textAlign: "center", marginTop: 4, marginBottom: 4 },
  countRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  fileRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  fileName: { fontWeight: "800", fontSize: 14, color: C.ink2, flexShrink: 1 },
  sourceText: { fontSize: 16, color: C.slateInk2, lineHeight: 24, fontWeight: "500" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  itemText: { fontSize: 16, color: C.ink, fontWeight: "600", lineHeight: 24 },
  flagCard: { backgroundColor: C.warnWashCream, borderWidth: 1, borderColor: C.warnBorder, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, marginTop: 8 },
  flagText: { color: C.warnInk, fontWeight: "700", fontSize: 14, lineHeight: 20 },
  decisionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  editInput: { borderWidth: 1, borderColor: C.borderSoft, backgroundColor: C.primaryWash2, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 76, fontSize: 16, color: C.ink, fontWeight: "600", textAlignVertical: "top" },
  miniBtn: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  miniBtnText: { color: C.ink2, fontWeight: "800", fontSize: 14 },
  miniPrimary: { backgroundColor: C.primary, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  miniPrimaryText: { color: C.white, fontWeight: "800", fontSize: 14 },
  undoText: { color: C.muted, fontWeight: "800", fontSize: 14 },
  doneCircle: { width: 64, height: 64, borderRadius: 12, backgroundColor: C.successWash, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  doneTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 6, textAlign: "center" },
});
