"use client";

/**
 * Review editor (teacher.curriculum.review.*) for a parsed draft version.
 *
 * Loads the real version detail, edits units in local state, and saves via
 * api.saveCurriculumVersionUnits (array order = orderIndex). Standards render
 * their catalogue validationStatus as dot+text chips (never color-only);
 * invalid codes surface catalogue suggestions from validationEvidence. Units
 * parsed with confidence < 0.7 get an amber left border PLUS the
 * review.lowConfidence sentence. Publishing runs through PublishSheet.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, ShieldCheck, Trash2 } from "lucide-react";
import * as api from "@/lib/api";
import type { CurriculumVersionUnit } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Badge, Button, Card, Input, Label, useToast, type BadgeTone } from "@/components/primitives";
import { ErrorState, Loading } from "@/components/states";
import { PublishSheet, type PublishOutcome } from "./PublishSheet";
import { ChipListEditor, isEditableVersionStatus, subjectLabel, textareaClass, versionStatusChip } from "./shared";
import { formatDate } from "@/lib/time";

// ---------- local editable model ----------

interface EditableStandard {
  key: string;
  code: string;
  validationStatus: "valid" | "invalid" | "pending";
  suggestions: string[];
}

interface EditableObjective {
  key: string;
  text: string;
  requirement: string;
  cognitiveLevel: string | null;
  standards: EditableStandard[];
}

interface EditableUnit {
  key: string;
  termNumber: number;
  title: string;
  durationWeeks: number;
  topics: string[];
  vocabulary: string[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  objectives: EditableObjective[];
}

let keySeq = 0;
const nextKey = () => `k${++keySeq}`;

function toEditable(units: CurriculumVersionUnit[]): EditableUnit[] {
  return [...units]
    .sort((a, b) => a.termNumber - b.termNumber || a.orderIndex - b.orderIndex)
    .map((u) => ({
      key: u.id || nextKey(),
      termNumber: u.termNumber,
      title: u.title,
      durationWeeks: u.durationWeeks,
      topics: u.topics ?? [],
      vocabulary: u.vocabulary ?? [],
      pacingStart: u.pacingStart,
      pacingEnd: u.pacingEnd,
      confidence: u.confidence,
      objectives: [...(u.objectives ?? [])]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((o) => ({
          key: o.id || nextKey(),
          text: o.text,
          requirement: o.requirement,
          cognitiveLevel: o.cognitiveLevel,
          standards: (o.standards ?? []).map((s) => ({
            key: s.id || nextKey(),
            code: s.code,
            validationStatus:
              s.validationStatus === "valid" || s.validationStatus === "invalid"
                ? s.validationStatus
                : "pending",
            suggestions: Array.isArray((s.validationEvidence as { suggestions?: unknown[] })?.suggestions)
              ? ((s.validationEvidence as { suggestions?: unknown[] }).suggestions ?? [])
                  .map((c) =>
                    typeof c === "string" ? c : String((c as { code?: unknown })?.code ?? ""),
                  )
                  .filter(Boolean)
                  .slice(0, 3)
              : [],
          })),
        })),
    }));
}

function standardChip(
  status: EditableStandard["validationStatus"],
  t: (key: string) => string,
): { tone: BadgeTone; label: string } {
  if (status === "valid") return { tone: "success", label: t("review.validName") };
  if (status === "invalid") return { tone: "error", label: t("review.invalidName") };
  return { tone: "neutral", label: t("review.pendingName") };
}

// ---------- component ----------

export interface ReviewEditorProps {
  versionId: string;
  onBack: () => void;
  /** A publish persisted — the caller should jump to the Published tab. */
  onPublished: () => void;
}

