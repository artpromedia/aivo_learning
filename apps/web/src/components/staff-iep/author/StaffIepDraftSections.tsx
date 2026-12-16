"use client";

/**
 * AG8 (TM2, TM3, TM4) — canonical draft authoring sections wired to real
 * `services/iep-svc` routes:
 *   - Accommodations: GET/POST /versions/:id/accommodations, PATCH/DELETE /accommodations/:id
 *     + DV7 accommodation-to-support-token mapping badges and unmapped-accommodation
 *       case-manager alert.
 *   - Services: GET/POST /versions/:id/service-prescriptions (create on draft;
 *     modifying/ending an existing line goes through team amendment).
 *   - Placement (LRE): GET/POST /versions/:id/placements, PATCH /placements/:id.
 *   - Transition: GET/POST /versions/:id/transition-plans, PATCH /transition-plans/:id
 *     (singleton per version; `learnerVoiceText` stays read-only verbatim).
 */
import * as React from "react";
import { useDraftVersion } from "./DraftVersion";
import { useTranslations } from "next-intl";
import {
  STAFF_INPUT,
  STAFF_PRIMARY_BUTTON,
  STAFF_SECONDARY_BUTTON,
  StaffNotice,
} from "@/components/staff-iep/ui/StaffPage";
import { EmptyState } from "@/components/states/EmptyState";
import { AgentCheckedBadge } from "@/components/iep-canonical/AgentCheckedBadge";
import {
  classifyAccommodationMapping,
} from "@/lib/iep/accommodationMapping";
import {
  createVersionAccommodation,
  createVersionPlacement,
  createVersionServicePrescription,
  createVersionTransitionPlan,
  deleteAccommodation,
  listVersionAccommodations,
  listVersionTransitionPlans,
  updateAccommodation,
  updatePlacement,
  updateTransitionPlan,
  type AccommodationWire,
  type PlacementWire,
  type ServicePrescriptionRowWire,
  type TransitionPlanRowWire,
} from "../decide/canonicalWire";

export type RunSaveFn = <T>(
  op: () => Promise<{ status: string; data?: T; error?: { code: string; message: string } }>,
) => Promise<T | null>;

const inputCls = STAFF_INPUT;

/* ------------------------------ Accommodations ----------------------------- */

