"use client";

/**
 * FocusPolicyCard — the parent Focus policy editor (design doc 05, parent
 * fields), bound to GET/PUT /api/parent/learners/:id/focus/policy. Bounds
 * come from FOCUS_POLICY_LIMITS (5–120 minutes); enums render from the
 * contract arrays — never hardcoded lists. Saves apply to the NEXT session
 * (active sessions finish under their pinned policy) and the card says so.
 * The reduced-protection option always carries the honest 'AIVO Focus Guard
 * Only' explanation.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  FOCUS_POLICY_LIMITS,
  FOCUS_RELEASE_ROLES,
  PROTECTED_SESSION_TYPES,
  type FocusPolicyConfig,
  type FocusScheduleWindow,
} from "@aivo/focus-contract";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { cn } from "@/lib/cn";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export function FocusPolicyCard({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const t = useTranslations("parent.focus.policy");
  const errorText = useErrorText();
  const tSession = useTranslations("parent.focus.session");
  const tc = useTranslations("common");
  const policy = useResult(() => api.getFocusPolicy(learnerId), [learnerId]);
  const [draft, setDraft] = React.useState<FocusPolicyConfig | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [savedNote, setSavedNote] = React.useState("");
  const loadedVersion = policy.status === "success" ? policy.data?.version : undefined;

  React.useEffect(() => {
    if (policy.status === "success" && policy.data) {
      setDraft(policy.data.config as FocusPolicyConfig);
      setSaveError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [policy.status, loadedVersion, learnerId]);

  if (policy.status === "loading" || (policy.status === "success" && !draft)) return <Loading label={tc("states.loading")} />;
  if (policy.status === "error" || !policy.data || !draft) {
    return <ErrorState onRetry={policy.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }

  const set = <K extends keyof FocusPolicyConfig>(key: K, value: FocusPolicyConfig[K]) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));

  const toggleInList = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    setSavedNote("");
    const res = await api.updateFocusPolicy(learnerId, draft);
    setSaving(false);
    if (res.status === "success") {
      setSavedNote(t("savedNote"));
      policy.reload();
      return;
    }
    setSaveError(errorText(res.error, t("saveFailed")));
  };

  // Preserve stored roles on unrelated edits. Only the parent route can
  // release today, so a parent must not turn off the last usable role.
  const parentEnabled = (policy.data.config as FocusPolicyConfig).releaseRoles.includes("parent");
  const limits = FOCUS_POLICY_LIMITS;
  const checkboxCls = "mt-0.5 size-4 shrink-0 accent-action";
  const chipCls = (on: boolean) =>
    cn(
      "min-h-[44px] rounded-pill border px-3.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
      on ? "border-action bg-action text-white" : "border-default bg-card text-muted-strong hover:bg-surface",
    );

  return (
    <Card padding="lg">
      <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      <p className="mt-1 text-sm text-muted">{t("subtitle", { learner: learnerName })}</p>
      <p role="status" aria-live="polite" className="sr-only">
        {savedNote}
      </p>

      {/* Focus on/off */}
      <label className="mt-4 flex items-start gap-2.5 text-sm font-semibold text-ink">
        <input type="checkbox" checked={draft.enabled} onChange={(e) => set("enabled", e.target.checked)} className={checkboxCls} />
        <span>
          {t("enabled")}
          <span className="block text-xs font-normal text-muted">{t("enabledHint")}</span>
        </span>
      </label>

      {/* Protected session types */}
      <fieldset className="mt-4">
        <legend className="text-sm font-extrabold text-ink">{t("sessionTypes")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PROTECTED_SESSION_TYPES.map((type) => {
            const on = draft.protectedSessionTypes.includes(type);
            return (
              <button key={type} type="button" aria-pressed={on} onClick={() => set("protectedSessionTypes", toggleInList(draft.protectedSessionTypes, type))} className={chipCls(on)}>
                {tSession(`type.${type}`)}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Max duration 5–120 */}
      <div className="mt-4">
        <label htmlFor="focus-max-minutes" className="text-sm font-extrabold text-ink">
          {t("maxDuration")}
        </label>
        <div className="mt-1.5 flex items-center gap-3">
          <input
            id="focus-max-minutes"
            type="number"
            inputMode="numeric"
            min={limits.maxSessionMinutes.min}
            max={limits.maxSessionMinutes.max}
            value={draft.maxSessionMinutes}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) set("maxSessionMinutes", Math.round(v));
            }}
            onBlur={() =>
              set(
                "maxSessionMinutes",
                Math.min(limits.maxSessionMinutes.max, Math.max(limits.maxSessionMinutes.min, draft.maxSessionMinutes)),
              )
            }
            className="h-11 w-24 rounded-md border border-default bg-card px-3 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
          <span className="text-xs text-muted">
            {t("maxDurationRange", { min: limits.maxSessionMinutes.min, max: limits.maxSessionMinutes.max })}
          </span>
        </div>
      </div>

      {/* Break allowance */}
      <div className="mt-4">
        <span className="text-sm font-extrabold text-ink">{t("breaks")}</span>
        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted">
          <label className="flex items-center gap-2">
            {t("breakCount")}
            <input
              type="number"
              inputMode="numeric"
              min={limits.breakCount.min}
              max={limits.breakCount.max}
              value={draft.breakAllowance.count}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v))
                  set("breakAllowance", { ...draft.breakAllowance, count: Math.min(limits.breakCount.max, Math.max(limits.breakCount.min, Math.round(v))) });
              }}
              className="h-11 w-20 rounded-md border border-default bg-card px-3 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            />
          </label>
          <label className="flex items-center gap-2">
            {t("breakMinutes")}
            <input
              type="number"
              inputMode="numeric"
              min={limits.breakMinutes.min}
              max={limits.breakMinutes.max}
              value={draft.breakAllowance.minutes}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v))
                  set("breakAllowance", { ...draft.breakAllowance, minutes: Math.min(limits.breakMinutes.max, Math.max(limits.breakMinutes.min, Math.round(v))) });
              }}
              className="h-11 w-20 rounded-md border border-default bg-card px-3 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            />
          </label>
        </div>
      </div>

      {/* Reduced protection — always the honest Guard-Only label */}
      <fieldset className="mt-4">
        <legend className="text-sm font-extrabold text-ink">{t("reduced.title")}</legend>
        <p className="mt-0.5 text-xs text-muted">{t("reduced.honest")}</p>
        <div className="mt-2 grid gap-1.5">
          {(["never", "ask", "allow"] as const).map((opt) => (
            <label key={opt} className="flex items-start gap-2.5 text-sm font-semibold text-ink">
              <input
                type="radio"
                name="reduced-protection"
                checked={draft.reducedProtectionAllowed === opt}
                onChange={() => set("reducedProtectionAllowed", opt)}
                className={checkboxCls}
              />
              <span>
                {t(`reduced.${opt}`)}
                <span className="block text-xs font-normal text-muted">{t(`reduced.${opt}Hint`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Platform preferences */}
      <div className="mt-4 grid gap-2">
        <label className="flex items-start gap-2.5 text-sm font-semibold text-ink">
          <input type="checkbox" checked={draft.screenPinningAllowed} onChange={(e) => set("screenPinningAllowed", e.target.checked)} className={checkboxCls} />
          <span>
            {t("pinning")}
            <span className="block text-xs font-normal text-muted">{t("pinningHint")}</span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm font-semibold text-ink">
          <input type="checkbox" checked={draft.iosShieldsRequired} onChange={(e) => set("iosShieldsRequired", e.target.checked)} className={checkboxCls} />
          <span>
            {t("iosShields")}
            <span className="block text-xs font-normal text-muted">{t("iosShieldsHint")}</span>
          </span>
        </label>
      </div>

      {/* Release roles */}
      <fieldset className="mt-4">
        <legend className="text-sm font-extrabold text-ink">{t("releaseRoles")}</legend>
        <p className="mt-0.5 text-xs text-muted">{t("releaseRolesHint")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {FOCUS_RELEASE_ROLES.filter((role) => role === "parent").map((role) => {
            const on = draft.releaseRoles.includes(role);
            return (
              <button
                key={role}
                type="button"
                aria-pressed={on}
                disabled={parentEnabled}
                onClick={() => set("releaseRoles", toggleInList(draft.releaseRoles, role))}
                className={chipCls(on)}
              >
                {t(`role.${role}`)}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Schedule windows */}
      <fieldset className="mt-4">
        <legend className="text-sm font-extrabold text-ink">{t("schedule")}</legend>
        <p className="mt-0.5 text-xs text-muted">{t("scheduleHint")}</p>
        <div className="mt-2 grid gap-3">
          {draft.schedule.map((win, i) => (
            <ScheduleWindowRow
              key={i}
              window={win}
              onChange={(next) => set("schedule", draft.schedule.map((w, j) => (j === i ? next : w)))}
              onRemove={() => set("schedule", draft.schedule.filter((_, j) => j !== i))}
            />
          ))}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 min-h-[44px]"
          onClick={() => set("schedule", [...draft.schedule, { days: [1, 2, 3, 4, 5], start: "15:00", end: "18:00" }])}
        >
          {t("addWindow")}
        </Button>
      </fieldset>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button onClick={() => void save()} disabled={saving} className="min-h-[44px]">
          {saving ? t("saving") : t("save")}
        </Button>
        <span className="text-xs text-muted-faint">{t("nextSessionNote")}</span>
      </div>
      <fieldset className="mt-5" data-testid="focus-policy-browser-lock">
        <legend className="text-sm font-extrabold text-ink">{t("browserLock.label")}</legend>
        <div className="mt-2 grid gap-2">
          {(["save_and_exit", "strict"] as const).map((mode) => (
            <label key={mode} className="flex min-h-[48px] items-start gap-2.5 rounded-xl border border-default p-3 text-sm font-semibold">
              <input
                type="radio"
                name="browserLessonLock"
                value={mode}
                checked={draft.browserLessonLock === mode}
                onChange={() => set("browserLessonLock", mode)}
                className="mt-1 size-4 accent-action"
              />
              <span>{t(`browserLock.${mode === "save_and_exit" ? "saveExit" : "strict"}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {savedNote && <p className="mt-2 text-sm font-bold text-emerald-700">{savedNote}</p>}
      {saveError && (
        <p role="alert" className="mt-2 text-sm font-semibold text-error">
          {saveError}
        </p>
      )}
    </Card>
  );
}

function ScheduleWindowRow({
  window: win,
  onChange,
  onRemove,
}: {
  window: FocusScheduleWindow;
  onChange: (w: FocusScheduleWindow) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("parent.focus.policy");
  return (
    <div className="rounded-xl border border-default p-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("days")}>
        {DAY_KEYS.map((day, idx) => {
          const on = win.days.includes(idx);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              onClick={() =>
                onChange({ ...win, days: on ? win.days.filter((d) => d !== idx) : [...win.days, idx].sort((a, b) => a - b) })
              }
              className={cn(
                "grid size-11 place-items-center rounded-full border text-xs font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                on ? "border-action bg-action text-white" : "border-default bg-card text-muted-strong hover:bg-surface",
              )}
            >
              {t(`day.${day}`)}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
        <label className="flex items-center gap-2">
          {t("from")}
          <input
            type="time"
            value={win.start}
            onChange={(e) => onChange({ ...win, start: e.target.value })}
            className="h-11 rounded-md border border-default bg-card px-3 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
        </label>
        <label className="flex items-center gap-2">
          {t("to")}
          <input
            type="time"
            value={win.end}
            onChange={(e) => onChange({ ...win, end: e.target.value })}
            className="h-11 rounded-md border border-default bg-card px-3 text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
        </label>
        <button
          type="button"
          onClick={onRemove}
          className="min-h-[44px] rounded-md px-3 text-xs font-extrabold text-error hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          {t("removeWindow")}
        </button>
      </div>
    </div>
  );
}