export function ReviewEditor({ versionId, onBack, onPublished }: ReviewEditorProps) {
  const t = useTranslations("teacher.curriculum");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();

  const detail = useResult(() => api.getCurriculumVersion(versionId), [versionId]);
  const [units, setUnits] = React.useState<EditableUnit[]>([]);
  const [versionTitle, setVersionTitle] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [validating, setValidating] = React.useState(false);
  const [catalogueDown, setCatalogueDown] = React.useState(false);
  const [publishOpen, setPublishOpen] = React.useState(false);

  React.useEffect(() => {
    if (detail.status === "success" && detail.data) {
      setUnits(toEditable(detail.data.units));
      setVersionTitle(String(detail.data.version.title ?? ""));
    }
  }, [detail.status, detail.data]);

  if (detail.status === "loading") return <Loading label={tc("states.loading")} />;
  if (detail.status === "error" || !detail.data) {
    return (
      <ErrorState
        body={detail.error?.message}
        onRetry={detail.reload}
        refText={detail.error?.ref ? tc("states.errorRef", { ref: detail.error.ref }) : undefined}
      />
    );
  }

  const version = detail.data.version;
  const editable = isEditableVersionStatus(String(version.status));
  const chip = versionStatusChip(String(version.status), t);

  // Server-truth standard states (drive the publish acknowledgement gate).
  const serverStandards = detail.data.units.flatMap((u) =>
    u.objectives.flatMap((o) => o.standards),
  );
  const hasPendingStandards = serverStandards.some(
    (s) => s.validationStatus !== "valid" && s.validationStatus !== "invalid",
  );
  const hasInvalidStandards = serverStandards.some((s) => s.validationStatus === "invalid");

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
        termNumber: prev.length > 0 ? prev[prev.length - 1].termNumber : 1,
        title: "",
        durationWeeks: 1,
        topics: [],
        vocabulary: [],
        pacingStart: null,
        pacingEnd: null,
        confidence: null,
        objectives: [],
      },
    ]);

  const patchObjective = (unitKey: string, objKey: string, patch: Partial<EditableObjective>) =>
    setUnits((prev) =>
      prev.map((u) =>
        u.key === unitKey
          ? {
              ...u,
              objectives: u.objectives.map((o) => (o.key === objKey ? { ...o, ...patch } : o)),
            }
          : u,
      ),
    );

  const save = async () => {
    setSaving(true);
    // Version title travels via the meta PATCH; units via the units PUT.
    const trimmedTitle = versionTitle.trim();
    if (trimmedTitle && trimmedTitle !== String(version.title ?? "")) {
      const metaR = await api.updateCurriculumVersionMeta(versionId, { title: trimmedTitle });
      if (metaR.status !== "success" || !metaR.data) {
        setSaving(false);
        toast(errorText(metaR.error, tc("validation.saveFailed")), { tone: "error" });
        return;
      }
    }
    const payload = units.map((u, i) => ({
      termNumber: u.termNumber,
      orderIndex: i, // array order is the order
      title: u.title,
      durationWeeks: u.durationWeeks,
      topics: u.topics,
      vocabulary: u.vocabulary,
      pacingStart: u.pacingStart,
      pacingEnd: u.pacingEnd,
      confidence: u.confidence,
      objectives: u.objectives
        .filter((o) => o.text.trim())
        .map((o) => ({
          text: o.text,
          requirement: o.requirement,
          cognitiveLevel: o.cognitiveLevel,
          standards: o.standards.map((s) => s.code),
        })),
    }));
    const r = await api.saveCurriculumVersionUnits(versionId, payload);
    setSaving(false);
    if (r.status === "success" && r.data) {
      toast(t("review.savedToast"), { tone: "success" });
      detail.reload(); // edits re-open validation server-side — re-sync chips
    } else {
      toast(errorText(r.error, tc("validation.saveFailed")), { tone: "error" });
    }
  };

  const validate = async () => {
    setValidating(true);
    const r = await api.validateCurriculumStandards(versionId);
    setValidating(false);
    if (r.status === "success" && r.data) {
      if (!r.data.catalogueAvailable) {
        setCatalogueDown(true);
        return;
      }
      setCatalogueDown(false);
      toast(t("review.validatedToast", { valid: r.data.valid, invalid: r.data.invalid }), {
        tone: "success",
      });
      detail.reload();
    } else {
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  const onPublishOutcome = (outcome: PublishOutcome) => {
    setPublishOpen(false);
    if (outcome.status === "SCHEDULED_ASSIGNMENTS") {
      toast(t("publish.scheduledToast", { date: formatDate(outcome.effectiveFrom) }), {
        tone: "success",
      });
    } else {
      toast(t("publish.publishedToast", { count: outcome.count }), { tone: "success" });
    }
    onPublished();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            shape="rounded"
            onClick={onBack}
            leftIcon={<ArrowLeft className="size-4" aria-hidden />}
          >
            {tc("actions.back")}
          </Button>
          <h2 className="min-w-0 truncate font-heading text-xl font-bold text-ink">
            {t("review.title")}
          </h2>
          <Badge tone={chip.tone} dot>{chip.label}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            shape="rounded"
            loading={validating}
            onClick={validate}
            leftIcon={<ShieldCheck className="size-4" aria-hidden />}
            disabled={!editable}
          >
            {validating ? t("review.validating") : t("review.validate")}
          </Button>
          <Button size="sm" shape="rounded" loading={saving} onClick={save} disabled={!editable}>
            {tc("actions.save")}
          </Button>
          <Button
            variant="dark"
            size="sm"
            shape="rounded"
            onClick={() => setPublishOpen(true)}
            disabled={!editable}
          >
            {t("publish.cta")}
          </Button>
        </div>
      </div>

      {/* Draft banner — the plan is saved but not teaching yet. */}
      {editable && (
        <div
          role="status"
          className="rounded-input border border-blue-200 bg-blue-50 px-4 py-3 text-[13.5px] font-bold text-blue-800"
        >
          {t("review.banner")}
        </div>
      )}

      {catalogueDown && (
        <div
          role="status"
          className="rounded-input border border-amber-200 bg-amber-50 px-4 py-3 text-[13.5px] font-bold text-amber-800"
        >
          {t("review.catalogueDown")}
        </div>
      )}

      <Card padding="sm" className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <Label htmlFor="review-version-title">{t("intake.titleLabel")}</Label>
          <Input
            id="review-version-title"
            value={versionTitle}
            disabled={!editable}
            onChange={(e) => setVersionTitle(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 pb-2">
          <Badge tone="teal" dot>{subjectLabel(String(version.subject), t)}</Badge>
          {version.gradeLevel != null && <Badge tone="neutral">{String(version.gradeLevel)}</Badge>}
          {version.academicYear != null && (
            <Badge tone="neutral">{String(version.academicYear)}</Badge>
          )}
          <Badge tone="neutral">v{String(version.versionNumber)}</Badge>
        </div>
      </Card>

      {units.map((unit, index) => {
        const lowConfidence = unit.confidence != null && unit.confidence < 0.7;
        return (
          <Card
            key={unit.key}
            padding="sm"
            className={cn(lowConfidence && "border-l-4 border-l-amber-400")}
          >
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
                    onChange={(e) =>
                      patchUnit(unit.key, {
                        durationWeeks: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                  />
                </div>
                <div>
                  <Label htmlFor={`unit-term-${unit.key}`}>
                    {t("review.term", { n: unit.termNumber })}
                  </Label>
                  <Input
                    id={`unit-term-${unit.key}`}
                    type="number"
                    min={1}
                    max={4}
                    value={String(unit.termNumber)}
                    disabled={!editable}
                    onChange={(e) =>
                      patchUnit(unit.key, {
                        termNumber: Math.min(4, Math.max(1, Number(e.target.value) || 1)),
                      })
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
                  className="grid size-9 place-items-center rounded-[10px] border border-default bg-card text-muted hover:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={!editable || index === units.length - 1}
                  onClick={() => moveUnit(index, 1)}
                  aria-label={`${t("review.moveDown")}: ${unit.title || t("review.unitTitle")}`}
                  className="grid size-9 place-items-center rounded-[10px] border border-default bg-card text-muted hover:bg-surface disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={!editable}
                  onClick={() => setUnits((prev) => prev.filter((u) => u.key !== unit.key))}
                  aria-label={`${t("review.removeUnit")}: ${unit.title || t("review.unitTitle")}`}
                  className="grid size-9 place-items-center rounded-[10px] border border-default bg-card text-error hover:bg-red-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </div>

            {lowConfidence && (
              <p className="mt-2 text-[13px] font-bold text-amber-700">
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
                <span className="text-[13px] font-extrabold text-slate-700">
                  {t("review.objectives")}
                </span>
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
                          text: "",
                          requirement: "required",
                          cognitiveLevel: null,
                          standards: [],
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
                  <div
                    key={obj.key}
                    className="rounded-input border border-default bg-surface/50 p-3"
                  >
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
                          patchUnit(unit.key, {
                            objectives: unit.objectives.filter((o) => o.key !== obj.key),
                          })
                        }
                        aria-label={`${tc("actions.remove")}: ${obj.text || t("review.objectives")}`}
                        className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-default bg-card text-error hover:bg-red-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>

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
                                              ? {
                                                  ...x,
                                                  code: sug,
                                                  validationStatus: "pending",
                                                  suggestions: [],
                                                }
                                              : x,
                                          ),
                                        })
                                      }
                                      className="rounded-pill border border-default bg-card px-2 py-0.5 font-mono text-[11px] font-bold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
                                {
                                  key: nextKey(),
                                  code,
                                  validationStatus: "pending",
                                  suggestions: [],
                                },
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

      {publishOpen && (
        <PublishSheet
          open
          onClose={() => setPublishOpen(false)}
          versionId={versionId}
          hasPendingStandards={hasPendingStandards}
          hasInvalidStandards={hasInvalidStandards}
          onPublished={onPublishOutcome}
        />
      )}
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
        className="h-8 w-32 rounded-[10px] border border-default bg-card px-2 font-mono text-[12px] text-ink outline-none placeholder:text-muted-faint focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={add}
        aria-label={`${addLabel}: ${label}`}
        className="grid size-8 place-items-center rounded-[10px] border border-default bg-card text-primary hover:bg-primary/5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </span>
  );
}
