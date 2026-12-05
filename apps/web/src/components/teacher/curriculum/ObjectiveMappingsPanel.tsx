"use client";

/**
 * AG3 (U3, U5) — Objective skill-mapping review + DV2 batch confirmation +
 * unverified standard codes callout.
 *
 * Renders verbatim server proposals from
 * GET /api/teacher/curriculum/versions/:versionId/mappings and confirms
 * proposed mappings in one call via
 * POST /api/teacher/curriculum/versions/:versionId/mappings/confirm-batch.
 * Never infers a skill match or standard validity on the client.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import {
  confirmCurriculumMappingsBatch,
  getCurriculumMappings,
  type CurriculumMappingReview,
  type MappingAttention,
  type ObjectiveMappingRow,
} from "@/lib/api/teacher-curriculum";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Badge, Button, Card, useToast, type BadgeTone } from "@/components/primitives";

function statusTone(status: string): BadgeTone {
  if (status === "confirmed") return "success";
  if (status === "proposed") return "warning";
  if (status === "unmapped") return "error";
  return "neutral";
}

function statusLabel(status: string, t: ReturnType<typeof useTranslations>): string {
  if (status === "confirmed") return t("mappings.statusConfirmed");
  if (status === "proposed") return t("mappings.statusProposed");
  if (status === "unmapped") return t("mappings.statusUnmapped");
  if (status === "no_match") return t("mappings.statusNoMatch");
  return status;
}

export interface ObjectiveMappingsPanelProps {
  versionId: string;
  /** DV2 server-provided mapping attention from version detail (null when absent). */
  mappingAttention?: MappingAttention | null;
  /** DV2 server-provided unverified standard codes from version detail. */
  unverifiedStandards?: readonly string[];
  /** Called after a batch confirm updates server mappings. */
  onMappingsUpdated?: () => void;
}

