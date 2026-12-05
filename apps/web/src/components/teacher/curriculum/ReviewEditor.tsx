"use client";

/**
 * Review editor (teacher.curriculum.review.*) for a parsed draft version.
 *
 * Revision-bound (CONTRACT.md §1). The editor holds two things: the saved
 * copy the server last acknowledged (`snapshot`, with its revision) and what
 * is on screen (`draft`). The difference between them is the unsaved state.
 *
 *   • Save writes title + units in one compare-and-set request and replaces
 *     the snapshot from the SAVE RESPONSE — never from a refetch, which could
 *     put older server content over newer typing.
 *   • Save & check saves, then validates the revision that save returned.
 *   • Publish is off while there are unsaved edits, while a save or check is
 *     running, and while a conflict is unresolved; it always names the saved
 *     revision (see PublishSheet).
 *   • A 409 revision_conflict stays on screen until the teacher chooses.
 *   • Unsaved edits are also kept in this browser, keyed by version and base
 *     revision, and offered back on return.
 *
 * Standards render their catalogue validationStatus as dot+text chips (never
 * color-only). Units parsed with confidence < 0.7 get an amber left border
 * PLUS the review.lowConfidence sentence.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, ShieldCheck, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import {
  getTeacherCurriculumDetail,
  revisionConflictOf,
  saveCurriculumContent,
  validateCurriculumRevision,
  type DraftRevision,
  type FieldDiff,
  type RevisionConflict,
  type TeacherCurriculumDetail,
  type TeacherCurriculumUnit,
  type TeacherCurriculumVersion,
} from "@/lib/api/teacher-curriculum";
import { cn } from "@/lib/cn";
import { useErrorText } from "@/lib/errors/useErrorText";
import { formatDate, formatDateTime } from "@/lib/time";
import { useUnsavedGuard } from "@/components/hooks/useUnsavedGuard";
import { Badge, Button, Card, Input, Label, useToast, type BadgeTone } from "@/components/primitives";
import { FormErrorBanner } from "@/components/states";
import {
  adoptSavedIdentity,
  clearLocalDrafts,
  compareDrafts,
  contentSignature,
  countEdits,
  nextKey,
  objectiveChanged,
  readLocalDraft,
  toEditable,
  toPayload,
  writeLocalDraft,
  type DiffLabels,
  type EditableDraft,
  type EditableObjective,
  type EditableStandard,
  type EditableUnit,
  type LocalDraft,
} from "./draft-model";
import { PublishSheet, type PublishOutcome } from "./PublishSheet";
import { LeaveDialog, LocalDraftOffer, RevisionConflictPanel } from "./RevisionPanels";
import { ObjectiveMappingsPanel } from "./ObjectiveMappingsPanel";
import { ObjectiveSource, ObjectiveStatuses, SourceSummary, TeacherConstraints } from "./SourceReview";
import { ChipListEditor, isEditableVersionStatus, subjectLabel, textareaClass, versionStatusChip } from "./shared";

function standardChip(
  status: EditableStandard["validationStatus"],
  t: (key: string) => string,
): { tone: BadgeTone; label: string } {
  if (status === "valid") return { tone: "success", label: t("review.validName") };
  if (status === "invalid") return { tone: "error", label: t("review.invalidName") };
  return { tone: "neutral", label: t("review.pendingName") };
}

/** The copy the server last acknowledged. */
interface Snapshot {
  version: TeacherCurriculumVersion;
  /** null = this backend reports no draft revision (checking and publishing stay off). */
  revision: DraftRevision | null;
  validatedRevision: number | null;
  saved: EditableDraft;
}

interface StoredContent {
  version: TeacherCurriculumVersion;
  units: TeacherCurriculumUnit[];
  validatedRevision: number | null;
}

interface ConflictState {
  currentRevision: DraftRevision;
  /** The server's own comparison, used when the local one finds nothing. */
  serverDiff: FieldDiff[];
  /** The stored content — held for comparison, applied only on the teacher's choice. */
  stored: StoredContent | null;
  storedState: "ready" | "loading" | "error";
}

/** Runs `action` now when there is nothing unsaved; otherwise asks first. */
export type LeaveRequest = (action: () => void) => void;

export interface ReviewEditorProps {
  /** The loaded version detail (VersionView owns the read). */
  detail: TeacherCurriculumDetail;
  onBack: () => void;
  /** A publish persisted for this version id. */
  onPublished: (versionId: string) => void;
  /** Lets the workspace route its own exits (tabs, intake) through the leave decision. */
  leaveRequestRef?: React.MutableRefObject<LeaveRequest | null>;
}