export function AccommodationsSection({
  learnerId,
  planId,
  planType,
  checkVersions = false,
  versionId,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  learnerId?: string;
  planId?: string;
  planType?: string;
  checkVersions?: boolean;
  versionId: string;
  rows: AccommodationWire[];
  readOnly: boolean;
  runSave: RunSaveFn;
  onSaved: (next: AccommodationWire[]) => void;
}) {
  const version = useDraftVersion(checkVersions, versionId, listVersionAccommodations);
  const t = useTranslations("staffIep.author.edit.accommodations");
  type Draft = { name: string; description: string; frequency: string; contexts: string; settings: string };
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  const [adding, setAdding] = React.useState(false);
  const [newRow, setNewRow] = React.useState<Draft>({
    name: "",
    description: "",
    frequency: "",
    contexts: "",
    settings: "",
  });
  const [decisions, setDecisions] = React.useState<
    Record<string, import("@/lib/api/iepCanonical").AccommodationConfirmationWire>
  >({});
  const [busyDecisionKey, setBusyDecisionKey] = React.useState<string | null>(null);
  const [decisionError, setDecisionError] = React.useState<string | null>(null);

  const confirmSource: "iep" | "section_504" | null =
    learnerId && planId && (planType === "iep" || planType === "section_504") ? planType : null;

  const submitDecision = async (
    rowId: string,
    accommodationText: string,
    supportToken: string,
    decision: "confirmed" | "declined",
  ) => {
    if (!confirmSource || !learnerId || !planId || !accommodationText.trim()) return;
    const key = `${rowId}:${supportToken}`;
    setBusyDecisionKey(key);
    setDecisionError(null);
    const { setAccommodationConfirmation } = await import("@/lib/api/iepCanonical");
    const res = await setAccommodationConfirmation(learnerId, {
      source: confirmSource,
      planId,
      accommodationText: accommodationText.trim(),
      supportToken,
      decision,
    });
    setBusyDecisionKey(null);
    if (res.status === "success" && res.data) {
      setDecisions((prev) => ({ ...prev, [key]: res.data! }));
    } else {
      setDecisionError(t("confirmError"));
    }
  };

  const draftFor = (row: AccommodationWire): Draft =>
    drafts[row.id] ?? {
      name: row.name ?? "",
      description: row.description ?? "",
      frequency: row.frequency ?? "",
      contexts: (row.contexts ?? row.context ?? []).join(", "),
      settings: (row.settings ?? []).join(", "),
    };

  const splitCsv = (v: string) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const save = async (row: AccommodationWire) => {
    const d = draftFor(row);
    if (!d.name.trim() || !d.description.trim()) return;
    const updated = await runSave(() =>
      version.patch(row, (...match) => updateAccommodation(row.id, {
        name: d.name.trim(),
        description: d.description.trim(),
        frequency: d.frequency.trim() || null,
        context: splitCsv(d.contexts),
        settings: splitCsv(d.settings),
      }, ...match)),
    );
    if (updated) {
      onSaved(rows.map((r) => (r.id === row.id ? (updated as AccommodationWire) : r)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  const remove = async (row: AccommodationWire) => {
    const res = await runSave(() => deleteAccommodation(row.id));
    if (res !== null) {
      onSaved(rows.filter((r) => r.id !== row.id));
    }
  };

  const add = async () => {
    if (!newRow.name.trim() || !newRow.description.trim()) return;
    const created = await runSave(() =>
      createVersionAccommodation(versionId, {
        name: newRow.name.trim(),
        description: newRow.description.trim(),
        frequency: newRow.frequency.trim() || null,
        context: splitCsv(newRow.contexts),
        settings: splitCsv(newRow.settings),
      }),
    );
    if (created) {
      onSaved([...rows, created as AccommodationWire]);
      setAdding(false);
      setNewRow({ name: "", description: "", frequency: "", contexts: "", settings: "" });
    }
  };

  const unmappedRows = rows.filter((r) => classifyAccommodationMapping(r).status === "unmapped");
  const hasSuggestedRows = rows.some((r) => classifyAccommodationMapping(r).status === "suggested");
  const newPreview =
    newRow.name.trim() || newRow.description.trim()
      ? classifyAccommodationMapping({ name: newRow.name, description: newRow.description })
      : null;

  const tSupports = useTranslations("staffIep.supportTokens");

  const renderMappingBadges = (
    mapping: ReturnType<typeof classifyAccommodationMapping>,
    rowCtx?: { id: string; text: string },
  ) => {
    if (mapping.mappedTokens.length > 0) {
      return (
        <>
          {mapping.mappedTokens.map((tok) => {
            const key = rowCtx ? `${rowCtx.id}:${tok}` : null;
            const live = key ? decisions[key] : undefined;
            const tokMapping = live
              ? classifyAccommodationMapping({
                  name: rowCtx?.text,
                  supportTokens: [tok],
                  confirmationStatus: live.confirmationStatus,
                  confirmedAt: live.confirmedAt,
                  reviewedAt: live.reviewedAt,
                  agentReviewedAt: live.agentReviewedAt,
                })
              : mapping;
            const isBusy = key !== null && busyDecisionKey === key;
            if (tokMapping.status === "confirmed") {
              return (
                <React.Fragment key={tok}>
                  <span
                    data-mapping-status="confirmed"
                    className="rounded-chip bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800"
                  >
                    <span aria-hidden>✓ </span>
                    {t("confirmedBadge", { support: tSupports(tok) })}
                  </span>
                  <AgentCheckedBadge reviewOrigin={tokMapping.reviewOrigin} labelOverride={t("agentCheckedBadge")} />
                </React.Fragment>
              );
            }
            if (tokMapping.status === "declined") {
              return (
                <span
                  key={tok}
                  data-mapping-status="declined"
                  className="rounded-chip bg-surface px-2 py-0.5 text-xs font-bold text-muted"
                >
                  <span aria-hidden>✕ </span>
                  {t("declinedBadge")}
                </span>
              );
            }
            return (
              <React.Fragment key={tok}>
                <span
                  data-mapping-status="suggested"
                  className="rounded-chip border border-dashed border-sky-400 bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-900"
                >
                  <span aria-hidden>◌ </span>
                  {t("suggestedBadge", { support: tSupports(tok) })}
                </span>
                <AgentCheckedBadge reviewOrigin={tokMapping.reviewOrigin} labelOverride={t("agentCheckedBadge")} />
                {rowCtx && confirmSource && (
                  <>
                    <button
                      type="button"
                      data-testid={`confirm-accommodation-${rowCtx.id}-${tok}`}
                      disabled={isBusy}
                      onClick={() => void submitDecision(rowCtx.id, rowCtx.text, tok, "confirmed")}
                      className="rounded-input border border-emerald-600 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      {isBusy ? t("confirmSaving") : t("confirmAction")}
                    </button>
                    <button
                      type="button"
                      data-testid={`decline-accommodation-${rowCtx.id}-${tok}`}
                      disabled={isBusy}
                      onClick={() => void submitDecision(rowCtx.id, rowCtx.text, tok, "declined")}
                      className="rounded-input border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2 hover:bg-card disabled:opacity-50"
                    >
                      {t("declineAction")}
                    </button>
                  </>
                )}
              </React.Fragment>
            );
          })}
        </>
      );
    }
    if (mapping.status === "declined") {
      return (
        <span
          data-mapping-status="declined"
          className="rounded-chip bg-surface px-2 py-0.5 text-xs font-bold text-muted"
        >
          <span aria-hidden>✕ </span>
          {t("declinedBadge")}
        </span>
      );
    }
    return (
      <span
        data-mapping-status="unmapped"
        className="rounded-chip bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900"
      >
        <span aria-hidden>◌ </span>
        {t("unmappedBadge")}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {decisionError && (
        <StaffNotice role="alert" tone="warning">
          {decisionError}
        </StaffNotice>
      )}
      {unmappedRows.length > 0 && (
        <StaffNotice role="status" tone="warning">
          <strong>{t("unmappedBannerTitle", { count: unmappedRows.length })}</strong>{" "}
          {t("unmappedBannerBody")}{" "}
          <span className="font-semibold">
            {unmappedRows.map((r) => r.name || r.description).join("; ")}
          </span>
        </StaffNotice>
      )}
      {hasSuggestedRows && (
        <StaffNotice role="status" tone="neutral">
          {t("suggestedBannerBody")}
        </StaffNotice>
      )}

      {rows.length === 0 && !adding && (
        <EmptyState title={t("empty")} body={readOnly ? t("emptyReadOnly") : t("emptyBody")} variant="compact" />
      )}

      {rows.map((row) => {
        const d = draftFor(row);
        const editing = Boolean(drafts[row.id]);
        const mapping = classifyAccommodationMapping({
          name: d.name,
          description: d.description,
          supportTokens: editing ? undefined : row.supportTokens,
          unmapped: editing ? undefined : row.unmapped,
          confirmationStatus: editing ? undefined : row.confirmationStatus,
          confirmedAt: editing ? undefined : row.confirmedAt,
          reviewedBy: editing ? undefined : row.reviewedBy,
          reviewedAt: editing ? undefined : row.reviewedAt,
          agentReviewedAt: editing ? undefined : row.agentReviewedAt,
        });
        const dirty =
          d.name !== (row.name ?? "") ||
          d.description !== (row.description ?? "") ||
          d.frequency !== (row.frequency ?? "") ||
          d.contexts !== (row.contexts ?? row.context ?? []).join(", ") ||
          d.settings !== (row.settings ?? []).join(", ");

        return (
          <div key={row.id} className="rounded-lg border border-default bg-card p-4">
            {!readOnly && version.notice(row, (fresh) => {
              onSaved(rows.map((item) => item.id === fresh.id ? fresh : item));
              setDrafts((prev) => {
                const next = { ...prev };
                delete next[fresh.id];
                return next;
              });
            })}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {renderMappingBadges(
                  mapping,
                  !editing ? { id: row.id, text: (d.name || d.description).trim() } : undefined,
                )}
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => void remove(row)}
                  className="text-xs font-bold text-red-700 underline underline-offset-2"
                >
                  {t("remove")}
                </button>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-muted">{t("nameLabel")}</span>
                <input
                  readOnly={readOnly}
                  value={d.name}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...d, name: e.target.value } }))}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-muted">{t("frequencyLabel")}</span>
                <input
                  readOnly={readOnly}
                  value={d.frequency}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...d, frequency: e.target.value } }))}
                  className={inputCls}
                />
              </label>
            </div>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("descriptionLabel")}</span>
              <textarea
                rows={2}
                readOnly={readOnly}
                value={d.description}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...d, description: e.target.value } }))}
                className={`${inputCls} resize-y leading-relaxed`}
              />
            </label>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-muted">{t("contextsLabel")}</span>
                <input
                  readOnly={readOnly}
                  value={d.contexts}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...d, contexts: e.target.value } }))}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-muted">{t("settingsLabel")}</span>
                <input
                  readOnly={readOnly}
                  value={d.settings}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...d, settings: e.target.value } }))}
                  className={inputCls}
                />
              </label>
            </div>

            {!readOnly && (
              <button
                type="button"
                disabled={!dirty || version.blocked(row) || !d.name.trim() || !d.description.trim()}
                onClick={() => void save(row)}
                className={`${STAFF_PRIMARY_BUTTON} mt-2.5 text-xs`}
              >
                {t("save")}
              </button>
            )}
          </div>
        );
      })}

      {!readOnly && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex min-h-[40px] w-fit items-center rounded-chip border-[1.5px] border-dashed border-subtle bg-card px-4 text-xs font-extrabold text-ink-2 hover:bg-surface"
        >
          {t("add")}
        </button>
      )}

      {!readOnly && adding && (
        <div className="rounded-lg border-[1.5px] border-dashed border-subtle bg-card p-4">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("nameLabel")}</span>
              <input
                value={newRow.name}
                onChange={(e) => setNewRow((prev) => ({ ...prev, name: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("frequencyLabel")}</span>
              <input
                value={newRow.frequency}
                onChange={(e) => setNewRow((prev) => ({ ...prev, frequency: e.target.value }))}
                className={inputCls}
              />
            </label>
          </div>
          <label className="mt-2.5 block">
            <span className="mb-1 block text-xs font-bold text-muted">{t("descriptionLabel")}</span>
            <textarea
              rows={2}
              value={newRow.description}
              onChange={(e) => setNewRow((prev) => ({ ...prev, description: e.target.value }))}
              className={`${inputCls} resize-y leading-relaxed`}
            />
          </label>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("contextsLabel")}</span>
              <input
                value={newRow.contexts}
                onChange={(e) => setNewRow((prev) => ({ ...prev, contexts: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("settingsLabel")}</span>
              <input
                value={newRow.settings}
                onChange={(e) => setNewRow((prev) => ({ ...prev, settings: e.target.value }))}
                className={inputCls}
              />
            </label>
          </div>
          {newPreview && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
              {renderMappingBadges(newPreview)}
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={!newRow.name.trim() || !newRow.description.trim()}
              onClick={() => void add()}
              className={`${STAFF_PRIMARY_BUTTON} text-xs`}
            >
              {t("create")}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className={STAFF_SECONDARY_BUTTON}
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- Services --------------------------------- */

export function ServicesSection({
  versionId,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  versionId: string;
  rows: ServicePrescriptionRowWire[];
  readOnly: boolean;
  runSave: RunSaveFn;
  onSaved: (next: ServicePrescriptionRowWire[]) => void;
}) {
  const t = useTranslations("staffIep.author.edit.services");
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState({
    serviceType: "",
    category: "special_education" as ServicePrescriptionRowWire["category"],
    providerRole: "special_education_teacher",
    frequencyCount: "3",
    frequencyPeriod: "weekly" as ServicePrescriptionRowWire["frequencyPeriod"],
    sessionMinutes: "30",
    location: "",
    groupSize: "small_group" as ServicePrescriptionRowWire["groupSize"],
    startDate: "",
    endDate: "",
  });

  const canCreate =
    form.serviceType.trim() !== "" &&
    form.providerRole.trim() !== "" &&
    form.location.trim() !== "" &&
    form.startDate !== "" &&
    form.endDate !== "" &&
    Number(form.frequencyCount) > 0 &&
    Number(form.sessionMinutes) > 0;

  const add = async () => {
    if (!canCreate) return;
    const created = await runSave(() =>
      createVersionServicePrescription(versionId, {
        serviceType: form.serviceType.trim(),
        category: form.category,
        providerRole: form.providerRole.trim(),
        frequencyCount: Number(form.frequencyCount),
        frequencyPeriod: form.frequencyPeriod,
        sessionMinutes: Number(form.sessionMinutes),
        location: form.location.trim(),
        groupSize: form.groupSize,
        startDate: form.startDate,
        endDate: form.endDate,
      }),
    );
    if (created) {
      onSaved([...rows, created as ServicePrescriptionRowWire]);
      setAdding(false);
      setForm((prev) => ({ ...prev, serviceType: "", location: "" }));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && !adding && (
        <EmptyState title={t("empty")} body={readOnly ? t("emptyReadOnly") : t("emptyBody")} variant="compact" />
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map((sp) => (
            <li key={sp.id} className="rounded-lg border border-default bg-card p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-ink">{sp.serviceType}</span>
                <span className="rounded-chip bg-surface px-2 py-0.5 font-semibold text-muted">
                  {sp.category.replace(/_/g, " ")}
                </span>
              </div>
              <p className="mt-1 text-ink-2">
                {sp.frequencyCount}× / {sp.frequencyPeriod} · {sp.sessionMinutes} min · {sp.groupSize.replace(/_/g, " ")} · {sp.location}
              </p>
              <p className="mt-0.5 text-muted">
                {sp.providerRole.replace(/_/g, " ")} · {sp.startDate} – {sp.endDate}
              </p>
            </li>
          ))}
        </ul>
      )}

      {rows.length > 0 && !readOnly && (
        <p className="text-xs text-muted">{t("editExistingNote")}</p>
      )}

      {!readOnly && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex min-h-[40px] w-fit items-center rounded-chip border-[1.5px] border-dashed border-subtle bg-card px-4 text-xs font-extrabold text-ink-2 hover:bg-surface"
        >
          {t("add")}
        </button>
      )}

      {!readOnly && adding && (
        <div className="rounded-lg border-[1.5px] border-dashed border-subtle bg-card p-4">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("serviceTypeLabel")}</span>
              <input
                value={form.serviceType}
                onChange={(e) => setForm((f) => ({ ...f, serviceType: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("categoryLabel")}</span>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as ServicePrescriptionRowWire["category"] }))
                }
                className={inputCls}
              >
                <option value="special_education">Special education</option>
                <option value="related_service">Related service</option>
                <option value="supplementary">Supplementary</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("providerRoleLabel")}</span>
              <input
                value={form.providerRole}
                onChange={(e) => setForm((f) => ({ ...f, providerRole: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("locationLabel")}</span>
              <input
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("frequencyCountLabel")}</span>
              <input
                type="number"
                min={1}
                value={form.frequencyCount}
                onChange={(e) => setForm((f) => ({ ...f, frequencyCount: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("frequencyPeriodLabel")}</span>
              <select
                value={form.frequencyPeriod}
                onChange={(e) =>
                  setForm((f) => ({ ...f, frequencyPeriod: e.target.value as ServicePrescriptionRowWire["frequencyPeriod"] }))
                }
                className={inputCls}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("minutesLabel")}</span>
              <input
                type="number"
                min={1}
                value={form.sessionMinutes}
                onChange={(e) => setForm((f) => ({ ...f, sessionMinutes: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("groupSizeLabel")}</span>
              <select
                value={form.groupSize}
                onChange={(e) =>
                  setForm((f) => ({ ...f, groupSize: e.target.value as ServicePrescriptionRowWire["groupSize"] }))
                }
                className={inputCls}
              >
                <option value="individual">Individual</option>
                <option value="small_group">Small group</option>
                <option value="class">Class</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("startDateLabel")}</span>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("endDateLabel")}</span>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                className={inputCls}
              />
            </label>
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={!canCreate}
              onClick={() => void add()}
              className={`${STAFF_PRIMARY_BUTTON} text-xs`}
            >
              {t("create")}
            </button>
            <button type="button" onClick={() => setAdding(false)} className={STAFF_SECONDARY_BUTTON}>
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------- Placement -------------------------------- */

export function PlacementSection({
  versionId,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  versionId: string;
  rows: PlacementWire[];
  readOnly: boolean;
  runSave: RunSaveFn;
  onSaved: (next: PlacementWire[]) => void;
}) {
  const t = useTranslations("staffIep.author.edit.placement");
  type Draft = {
    placementDescription: string;
    lreStatement: string;
    generalEducationPercent: string;
    nonparticipationExplanation: string;
  };
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  const [adding, setAdding] = React.useState(false);
  const [newRow, setNewRow] = React.useState<Draft>({
    placementDescription: "",
    lreStatement: "",
    generalEducationPercent: "",
    nonparticipationExplanation: "",
  });

  const draftFor = (row: PlacementWire): Draft =>
    drafts[row.id] ?? {
      placementDescription: row.placementDescription ?? "",
      lreStatement: row.lreStatement ?? "",
      generalEducationPercent:
        typeof row.generalEducationPercent === "number" ? String(row.generalEducationPercent) : "",
      nonparticipationExplanation: row.nonparticipationExplanation ?? "",
    };

  const toPayload = (d: Draft) => {
    const pct = d.generalEducationPercent.trim() === "" ? undefined : Number(d.generalEducationPercent);
    return {
      placementDescription: d.placementDescription.trim(),
      lreStatement: d.lreStatement.trim(),
      ...(pct !== undefined && !Number.isNaN(pct) ? { generalEducationPercent: pct } : {}),
      nonparticipationExplanation: d.nonparticipationExplanation.trim(),
    };
  };

  const save = async (row: PlacementWire) => {
    const d = draftFor(row);
    if (!d.placementDescription.trim() || !d.lreStatement.trim() || !d.nonparticipationExplanation.trim()) return;
    const updated = await runSave(() => updatePlacement(row.id, toPayload(d)));
    if (updated) {
      onSaved(rows.map((r) => (r.id === row.id ? (updated as PlacementWire) : r)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    }
  };

  const add = async () => {
    if (!newRow.placementDescription.trim() || !newRow.lreStatement.trim() || !newRow.nonparticipationExplanation.trim())
      return;
    const created = await runSave(() => createVersionPlacement(versionId, toPayload(newRow)));
    if (created) {
      onSaved([...rows, created as PlacementWire]);
      setAdding(false);
      setNewRow({
        placementDescription: "",
        lreStatement: "",
        generalEducationPercent: "",
        nonparticipationExplanation: "",
      });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && !adding && (
        <EmptyState title={t("empty")} body={readOnly ? t("emptyReadOnly") : t("emptyBody")} variant="compact" />
      )}

      {rows.map((row) => {
        const d = draftFor(row);
        const dirty =
          d.placementDescription !== (row.placementDescription ?? "") ||
          d.lreStatement !== (row.lreStatement ?? "") ||
          d.generalEducationPercent !==
            (typeof row.generalEducationPercent === "number" ? String(row.generalEducationPercent) : "") ||
          d.nonparticipationExplanation !== (row.nonparticipationExplanation ?? "");

        return (
          <div key={row.id} className="rounded-lg border border-default bg-card p-4">
            <div className="grid gap-2.5 sm:grid-cols-[1fr_180px]">
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-muted">{t("descriptionLabel")}</span>
                <input
                  readOnly={readOnly}
                  value={d.placementDescription}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [row.id]: { ...d, placementDescription: e.target.value } }))
                  }
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-bold text-muted">{t("genEdPercentLabel")}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  readOnly={readOnly}
                  value={d.generalEducationPercent}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [row.id]: { ...d, generalEducationPercent: e.target.value } }))
                  }
                  className={inputCls}
                />
              </label>
            </div>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("lreLabel")}</span>
              <textarea
                rows={2}
                readOnly={readOnly}
                value={d.lreStatement}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [row.id]: { ...d, lreStatement: e.target.value } }))}
                className={`${inputCls} resize-y leading-relaxed`}
              />
            </label>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("nonparticipationLabel")}</span>
              <textarea
                rows={2}
                readOnly={readOnly}
                value={d.nonparticipationExplanation}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [row.id]: { ...d, nonparticipationExplanation: e.target.value } }))
                }
                className={`${inputCls} resize-y leading-relaxed`}
              />
            </label>
            {!readOnly && (
              <button
                type="button"
                disabled={
                  !dirty ||
                  !d.placementDescription.trim() ||
                  !d.lreStatement.trim() ||
                  !d.nonparticipationExplanation.trim()
                }
                onClick={() => void save(row)}
                className={`${STAFF_PRIMARY_BUTTON} mt-2.5 text-xs`}
              >
                {t("save")}
              </button>
            )}
          </div>
        );
      })}

      {!readOnly && !adding && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex min-h-[40px] w-fit items-center rounded-chip border-[1.5px] border-dashed border-subtle bg-card px-4 text-xs font-extrabold text-ink-2 hover:bg-surface"
        >
          {t("add")}
        </button>
      )}

      {!readOnly && adding && (
        <div className="rounded-lg border-[1.5px] border-dashed border-subtle bg-card p-4">
          <div className="grid gap-2.5 sm:grid-cols-[1fr_180px]">
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("descriptionLabel")}</span>
              <input
                value={newRow.placementDescription}
                onChange={(e) => setNewRow((prev) => ({ ...prev, placementDescription: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("genEdPercentLabel")}</span>
              <input
                type="number"
                min={0}
                max={100}
                value={newRow.generalEducationPercent}
                onChange={(e) => setNewRow((prev) => ({ ...prev, generalEducationPercent: e.target.value }))}
                className={inputCls}
              />
            </label>
          </div>
          <label className="mt-2.5 block">
            <span className="mb-1 block text-xs font-bold text-muted">{t("lreLabel")}</span>
            <textarea
              rows={2}
              value={newRow.lreStatement}
              onChange={(e) => setNewRow((prev) => ({ ...prev, lreStatement: e.target.value }))}
              className={`${inputCls} resize-y leading-relaxed`}
            />
          </label>
          <label className="mt-2.5 block">
            <span className="mb-1 block text-xs font-bold text-muted">{t("nonparticipationLabel")}</span>
            <textarea
              rows={2}
              value={newRow.nonparticipationExplanation}
              onChange={(e) => setNewRow((prev) => ({ ...prev, nonparticipationExplanation: e.target.value }))}
              className={`${inputCls} resize-y leading-relaxed`}
            />
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={
                !newRow.placementDescription.trim() ||
                !newRow.lreStatement.trim() ||
                !newRow.nonparticipationExplanation.trim()
              }
              onClick={() => void add()}
              className={`${STAFF_PRIMARY_BUTTON} text-xs`}
            >
              {t("create")}
            </button>
            <button type="button" onClick={() => setAdding(false)} className={STAFF_SECONDARY_BUTTON}>
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Transition -------------------------------- */

export function TransitionSection({
  checkVersions = false,
  versionId,
  rows,
  readOnly,
  runSave,
  onSaved,
}: {
  checkVersions?: boolean;
  versionId: string;
  rows: TransitionPlanRowWire[];
  readOnly: boolean;
  runSave: RunSaveFn;
  onSaved: (next: TransitionPlanRowWire[]) => void;
}) {
  const version = useDraftVersion(checkVersions, versionId, listVersionTransitionPlans);
  const t = useTranslations("staffIep.author.edit.transition");
  const current = rows[0] ?? null;

  const [postsecondaryGoals, setPostsecondaryGoals] = React.useState<{ area: string; goal: string }[]>(
    () => (Array.isArray(current?.postsecondaryGoals) ? current.postsecondaryGoals : []),
  );
  const [transitionServices, setTransitionServices] = React.useState<
    { service: string; provider?: string; timeline?: string }[]
  >(() => (Array.isArray(current?.transitionServices) ? current.transitionServices : []));
  const [coursesText, setCoursesText] = React.useState(() =>
    Array.isArray(current?.coursesOfStudy)
      ? current.coursesOfStudy.map((c) => (typeof c === "string" ? c : JSON.stringify(c))).join("\n")
      : "",
  );
  const [ageOfMajorityRequiredBy, setAgeOfMajorityRequiredBy] = React.useState(
    () => current?.ageOfMajorityRequiredBy?.slice(0, 10) ?? "",
  );

  React.useEffect(() => {
    setPostsecondaryGoals(Array.isArray(current?.postsecondaryGoals) ? current.postsecondaryGoals : []);
    setTransitionServices(Array.isArray(current?.transitionServices) ? current.transitionServices : []);
    setCoursesText(
      Array.isArray(current?.coursesOfStudy)
        ? current.coursesOfStudy.map((c) => (typeof c === "string" ? c : JSON.stringify(c))).join("\n")
        : "",
    );
    setAgeOfMajorityRequiredBy(current?.ageOfMajorityRequiredBy?.slice(0, 10) ?? "");
  }, [current?.id, checkVersions ? current?.updatedAt : undefined]);

  const save = async () => {
    const payload = {
      postsecondaryGoals: postsecondaryGoals.filter((g) => g.area.trim() || g.goal.trim()),
      transitionServices: transitionServices.filter((s) => s.service.trim()),
      coursesOfStudy: coursesText
        .split("\n")
        .map((c) => c.trim())
        .filter(Boolean),
      ageOfMajorityRequiredBy: ageOfMajorityRequiredBy || null,
    };
    const saved = current
      ? await runSave(() => version.patch(current, (...match) => updateTransitionPlan(current.id, payload, ...match)))
      : await runSave(() => createVersionTransitionPlan(versionId, payload));
    if (saved) {
      onSaved([saved as TransitionPlanRowWire]);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-default bg-card p-4">
      <h2 className="text-sm font-extrabold text-ink">{t("title")}</h2>

      {!readOnly && current && version.notice(current, (fresh) => onSaved([fresh]))}
      {current?.learnerVoiceText && (
        <blockquote className="rounded-md border-l-4 border-action bg-surface px-3.5 py-2.5 text-xs text-ink-2">
          <div className="mb-1 font-bold text-muted">{t("learnerVoiceLabel")}</div>
          <p className="whitespace-pre-wrap">{current.learnerVoiceText}</p>
        </blockquote>
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-bold text-muted">{t("postsecondaryLabel")}</span>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setPostsecondaryGoals((prev) => [...prev, { area: "", goal: "" }])}
              className="text-xs font-bold text-action underline underline-offset-2"
            >
              {t("addGoal")}
            </button>
          )}
        </div>
        {postsecondaryGoals.length === 0 && <p className="text-xs text-muted">{t("noneRecorded")}</p>}
        <div className="flex flex-col gap-2">
          {postsecondaryGoals.map((g, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
              <input
                readOnly={readOnly}
                aria-label={t("areaLabel")}
                placeholder={t("areaLabel")}
                value={g.area}
                onChange={(e) => {
                  const next = [...postsecondaryGoals];
                  next[i] = { ...next[i]!, area: e.target.value };
                  setPostsecondaryGoals(next);
                }}
                className={inputCls}
              />
              <input
                readOnly={readOnly}
                aria-label={t("goalLabel")}
                placeholder={t("goalLabel")}
                value={g.goal}
                onChange={(e) => {
                  const next = [...postsecondaryGoals];
                  next[i] = { ...next[i]!, goal: e.target.value };
                  setPostsecondaryGoals(next);
                }}
                className={inputCls}
              />
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setPostsecondaryGoals(postsecondaryGoals.filter((_, idx) => idx !== i))}
                  className="text-xs font-bold text-muted underline"
                >
                  {t("remove")}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-bold text-muted">{t("servicesLabel")}</span>
          {!readOnly && (
            <button
              type="button"
              onClick={() => setTransitionServices((prev) => [...prev, { service: "", provider: "", timeline: "" }])}
              className="text-xs font-bold text-action underline underline-offset-2"
            >
              {t("addService")}
            </button>
          )}
        </div>
        {transitionServices.length === 0 && <p className="text-xs text-muted">{t("noneRecorded")}</p>}
        <div className="flex flex-col gap-2">
          {transitionServices.map((s, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <input
                readOnly={readOnly}
                aria-label={t("serviceLabel")}
                placeholder={t("serviceLabel")}
                value={s.service}
                onChange={(e) => {
                  const next = [...transitionServices];
                  next[i] = { ...next[i]!, service: e.target.value };
                  setTransitionServices(next);
                }}
                className={inputCls}
              />
              <input
                readOnly={readOnly}
                aria-label={t("providerLabel")}
                placeholder={t("providerLabel")}
                value={s.provider ?? ""}
                onChange={(e) => {
                  const next = [...transitionServices];
                  next[i] = { ...next[i]!, provider: e.target.value };
                  setTransitionServices(next);
                }}
                className={inputCls}
              />
              <input
                readOnly={readOnly}
                aria-label={t("timelineLabel")}
                placeholder={t("timelineLabel")}
                value={s.timeline ?? ""}
                onChange={(e) => {
                  const next = [...transitionServices];
                  next[i] = { ...next[i]!, timeline: e.target.value };
                  setTransitionServices(next);
                }}
                className={inputCls}
              />
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setTransitionServices(transitionServices.filter((_, idx) => idx !== i))}
                  className="text-xs font-bold text-muted underline"
                >
                  {t("remove")}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-bold text-muted">{t("coursesLabel")}</span>
        <textarea
          rows={3}
          readOnly={readOnly}
          value={coursesText}
          onChange={(e) => setCoursesText(e.target.value)}
          className={`${inputCls} resize-y leading-relaxed`}
        />
      </label>

      <label className="block max-w-[240px]">
        <span className="mb-1 block text-xs font-bold text-muted">{t("ageOfMajorityLabel")}</span>
        <input
          type="date"
          readOnly={readOnly}
          value={ageOfMajorityRequiredBy}
          onChange={(e) => setAgeOfMajorityRequiredBy(e.target.value)}
          className={inputCls}
        />
      </label>

      {!readOnly && (
        <button type="button" disabled={!!current && version.blocked(current)} onClick={() => void save()} className={`${STAFF_PRIMARY_BUTTON} w-fit text-xs`}>
          {current ? t("save") : t("create")}
        </button>
      )}
    </div>
  );
}