export function ObjectiveMappingsPanel({
  versionId,
  mappingAttention = null,
  unverifiedStandards: initialUnverified = [],
  onMappingsUpdated,
}: ObjectiveMappingsPanelProps) {
  const t = useTranslations("teacher.curriculum");
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const { toast } = useToast();

  const [review, setReview] = React.useState<CurriculumMappingReview | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [confirming, setConfirming] = React.useState(false);

  const loadMappings = React.useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await getCurriculumMappings(versionId);
      if (res && res.status === "success" && res.data) {
        setReview(res.data);
        setSelectedIds(res.data.mappingAttention.objectiveIds);
      } else {
        setLoadFailed(true);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [versionId]);

  React.useEffect(() => {
    let alive = true;
    setReview(null);
    setLoadFailed(false);
    setLoading(true);
    void Promise.resolve(getCurriculumMappings(versionId))
      .then((res) => {
        if (!alive) return;
        if (res && res.status === "success" && res.data) {
          setReview(res.data);
          setSelectedIds(res.data.mappingAttention.objectiveIds);
        } else {
          setLoadFailed(true);
        }
      })
      .catch(() => {
        if (alive) setLoadFailed(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [versionId]);

  const unverifiedCodes = React.useMemo(() => {
    const merged = new Set<string>(initialUnverified);
    for (const code of review?.unverifiedStandards ?? []) merged.add(code);
    return [...merged].sort((a, b) => a.localeCompare(b));
  }, [initialUnverified, review?.unverifiedStandards]);

  const reviewItems = React.useMemo(() => {
    if (!review) return [] as Array<{ unitTitle: string; objective: ObjectiveMappingRow }>;
    const items: Array<{ unitTitle: string; objective: ObjectiveMappingRow }> = [];
    for (const unit of review.units) {
      for (const objective of unit.objectives) {
        if (objective.needsReview || objective.mappingStatus === "proposed" || objective.mappingStatus === "unmapped") {
          items.push({ unitTitle: unit.title, objective });
        }
      }
    }
    return items;
  }, [review]);

  const confirmableIds = React.useMemo(
    () =>
      reviewItems
        .filter((item) => item.objective.mappingStatus === "proposed" && item.objective.skillRefs.length > 0)
        .map((item) => item.objective.id),
    [reviewItems],
  );

  const selectedConfirmable = React.useMemo(
    () => selectedIds.filter((id) => confirmableIds.includes(id)),
    [selectedIds, confirmableIds],
  );

  const toggleObjective = (objectiveId: string) => {
    setSelectedIds((prev) =>
      prev.includes(objectiveId) ? prev.filter((id) => id !== objectiveId) : [...prev, objectiveId],
    );
  };

  const runBatchConfirm = async (payload: { all: true } | { objectiveIds: string[] }) => {
    if (confirming) return;
    setConfirming(true);
    try {
      const res = await confirmCurriculumMappingsBatch(versionId, payload);
      if (res && res.status === "success" && res.data) {
        setReview(res.data);
        setSelectedIds(res.data.mappingAttention.objectiveIds);
        toast(t("mappings.confirmedToast", { count: res.data.confirmedObjectiveIds.length }), { tone: "success" });
        onMappingsUpdated?.();
      } else {
        toast(errorText(res?.error, t("mappings.confirmFailed")), { tone: "error" });
      }
    } finally {
      setConfirming(false);
    }
  };

  const hasMappingCard =
    reviewItems.length > 0 || (loadFailed && (mappingAttention?.needsConfirmation ?? 0) > 0);
  const hasUnverifiedCard = unverifiedCodes.length > 0;

  if (!hasMappingCard && !hasUnverifiedCard) return null;

  return (
    <div className="flex flex-col gap-3" data-testid="objective-mappings-section">
      {hasUnverifiedCard && (
        <div
          role="status"
          data-testid="unverified-standards-callout"
          className="rounded-input border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-amber-950">{t("mappings.unverifiedTitle")}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900">{t("mappings.unverifiedBody")}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {unverifiedCodes.map((code) => (
                  <Badge key={code} tone="warning" dot>
                    <span className="font-mono">{code}</span>
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {hasMappingCard && (
        <Card
          padding="sm"
          as="section"
          aria-label={t("mappings.title")}
          data-testid="objective-mappings-panel"
          className="flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-heading text-base font-bold text-ink">{t("mappings.title")}</h3>
              <p className="mt-0.5 text-xs text-muted-strong">
                {t("mappings.needsAttention", {
                  count: review ? reviewItems.length : (mappingAttention?.needsConfirmation ?? 0),
                })}
              </p>
            </div>
            {confirmableIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedConfirmable.length > 0 && selectedConfirmable.length < confirmableIds.length && (
                  <Button
                    size="sm"
                    variant="secondary"
                    shape="rounded"
                    loading={confirming}
                    disabled={confirming}
                    data-testid="confirm-selected-mappings"
                    onClick={() => void runBatchConfirm({ objectiveIds: selectedConfirmable })}
                    leftIcon={<CheckCircle2 className="size-3.5" aria-hidden />}
                  >
                    {confirming
                      ? t("mappings.confirming")
                      : t("mappings.confirmSelected", { count: selectedConfirmable.length })}
                  </Button>
                )}
                <Button
                  size="sm"
                  shape="rounded"
                  loading={confirming}
                  disabled={confirming}
                  data-testid="confirm-all-mappings"
                  onClick={() => void runBatchConfirm({ all: true })}
                  leftIcon={<CheckCircle2 className="size-3.5" aria-hidden />}
                >
                  {confirming
                    ? t("mappings.confirming")
                    : t("mappings.confirmAll", { count: confirmableIds.length })}
                </Button>
              </div>
            )}
          </div>

          {loadFailed && !loading && (
            <div className="flex flex-wrap items-center gap-2.5 text-sm text-muted-strong">
              <span>{t("mappings.loadFailed")}</span>
              <Button variant="secondary" size="sm" shape="rounded" className="h-8 px-3 text-xs" onClick={() => void loadMappings()}>
                {tc("actions.tryAgain")}
              </Button>
            </div>
          )}

          {reviewItems.length > 0 && (
            <ul className="flex flex-col gap-2.5">
              {reviewItems.map(({ unitTitle, objective }) => {
                const isConfirmable =
                  objective.mappingStatus === "proposed" && objective.skillRefs.length > 0;
                const checked = selectedConfirmable.includes(objective.id);
                return (
                  <li
                    key={objective.id}
                    data-testid={`mapping-objective-${objective.id}`}
                    className="rounded-input border border-default bg-surface/50 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        {isConfirmable && (
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={confirming}
                            aria-label={objective.text}
                            onChange={() => toggleObjective(objective.id)}
                            className="mt-1 size-4 rounded border-default text-primary focus:ring-2 focus:ring-primary"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          {unitTitle && (
                            <div className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                              {unitTitle}
                            </div>
                          )}
                          <p className="text-sm font-bold text-ink">{objective.text}</p>
                        </div>
                      </div>
                      <Badge tone={statusTone(objective.mappingStatus)} dot>
                        {statusLabel(objective.mappingStatus, t)}
                      </Badge>
                    </div>

                    {objective.skillRefs.length > 0 ? (
                      <div className="mt-2 rounded-md border border-default bg-card px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-muted-strong">
                          <span>{t("mappings.proposedLabel")}</span>
                          {objective.mappingConfidence != null && (
                            <Badge tone="neutral">
                              {t("mappings.confidence", {
                                percent: Math.round(objective.mappingConfidence * 100),
                              })}
                            </Badge>
                          )}
                        </div>
                        <ul className="mt-1.5 flex flex-col gap-1">
                          {objective.skillRefs.map((ref) => (
                            <li
                              key={`${objective.id}:${ref.skillId}`}
                              className="flex flex-wrap items-center gap-1.5 text-xs text-ink"
                            >
                              <span className="font-bold">{ref.title ?? ref.skillId}</span>
                              {ref.title && <span className="font-mono text-muted">({ref.skillId})</span>}
                              {ref.standardCode && (
                                <Badge tone="neutral">
                                  <span className="font-mono">{ref.standardCode}</span>
                                </Badge>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-muted-strong">{t("mappings.unmappedHint")}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