export function ReviewEditor({ detail, onBack, onPublished, leaveRequestRef }: ReviewEditorProps) {
  const t = useTranslations("teacher.curriculum");
  const tsn = useTranslations("subjectNames");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const { toast } = useToast();
  const versionId = detail.version.id;

  const [snapshot, setSnapshot] = React.useState<Snapshot>(() => ({
    version: detail.version,
    revision: detail.revision,
    validatedRevision: detail.validatedRevision,
    saved: { title: detail.version.title, units: toEditable(detail.units) },
  }));
  const [draft, setDraft] = React.useState<EditableDraft>(snapshot.saved);
  // An unsaved copy kept on this device, offered back before anything else.
  const [offer, setOffer] = React.useState<LocalDraft | null>(() => {
    if (!detail.revision) return null;
    const local = readLocalDraft(versionId);
    if (!local) return null;
    return contentSignature({ title: local.title, units: local.units }) === contentSignature(snapshot.saved)
      ? null
      : local;
  });
  const [phase, setPhase] = React.useState<"idle" | "saving" | "validating">("idle");
  const [conflict, setConflict] = React.useState<ConflictState | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [catalogueDown, setCatalogueDown] = React.useState(false);
  const [statusesStale, setStatusesStale] = React.useState(false);
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [keptLocally, setKeptLocally] = React.useState(false);
  const [leaveSaving, setLeaveSaving] = React.useState(false);

  // Latest values for the async commands; one command runs at a time.
  const draftRef = React.useRef(draft);
  draftRef.current = draft;
  const snapshotRef = React.useRef(snapshot);
  snapshotRef.current = snapshot;
  const blockedRef = React.useRef(false);
  blockedRef.current = conflict !== null || offer !== null;
  const busyRef = React.useRef(false);
  const hintId = React.useId();

  const editCount = React.useMemo(() => countEdits(snapshot.saved, draft), [snapshot.saved, draft]);
  const dirty = editCount > 0;
  const guard = useUnsavedGuard(dirty);

  React.useEffect(() => {
    if (!leaveRequestRef) return;
    leaveRequestRef.current = guard.request;
    return () => {
      leaveRequestRef.current = null;
    };
  }, [leaveRequestRef, guard.request]);

  // Local draft persistence: curriculum-draft:${versionId}:${revision.id}.
  React.useEffect(() => {
    if (offer) return; // an undecided copy is left exactly as it was found
    const revision = snapshot.revision;
    if (!revision) return;
    if (!dirty) {
      clearLocalDrafts(versionId);
      setKeptLocally(false);
      return;
    }
    setKeptLocally(writeLocalDraft(versionId, revision, draft));
  }, [offer, dirty, draft, snapshot.revision, versionId]);

  const diffLabels = React.useMemo<DiffLabels>(
    () => ({
      title: t("intake.titleLabel"),
      unit: (n) => t("conflict.fieldUnit", { n }),
      unitTitle: (n) => `${t("conflict.fieldUnit", { n })} · ${t("review.unitTitle")}`,
      unitWeeks: (n) => `${t("conflict.fieldUnit", { n })} · ${t("review.duration")}`,
      unitTerm: (n) => `${t("conflict.fieldUnit", { n })} · ${t("conflict.fieldTerm")}`,
      unitTopics: (n) => `${t("conflict.fieldUnit", { n })} · ${t("review.topics")}`,
      unitVocabulary: (n) => `${t("conflict.fieldUnit", { n })} · ${t("review.vocabulary")}`,
      objective: (unit, n) => t("conflict.fieldObjective", { unit, n }),
      standards: (unit, n) => `${t("conflict.fieldObjective", { unit, n })} · ${t("review.standards")}`,
    }),
    [t],
  );

  const conflictDiff = React.useMemo<FieldDiff[]>(() => {
    if (!conflict) return [];
    if (!conflict.stored) return conflict.serverDiff;
    const local = compareDrafts(
      draft,
      { title: conflict.stored.version.title, units: toEditable(conflict.stored.units) },
      diffLabels,
    );
    return local.length > 0 ? local : conflict.serverDiff;
  }, [conflict, draft, diffLabels]);

  const offerDiff = React.useMemo<FieldDiff[]>(
    () => (offer ? compareDrafts({ title: offer.title, units: offer.units }, snapshot.saved, diffLabels) : []),
    [offer, snapshot.saved, diffLabels],
  );

  /* ------------------------------ conflict ------------------------------ */

  const loadStored = async () => {
    setConflict((cur) => (cur ? { ...cur, storedState: "loading" } : cur));
    const fresh = await getTeacherCurriculumDetail(versionId);
    setConflict((cur) => {
      if (!cur) return cur;
      const data = fresh.status === "success" ? fresh.data : null;
      if (!data || !data.revision) return { ...cur, storedState: "error" };
      return {
        currentRevision: data.revision,
        serverDiff: data.revision.number === cur.currentRevision.number ? cur.serverDiff : [],
        stored: { version: data.version, units: data.units, validatedRevision: data.validatedRevision },
        storedState: "ready",
      };
    });
  };

  const openConflict = (found: RevisionConflict) => {
    setPublishOpen(false);
    setConflict({
      currentRevision: found.currentRevision,
      serverDiff: found.diff,
      stored: found.stored,
      storedState: found.stored ? "ready" : "loading",
    });
    // The 409 did not carry the stored copy: read it to compare. It is held, not applied.
    if (!found.stored) void loadStored();
  };

  const keepMine = () => {
    if (!conflict?.stored) return;
    const mine = draftRef.current;
    const storedUnits = toEditable(conflict.stored.units, mine.units);
    setSnapshot({
      version: conflict.stored.version,
      revision: conflict.currentRevision,
      validatedRevision: conflict.stored.validatedRevision,
      saved: { title: conflict.stored.version.title, units: storedUnits },
    });
    setDraft({ title: mine.title, units: adoptSavedIdentity(mine.units, storedUnits) });
    setConflict(null);
    setSaveError(null);
  };

  const takeTheirs = () => {
    if (!conflict?.stored) return;
    const saved = { title: conflict.stored.version.title, units: toEditable(conflict.stored.units) };
    setSnapshot({
      version: conflict.stored.version,
      revision: conflict.currentRevision,
      validatedRevision: conflict.stored.validatedRevision,
      saved,
    });
    setDraft(saved);
    clearLocalDrafts(versionId);
    setConflict(null);
    setSaveError(null);
  };

  /* ---------------------------- local draft offer ----------------------- */

  const restoreOffer = () => {
    if (!offer) return;
    const savedUnits = toEditable(detail.units, offer.units);
    setSnapshot((cur) => ({ ...cur, saved: { title: cur.saved.title, units: savedUnits } }));
    setDraft({ title: offer.title, units: adoptSavedIdentity(offer.units, savedUnits) });
    setOffer(null);
  };

  const discardOffer = () => {
    clearLocalDrafts(versionId);
    setOffer(null);
  };

  /* --------------------------------- save ------------------------------- */

  /** Backend without draft revisions: the two older writes, then a re-read. */
  const saveWithoutRevision = async (base: Snapshot, sent: EditableDraft): Promise<boolean> => {
    const title = sent.title.trim();
    if (title && title !== base.version.title) {
      const meta = await api.updateCurriculumVersionMeta(versionId, { title });
      if (meta.status !== "success" || !meta.data) {
        setSaveError(errorText(meta.error, t("review.saveFailed")));
        return false;
      }
    }
    const units = toPayload(sent.units).map((u) => ({
      termNumber: u.termNumber,
      orderIndex: u.orderIndex,
      title: u.title,
      durationWeeks: u.durationWeeks,
      topics: u.topics,
      vocabulary: u.vocabulary,
      pacingStart: u.pacingStart,
      pacingEnd: u.pacingEnd,
      confidence: u.confidence,
      objectives: u.objectives.map((o) => ({
        text: o.text,
        requirement: o.requirement,
        cognitiveLevel: o.cognitiveLevel,
        standards: o.standards,
      })),
    }));
    const written = await api.saveCurriculumVersionUnits(versionId, units);
    if (written.status !== "success" || !written.data) {
      setSaveError(errorText(written.error, t("review.saveFailed")));
      return false;
    }
    const fresh = await getTeacherCurriculumDetail(versionId);
    if (fresh.status === "success" && fresh.data) {
      const saved = { title: fresh.data.version.title, units: toEditable(fresh.data.units, sent.units) };
      setSnapshot({
        version: fresh.data.version,
        revision: fresh.data.revision,
        validatedRevision: fresh.data.validatedRevision,
        saved,
      });
      setDraft((cur) => (cur === sent ? saved : { title: cur.title, units: adoptSavedIdentity(cur.units, saved.units) }));
    } else {
      setSnapshot((cur) => ({ ...cur, saved: sent }));
    }
    return true;
  };

  /** Saves exactly what is on screen. Resolves with the acknowledged revision. */
  const save = async (): Promise<{ ok: boolean; revision: DraftRevision | null }> => {
    const failed = { ok: false, revision: null };
    if (busyRef.current || blockedRef.current) return failed;
    const base = snapshotRef.current;
    const sent = draftRef.current;
    if (sent.units.length === 0) {
      // The server stores a plan with at least one unit.
      setSaveError(t("review.needsUnit"));
      return failed;
    }
    busyRef.current = true;
    setPhase("saving");
    setSaveError(null);
    try {
      if (!base.revision) {
        const ok = await saveWithoutRevision(base, sent);
        if (ok) toast(t("review.savedToast"), { tone: "success" });
        return { ok, revision: null };
      }
      const title = sent.title.trim();
      const result = await saveCurriculumContent(versionId, {
        expectedRevision: base.revision.number,
        ...(title ? { title } : {}),
        units: toPayload(sent.units),
      });
      if (result.status === "success" && result.data) {
        const saved = { title: result.data.version.title, units: toEditable(result.data.units, sent.units) };
        // The snapshot comes from this response. Typing that continued while
        // the request was in flight stays on screen as new unsaved edits.
        setSnapshot({
          version: result.data.version,
          revision: result.data.revision,
          validatedRevision: result.data.validatedRevision,
          saved,
        });
        setDraft((cur) => (cur === sent ? saved : { title: cur.title, units: adoptSavedIdentity(cur.units, saved.units) }));
        setStatusesStale(false);
        toast(t("review.savedRevisionToast", { revision: result.data.revision.number }), { tone: "success" });
        return { ok: true, revision: result.data.revision };
      }
      const found = revisionConflictOf(result);
      if (found) {
        openConflict(found);
        return failed;
      }
      setSaveError(
        result.status === "success" ? t("review.saveUnacknowledged") : errorText(result.error, t("review.saveFailed")),
      );
      return failed;
    } finally {
      busyRef.current = false;
      setPhase("idle");
    }
  };

  /* ------------------------------- validate ----------------------------- */

  /** After a check: take the re-read statuses of the SAME revision; text on screen is not replaced. */
  const refreshStatuses = async (revision: DraftRevision, validatedRevision: number | null) => {
    const fresh = await getTeacherCurriculumDetail(versionId);
    const data = fresh.status === "success" ? fresh.data : null;
    if (!data) {
      setSnapshot((cur) => (cur.revision?.number === revision.number ? { ...cur, validatedRevision } : cur));
      setStatusesStale(true);
      return;
    }
    if (!data.revision || data.revision.number !== revision.number) {
      // The draft was saved somewhere else in between: the teacher decides.
      if (data.revision) {
        openConflict({
          message: "",
          currentRevision: data.revision,
          diff: [],
          stored: { version: data.version, units: data.units, validatedRevision: data.validatedRevision },
        });
      }
      return;
    }
    const saved = { title: data.version.title, units: toEditable(data.units, snapshotRef.current.saved.units) };
    setSnapshot({
      version: data.version,
      revision: data.revision,
      validatedRevision: data.validatedRevision ?? validatedRevision,
      saved,
    });
    setDraft((cur) => ({ title: cur.title, units: adoptSavedIdentity(cur.units, saved.units) }));
    setStatusesStale(false);
  };

  const check = async (revision: DraftRevision) => {
    if (busyRef.current || blockedRef.current) return;
    busyRef.current = true;
    setPhase("validating");
    try {
      const result = await validateCurriculumRevision(versionId, revision.number);
      if (result.status === "success" && result.data) {
        if (!result.data.catalogueAvailable) {
          setCatalogueDown(true);
          return;
        }
        setCatalogueDown(false);
        toast(t("review.validatedToast", { valid: result.data.valid, invalid: result.data.invalid }), {
          tone: "success",
        });
        await refreshStatuses(revision, result.data.validatedRevision);
        return;
      }
      const found = revisionConflictOf(result);
      if (found) {
        openConflict(found);
        return;
      }
      toast(errorText(result.error, tc("states.errorToast")), { tone: "error" });
    } finally {
      busyRef.current = false;
      setPhase("idle");
    }
  };

  /** Save first, then validate the revision the save returned. */
  const saveAndCheck = async () => {
    if (busyRef.current || blockedRef.current) return;
    if (countEdits(snapshotRef.current.saved, draftRef.current) === 0) {
      if (snapshotRef.current.revision) await check(snapshotRef.current.revision);
      return;
    }
    const outcome = await save();
    if (outcome.ok && outcome.revision) await check(outcome.revision);
  };

  /* --------------------------------- leave ------------------------------ */

  const saveAndLeave = async () => {
    setLeaveSaving(true);
    const outcome = await save();
    setLeaveSaving(false);
    if (outcome.ok) guard.discard();
    else guard.keepEditing();
  };

  const discardAndLeave = () => {
    clearLocalDrafts(versionId);
    setDraft(snapshotRef.current.saved);
    guard.discard();
  };

  /* -------------------------------- publish ----------------------------- */

  const onPublishOutcome = (outcome: PublishOutcome) => {
    setPublishOpen(false);
    clearLocalDrafts(versionId);
    if (outcome.status === "SCHEDULED_ASSIGNMENTS") {
      toast(t("publish.scheduledToast", { date: formatDate(outcome.effectiveFrom) }), { tone: "success" });
    } else if (outcome.status === "ACTIVE") {
      toast(t("publish.publishedToast", { count: outcome.count }), { tone: "success" });
    } else {
      // The server named no assignment state: say what is known, no more.
      toast(t("publish.receiptToast"));
    }
    onPublished(outcome.versionId);
  };

  /* -------------------------------- editing ----------------------------- */

  const setUnits = (update: (units: EditableUnit[]) => EditableUnit[]) =>
    setDraft((cur) => ({ ...cur, units: update(cur.units) }));

  const patchUnit = (key: string, patch: Partial<EditableUnit>) =>
    setUnits((prev) => prev.map((u) => (u.key === key ? { ...u, ...patch } : u)));

  const moveUnit = (index: number, dir: -1 | 1) =>
    setUnits((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });

  const addUnit = () =>
    setUnits((prev) => [
      ...prev,
      {
        key: nextKey(),
        id: null,
        termNumber: prev.length > 0 ? prev[prev.length - 1].termNumber : 1,
        title: "",
        durationWeeks: 1,
        topics: [],
        vocabulary: [],
        pacingStart: null,
        pacingEnd: null,
        confidence: null,
        termLabel: undefined,
        startDate: undefined,
        endDate: undefined,
        objectives: [],
      },
    ]);

  const patchObjective = (unitKey: string, objKey: string, patch: Partial<EditableObjective>) =>
    setUnits((prev) =>
      prev.map((u) =>
        u.key === unitKey
          ? { ...u, objectives: u.objectives.map((o) => (o.key === objKey ? { ...o, ...patch } : o)) }
          : u,
      ),
    );

  /* --------------------------------- render ----------------------------- */

  const version = snapshot.version;
  const revision = snapshot.revision;
  const units = draft.units;
  const editable = isEditableVersionStatus(version.status) && offer === null;
  const chip = versionStatusChip(version.status, t);
  const busy = phase !== "idle";
  const blocked = conflict !== null || offer !== null;
  const checkedOnRevision = revision !== null && snapshot.validatedRevision === revision.number;

  // Server-truth standard states of the SAVED copy (drive the publish acknowledgement gate).
  const savedStandards = snapshot.saved.units.flatMap((u) => u.objectives.flatMap((o) => o.standards));
  const hasPendingStandards = savedStandards.some((s) => s.validationStatus === "pending");
  const hasInvalidStandards = savedStandards.some((s) => s.validationStatus === "invalid");

  const canSave = editable && dirty && !busy && !blocked;
  const canCheck = editable && !busy && !blocked && revision !== null;
  const canPublish = editable && !dirty && !busy && !blocked && revision !== null;
  const publishHint = conflict
    ? t("conflict.blocked")
    : offer
      ? t("localDraft.blocked")
      : revision === null
        ? t("review.noRevision")
        : dirty
          ? t("review.publishHintDirty")
          : null;

  return (
    <div className="flex flex-col gap-4" data-review-state={conflict ? "conflict" : dirty ? "dirty" : phase}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            shape="rounded"
            onClick={() => guard.request(onBack)}
            leftIcon={<ArrowLeft className="size-4" aria-hidden />}
          >
            {tc("actions.back")}
          </Button>
          <h2 className="min-w-0 truncate font-heading text-xl font-bold text-ink">{t("review.title")}</h2>
          <Badge tone={chip.tone} dot>{chip.label}</Badge>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" shape="rounded" loading={phase === "saving"} onClick={() => void save()} disabled={!canSave}>
              {tc("actions.save")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              shape="rounded"
              loading={phase === "validating"}
              onClick={() => void saveAndCheck()}
              leftIcon={<ShieldCheck className="size-4" aria-hidden />}
              disabled={!canCheck}
            >
              {phase === "validating"
                ? t("review.validating")
                : dirty
                  ? t("review.saveAndCheck")
                  : t("review.validate")}
            </Button>
            <Button
              variant="dark"
              size="sm"
              shape="rounded"
              onClick={() => {
                if (canPublish) setPublishOpen(true);
              }}
              disabled={!canPublish}
              aria-describedby={publishHint ? hintId : undefined}
            >
              {t("publish.cta")}
            </Button>
          </div>
          {publishHint && (
            <p id={hintId} className="text-xs font-bold text-muted-strong">
              {publishHint}
            </p>
          )}
        </div>
      </div>

      {revision && (
        <p className="text-xs font-bold text-muted-strong" data-saved-revision={revision.number}>
          {revision.savedAt
            ? t("review.savedRevision", { revision: revision.number, date: formatDateTime(revision.savedAt) })
            : t("review.savedRevisionNoDate", { revision: revision.number })}
          {" · "}
          {checkedOnRevision
            ? t("review.checkedOnRevision", { revision: revision.number })
            : t("review.notCheckedOnRevision", { revision: revision.number })}
        </p>
      )}

      {offer && revision && (
        <LocalDraftOffer
          storedAt={offer.storedAt}
          baseRevision={offer.baseRevision.number}
          currentRevision={revision.number}
          diff={offerDiff}
          onRestore={restoreOffer}
          onDiscard={discardOffer}
        />
      )}

      {conflict && (
        <RevisionConflictPanel
          revision={conflict.currentRevision.number}
          diff={conflictDiff}
          stored={conflict.storedState}
          onRetryStored={() => void loadStored()}
          onKeepMine={keepMine}
          onTakeTheirs={takeTheirs}
        />
      )}

      {saveError && <FormErrorBanner title={t("review.notSavedTitle")}>{saveError}</FormErrorBanner>}

      {dirty && !offer && (
        <div
          role="status"
          aria-live="polite"
          data-unsaved-edits={editCount}
          className="rounded-input border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800"
        >
          {revision
            ? t("review.unsavedBanner", { count: editCount, revision: revision.number })
            : t("review.unsavedBannerNoRevision", { count: editCount })}{" "}
          {revision && (keptLocally ? t("review.keptLocally") : t("review.notKeptLocally"))}
        </div>
      )}

      {/* Draft banner — the plan is saved but not teaching yet. */}
      {editable && !dirty && !conflict && (
        <div
          role="status"
          className="rounded-input border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-800"
        >
          {t("review.banner")}
        </div>
      )}

      {catalogueDown && (
        <div
          role="status"
          className="rounded-input border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800"
        >
          {t("review.catalogueDown")}
        </div>
      )}

      {statusesStale && (
        <div role="status" className="rounded-input border border-default bg-surface px-4 py-3 text-sm font-bold text-muted-strong">
          {t("review.statusesStale")}
        </div>
      )}

      {detail.source && <SourceSummary source={detail.source} />}

      <ObjectiveMappingsPanel
        versionId={versionId}
        mappingAttention={detail.mappingAttention}
        unverifiedStandards={detail.unverifiedStandards}
      />

      <Card padding="sm" className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <Label htmlFor="review-version-title">{t("intake.titleLabel")}</Label>
          <Input
            id="review-version-title"
            value={draft.title}
            disabled={!editable}
            onChange={(e) => {
              const title = e.target.value;
              setDraft((cur) => ({ ...cur, title }));
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 pb-2">
          <Badge tone="teal" dot>{subjectLabel(version.subject, t, tsn)}</Badge>
          {version.gradeLevel != null && <Badge tone="neutral">{version.gradeLevel}</Badge>}
          {version.academicYear != null && <Badge tone="neutral">{version.academicYear}</Badge>}
          <Badge tone="neutral">v{version.versionNumber}</Badge>
        </div>
      </Card>

      {units.map((unit, index) => {
        const lowConfidence = unit.confidence != null && unit.confidence < 0.7;
        const statedDates = [unit.startDate, unit.endDate].filter((d): d is string => Boolean(d)).map((d) => formatDate(d));
        return (
          <Card key={unit.key} padding="sm" className={cn(lowConfidence && "border-l-4 border-l-amber-400")}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="grid flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_90px_90px]">
                <div>
                  <Label htmlFor={`unit-title-${unit.key}`}>{t("review.unitTitle")}</Label>
                  <Input
                    id={`unit-title-${unit.key}`}
                    value={unit.title}
                    disabled={!editable}
                    onChange={(e) => patchUnit(unit.key, { title: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor={`unit-weeks-${unit.key}`}>{t("review.duration")}</Label>
                  <Input
                    id={`unit-weeks-${unit.key}`}
                    type="number"
                    min={1}
                    value={String(unit.durationWeeks)}
                    disabled={!editable}
                    onChange={(e) => patchUnit(unit.key, { durationWeeks: Math.max(1, Number(e.target.value) || 1) })}
                  />
                </div>
                <div>
                  <Label htmlFor={`unit-term-${unit.key}`}>{t("review.term", { n: unit.termNumber })}</Label>
                  <Input
                    id={`unit-term-${unit.key}`}
                    type="number"
                    min={1}
                    max={4}
                    value={String(unit.termNumber)}
                    disabled={!editable}
                    onChange={(e) =>
                      patchUnit(unit.key, { termNumber: Math.min(4, Math.max(1, Number(e.target.value) || 1)) })
                    }
                  />
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!editable || index === 0}
                  onClick={() => moveUnit(index, -1)}
                  aria-label={`${t("review.moveUp")}: ${unit.title || t("review.unitTitle")}`}
                  className="grid size-9 place-items-center rounded-md border border-default bg-card text-muted hover:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={!editable || index === units.length - 1}
                  onClick={() => moveUnit(index, 1)}
                  aria-label={`${t("review.moveDown")}: ${unit.title || t("review.unitTitle")}`}
                  className="grid size-9 place-items-center rounded-md border border-default bg-card text-muted hover:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={!editable}
                  onClick={() => setUnits((prev) => prev.filter((u) => u.key !== unit.key))}
                  aria-label={`${t("review.removeUnit")}: ${unit.title || t("review.unitTitle")}`}
                  className="grid size-9 place-items-center rounded-md border border-default bg-card text-error hover:bg-red-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </div>

            {(unit.termLabel || statedDates.length > 0) && (
              <p className="mt-2 text-xs font-bold text-muted-strong">
                {t("source.statedInFile")}{" "}
                {[unit.termLabel, statedDates.join(" – ")].filter(Boolean).join(" · ")}
              </p>
            )}

            {lowConfidence && (
              <p className="mt-2 text-sm font-bold text-amber-700">
                {t("review.lowConfidence")}{" "}
                <span className="font-extrabold">
                  {t("review.confidence")}: {Math.round((unit.confidence ?? 0) * 100)}%
                </span>
              </p>
            )}

            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div>
                <Label htmlFor={`unit-topics-${unit.key}`}>{t("review.topics")}</Label>
                <ChipListEditor
                  id={`unit-topics-${unit.key}`}
                  values={unit.topics}
                  disabled={!editable}
                  onChange={(topics) => patchUnit(unit.key, { topics })}
                  inputLabel={t("review.topics")}
                  removeLabel={tc("actions.remove")}
                />
              </div>
              <div>
                <Label htmlFor={`unit-vocab-${unit.key}`}>{t("review.vocabulary")}</Label>
                <ChipListEditor
                  id={`unit-vocab-${unit.key}`}
                  values={unit.vocabulary}
                  disabled={!editable}
                  onChange={(vocabulary) => patchUnit(unit.key, { vocabulary })}
                  inputLabel={t("review.vocabulary")}
                  removeLabel={tc("actions.remove")}
                />
              </div>
            </div>

            <div className="mt-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-700">{t("review.objectives")}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  shape="rounded"
                  disabled={!editable}
                  leftIcon={<Plus className="size-4" aria-hidden />}
                  onClick={() =>
                    patchUnit(unit.key, {
                      objectives: [
                        ...unit.objectives,
                        {
                          key: nextKey(),
                          id: null,
                          text: "",
                          requirement: "required",
                          cognitiveLevel: null,
                          standards: [],
                          sourceAnchor: undefined,
                          catalogueStatus: undefined,
                          skillMatchStatus: undefined,
                          teacherConstraints: undefined,
                        },
                      ],
                    })
                  }
                >
                  {t("review.addObjective")}
                </Button>
              </div>

              <div className="flex flex-col gap-2.5">
                {unit.objectives.map((obj) => (
                  <div key={obj.key} className="rounded-input border border-default bg-surface/50 p-3" data-objective-id={obj.id ?? ""}>
                    <div className="flex items-start gap-2">
                      <textarea
                        rows={2}
                        value={obj.text}
                        disabled={!editable}
                        aria-label={t("review.objectives")}
                        onChange={(e) => patchObjective(unit.key, obj.key, { text: e.target.value })}
                        className={cn(textareaClass, "flex-1")}
                      />
                      <button
                        type="button"
                        disabled={!editable}
                        onClick={() =>
                          patchUnit(unit.key, { objectives: unit.objectives.filter((o) => o.key !== obj.key) })
                        }
                        aria-label={`${tc("actions.remove")}: ${obj.text || t("review.objectives")}`}
                        className="grid size-9 shrink-0 place-items-center rounded-md border border-default bg-card text-error hover:bg-red-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>

                    <ObjectiveStatuses
                      catalogueStatus={obj.catalogueStatus}
                      skillMatchStatus={obj.skillMatchStatus}
                      stale={objectiveChanged(snapshot.saved, unit.key, obj)}
                    />
                    <TeacherConstraints lines={obj.teacherConstraints} />
                    <ObjectiveSource versionId={versionId} objectiveId={obj.id} anchor={obj.sourceAnchor} />

                    <div className="mt-2">
                      <Label htmlFor={`obj-standards-${obj.key}`} className="mb-1.5">
                        {t("review.standards")}
                      </Label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {obj.standards.map((s) => {
                          const sc = standardChip(s.validationStatus, t);
                          return (
                            <span key={s.key} className="inline-flex flex-col items-start gap-1">
                              <Badge tone={sc.tone} dot>
                                <span className="font-mono">{s.code}</span>
                                <span aria-hidden>·</span>
                                {sc.label}
                                <button
                                  type="button"
                                  disabled={!editable}
                                  aria-label={`${tc("actions.remove")}: ${s.code}`}
                                  onClick={() =>
                                    patchObjective(unit.key, obj.key, {
                                      standards: obj.standards.filter((x) => x.key !== s.key),
                                    })
                                  }
                                  className="ml-0.5 rounded-full px-1 hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                  ×
                                </button>
                              </Badge>
                              {s.validationStatus === "invalid" && s.suggestions.length > 0 && (
                                <span className="flex flex-wrap gap-1">
                                  {s.suggestions.map((sug) => (
                                    <button
                                      key={sug}
                                      type="button"
                                      disabled={!editable}
                                      onClick={() =>
                                        patchObjective(unit.key, obj.key, {
                                          standards: obj.standards.map((x) =>
                                            x.key === s.key
                                              ? { ...x, code: sug, validationStatus: "pending", suggestions: [] }
                                              : x,
                                          ),
                                        })
                                      }
                                      className="rounded-pill border border-default bg-card px-2 py-0.5 font-mono text-xs font-bold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                    >
                                      {sug}
                                    </button>
                                  ))}
                                </span>
                              )}
                            </span>
                          );
                        })}
                        <StandardAdder
                          id={`obj-standards-${obj.key}`}
                          disabled={!editable}
                          label={t("review.standards")}
                          addLabel={tc("actions.add")}
                          onAdd={(code) => {
                            if (obj.standards.some((x) => x.code === code)) return;
                            patchObjective(unit.key, obj.key, {
                              standards: [
                                ...obj.standards,
                                { key: nextKey(), code, validationStatus: "pending", suggestions: [] },
                              ],
                            });
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        );
      })}

      <div>
        <Button
          variant="secondary"
          size="sm"
          shape="rounded"
          disabled={!editable}
          leftIcon={<Plus className="size-4" aria-hidden />}
          onClick={addUnit}
        >
          {t("review.addUnit")}
        </Button>
      </div>

      {publishOpen && canPublish && revision && (
        <PublishSheet
          open
          onClose={() => setPublishOpen(false)}
          versionId={versionId}
          revision={revision}
          checkedOnRevision={checkedOnRevision}
          hasPendingStandards={hasPendingStandards}
          hasInvalidStandards={hasInvalidStandards}
          onPublished={onPublishOutcome}
          onConflict={openConflict}
        />
      )}

      <LeaveDialog
        open={guard.confirming}
        editCount={editCount}
        revision={revision ? revision.number : null}
        keptLocally={keptLocally}
        canSave={!blocked && !busy}
        saving={leaveSaving}
        onSaveAndLeave={() => void saveAndLeave()}
        onStay={guard.keepEditing}
        onDiscard={discardAndLeave}
      />
    </div>
  );
}

/** Small inline "add a standard code" input, keyboard-first. */
function StandardAdder({
  id,
  disabled,
  label,
  addLabel,
  onAdd,
}: {
  id: string;
  disabled?: boolean;
  label: string;
  addLabel: string;
  onAdd: (code: string) => void;
}) {
  const [draft, setDraft] = React.useState("");
  const add = () => {
    const code = draft.trim();
    if (!code) return;
    onAdd(code);
    setDraft("");
  };
  return (
    <span className="inline-flex items-center gap-1">
      <input
        id={id}
        type="text"
        value={draft}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
        className="h-8 w-32 rounded-md border border-default bg-card px-2 font-mono text-xs text-ink outline-none placeholder:text-muted-faint focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={add}
        aria-label={`${addLabel}: ${label}`}
        className="grid size-8 place-items-center rounded-md border border-default bg-card text-primary hover:bg-primary/5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </span>
  );
}
