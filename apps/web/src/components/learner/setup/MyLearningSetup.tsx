"use client";

/**
 * My Learning Setup (design handoff D4, board 3a): the canonical place a
 * learner changes how lessons look, sound and listen to them.
 *
 * This is the FIRST WEB WRITER of the shared accessibility profile (mobile
 * was the only one before), so the write rules are spelled out rather than
 * implied:
 *
 *  1. ADDING SUPPORT IS INSTANT AND ALWAYS ALLOWED. Turning something ON
 *     applies locally in the same frame, refreshes the reading CSS vars, and
 *     is then persisted. The server never refuses an addition, including on a
 *     field an adult required.
 *  2. REMOVING SUPPORT IS NEVER APPLIED BEFORE THE SERVER AGREES. A learner
 *     may not silently switch off a support an adult turned on:
 *     assessment-svc answers `403 { error: "adult_approval_required", fields }`
 *     and writes NOTHING. So a switch-off is sent FIRST and applied only on
 *     success. The control does not move and then snap back, because a
 *     support that appears to switch off and then returns is exactly the
 *     confusion this rule exists to prevent. The refusal turns into the
 *     "ask an adult" affordance in section four.
 *  3. THE OWNERSHIP REFUSAL IS ALSO A 403. `{ error: "Forbidden" }` means
 *     this is not the learner's profile at all, which no adult approval
 *     fixes. The classifier branches on the error string, never the status.
 *  4. A WRITE THAT COULD NOT BE DELIVERED SAYS "WAITING TO SAVE". It is
 *     coalesced into one pending patch on the device and replayed when the
 *     connection returns; the preferences route is a merge, so replay is
 *     idempotent. Nothing on this page ever says "saved" for a write that did
 *     not land.
 *  5. NOTHING NUMERIC OR CLINICAL IS RENDERED. No level, no tier, no profile
 *     name: four plain-language sections and the learner's own words.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  MAX_AAC_SCAN_DELAY_MS,
  MIN_AAC_SCAN_DELAY_MS,
  AAC_INPUT_METHODS,
  clampScanDelayMs,
  mergeLearnerPreferences,
  type AacInputMethod,
  type AccessibilityProfile,
  type RequiredSupportFloor,
} from "@aivo/accessibility-contract";
import { readingPrefCssVars } from "@/lib/a11y/accessibility-profile";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { LearnerPresentationContext } from "@/hooks/useLearnerPresentation";
import { LearnerLanguageSection } from "@/components/learner/LearnerLanguageSection";
import {
  cancelAccommodationRequest,
  classifyPreferenceWriteFailure,
  createAccommodationRequest,
  getLearnerPreferences,
  isRemovableSupportField,
  listAccommodationRequests,
  saveLearnerPreferences,
  type AccessibilityPatchInput,
  type AccommodationChangeRequest,
} from "@/lib/api/learner-preferences";
import { AdultReviewList, type AdultSetRow } from "./AdultReviewList";
import { FloorList } from "./FloorList";
import { PrefToggleRow } from "./PrefToggleRow";
import { SessionChips } from "./SessionChips";
import { analyticsKeyFor, PREF_ROWS, type BooleanPrefField } from "./catalog";
import {
  coalescePatch,
  readPrefsOutbox,
  reconcilePrefsOutbox,
  writePrefsOutbox,
  type ReconcileOutcome,
} from "./prefsOutbox";
import {
  asPreferenceLayer,
  readSessionPrefs,
  toggleSessionChoice,
  writeSessionPrefs,
  type SessionChoiceField,
  type SessionPrefs,
} from "./sessionPrefs";

export interface MyLearningSetupProps {
  learnerId: string;
}

type ReadState = "loading" | "ready" | "error";

/** Which honest line the live region is showing right now. */
type NoticeKey = "saved" | "waitingToSave" | "needsAdult" | "notYours" | "saveFailed" | null;

export function MyLearningSetup({ learnerId }: MyLearningSetupProps) {
  const t = useTranslations("learner.setup");
  const presentation = React.useContext(LearnerPresentationContext);
  const hitTarget = presentation?.density.hitTarget ?? 48;

  const [readState, setReadState] = React.useState<ReadState>("loading");
  const [stored, setStored] = React.useState<Partial<AccessibilityProfile>>({});
  const [session, setSession] = React.useState<SessionPrefs>({});
  const [pending, setPending] = React.useState<AccessibilityPatchInput>({});
  const [adultSetFields, setAdultSetFields] = React.useState<readonly string[]>([]);
  const [requests, setRequests] = React.useState<readonly AccommodationChangeRequest[]>([]);
  const [busyFields, setBusyFields] = React.useState<readonly string[]>([]);
  const [askingFields, setAskingFields] = React.useState<readonly string[]>([]);
  const [cancelling, setCancelling] = React.useState<readonly string[]>([]);
  const [notice, setNotice] = React.useState<NoticeKey>(null);

  const headingId = React.useId();
  const floorHeadingId = React.useId();
  const prefsHeadingId = React.useId();
  const sessionHeadingId = React.useId();
  const adultHeadingId = React.useId();

  /**
   * The supports the server has told US are adult-required. There is no
   * learner-readable floor endpoint, so this set is built from refusals: a
   * field lands here only because assessment-svc answered
   * `adult_approval_required` for it. It is deliberately not persisted, so a
   * floor an adult lifted disappears the next time the page opens instead of
   * being remembered as a rule that no longer exists.
   */
  const floor: RequiredSupportFloor = React.useMemo(() => {
    const out: RequiredSupportFloor = {};
    for (const field of adultSetFields) {
      out[field as keyof AccessibilityProfile] = true;
    }
    return out;
  }, [adultSetFields]);

  /** Defaults, then what is stored, then today's choices, then the floor. */
  const effective: AccessibilityProfile = React.useMemo(
    () =>
      mergeLearnerPreferences({
        floor,
        persistent: stored,
        session: asPreferenceLayer(session),
      }),
    [floor, stored, session],
  );

  /* ---------------------------------------------------------------- */
  /* Reads                                                             */
  /* ---------------------------------------------------------------- */

  const loadPreferences = React.useCallback(async () => {
    setReadState("loading");
    const result = await getLearnerPreferences(learnerId);
    if (result.status === "success") {
      // `prefs: null` means nothing has ever been stored, which is not an
      // error: the contract defaults apply and the learner edits from there.
      setStored(result.data?.prefs ?? {});
      setReadState("ready");
      return true;
    }
    setReadState("error");
    return false;
  }, [learnerId]);

  const loadRequests = React.useCallback(async () => {
    const result = await listAccommodationRequests(learnerId);
    if (result.status !== "success" || !result.data) return;
    // A failed request read leaves the list as it was rather than inventing one.
    const fresh = result.data.requests.filter((r) => r.status === "pending");
    setRequests((prev) => {
      // A row this page just filed and the read has not caught up with yet is
      // kept: a list that arrives a moment later must not erase the ask the
      // learner is looking at.
      const seen = new Set(fresh.map((r) => r.id));
      return [...prev.filter((r) => !seen.has(r.id) && r.status === "pending"), ...fresh];
    });
  }, [learnerId]);

  // Session choices and the outbox live on the device, so they are read in an
  // effect: seeding them during render would make the hydrated markup
  // disagree with the server markup on every device that has either.
  React.useEffect(() => {
    setSession(readSessionPrefs(learnerId));
    setPending(readPrefsOutbox(learnerId));
  }, [learnerId]);

  React.useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  /* ---------------------------------------------------------------- */
  /* Writes                                                            */
  /* ---------------------------------------------------------------- */

  const markBusy = (field: string, busy: boolean) =>
    setBusyFields((prev) => (busy ? [...prev, field] : prev.filter((f) => f !== field)));

  const queue = React.useCallback(
    (patch: AccessibilityPatchInput) => {
      setPending((prev) => {
        const next = coalescePatch(prev, patch);
        writePrefsOutbox(learnerId, next);
        return next;
      });
    },
    [learnerId],
  );

  const applyOutcome = React.useCallback(
    (outcome: ReconcileOutcome) => {
      if (outcome.prefs) setStored(outcome.prefs);
      if (outcome.refusedFields.length > 0) {
        setAdultSetFields((prev) => [
          ...prev,
          ...outcome.refusedFields.filter((f) => !prev.includes(f)),
        ]);
      }
      setPending(outcome.remaining);
      writePrefsOutbox(learnerId, outcome.remaining);
      if (outcome.status === "refused") setNotice("needsAdult");
      else if (outcome.status === "sent") setNotice("saved");
      else if (outcome.status === "kept") setNotice("waitingToSave");
      else if (outcome.status === "dropped") setNotice("saveFailed");
    },
    [learnerId],
  );

  /** Replay whatever is queued. Safe to call repeatedly: the patch is a merge. */
  const flushPending = React.useCallback(async () => {
    const queued = readPrefsOutbox(learnerId);
    if (Object.keys(queued).length === 0) return;
    const outcome = await reconcilePrefsOutbox(queued, (patch) =>
      saveLearnerPreferences(learnerId, patch),
    );
    applyOutcome(outcome);
  }, [applyOutcome, learnerId]);

  /**
   * Reconnect: replay once the browser says it is back, and once on mount so
   * a change made in a previous visit is not stranded until the next change.
   *
   * The mount replay waits for the READ to land first. Both touch the same
   * state, and a read that resolves after a replay would paint the profile as
   * it was BEFORE the queued change, which is the one moment this surface
   * could show a support the learner already turned off.
   */
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await loadPreferences();
      if (!cancelled && ok) await flushPending();
    })();
    if (typeof window === "undefined") return () => { cancelled = true; };
    const onOnline = () => void flushPending();
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
  }, [flushPending, loadPreferences]);

  /**
   * Persist one change.
   *
   * `optimistic` decides whether the local state moved BEFORE the write: true
   * for an addition (always allowed) and for the AAC method and timing (which
   * no floor can pin), false for a switch-off, whose whole point is that the
   * server decides. `revert` restores the previous value when an optimistic
   * write is refused for a reason no retry fixes.
   */
  const persist = React.useCallback(
    async (
      field: keyof AccessibilityProfile,
      patch: AccessibilityPatchInput,
      options: { optimistic: boolean; revert?: () => void },
    ) => {
      markBusy(field, true);
      const result = await saveLearnerPreferences(learnerId, patch);
      markBusy(field, false);

      if (result.status === "success" && result.data) {
        setStored(result.data.prefs);
        // The server accepted a change here, so any adult-required mark this
        // surface was carrying for the field is out of date.
        setAdultSetFields((prev) => prev.filter((f) => f !== field));
        setNotice("saved");
        return true;
      }

      const failure = classifyPreferenceWriteFailure(result.error);
      if (failure.kind === "transport") {
        // Keep the intent, tell the truth about where it is.
        queue(patch);
        setNotice("waitingToSave");
        return false;
      }
      if (options.optimistic) options.revert?.();
      if (failure.kind === "adult_approval_required") {
        const fields = failure.fields.length > 0 ? failure.fields : [field];
        setAdultSetFields((prev) => [
          ...prev,
          ...fields.filter((f) => !prev.includes(f as string)).map(String),
        ]);
        setNotice("needsAdult");
        return false;
      }
      setNotice(failure.kind === "forbidden" ? "notYours" : "saveFailed");
      return false;
    },
    [learnerId, queue],
  );

  const onToggleField = React.useCallback(
    (field: BooleanPrefField, next: boolean) => {
      if (next) {
        // Adding support: instant, then persisted. The CSS vars refresh with
        // the same state change, so bigger text is bigger before the network
        // is involved at all.
        const previous = effective[field];
        setStored((prev) => ({ ...prev, [field]: true }));
        trackLearnerEvent("pref_changed", { key: analyticsKeyFor(field), state: "on" });
        void persist(field, { [field]: true }, {
          optimistic: true,
          revert: () => setStored((prev) => ({ ...prev, [field]: previous })),
        });
        return;
      }
      // Removing support: the server decides first. Nothing moves here.
      void persist(field, { [field]: false }, { optimistic: false }).then((ok) => {
        if (ok) trackLearnerEvent("pref_changed", { key: analyticsKeyFor(field), state: "off" });
      });
    },
    [effective, persist],
  );

  const onAacMethod = React.useCallback(
    (method: AacInputMethod) => {
      const previous = effective.aacInputMethod;
      setStored((prev) => ({ ...prev, aacInputMethod: method }));
      trackLearnerEvent("pref_changed", { key: analyticsKeyFor("aacInputMethod") });
      void persist("aacInputMethod", { aacInputMethod: method }, {
        optimistic: true,
        revert: () => setStored((prev) => ({ ...prev, aacInputMethod: previous })),
      });
    },
    [effective.aacInputMethod, persist],
  );

  const onScanDelay = React.useCallback(
    (raw: number) => {
      const value = clampScanDelayMs(raw);
      if (value === effective.aacScanDelayMs) return;
      const previous = effective.aacScanDelayMs;
      setStored((prev) => ({ ...prev, aacScanDelayMs: value }));
      trackLearnerEvent("pref_changed", { key: analyticsKeyFor("aacScanDelayMs") });
      void persist("aacScanDelayMs", { aacScanDelayMs: value }, {
        optimistic: true,
        revert: () => setStored((prev) => ({ ...prev, aacScanDelayMs: previous })),
      });
    },
    [effective.aacScanDelayMs, persist],
  );

  const onSessionToggle = React.useCallback(
    (field: SessionChoiceField, next: boolean) => {
      setSession((prev) => {
        const updated = toggleSessionChoice(prev, field, next);
        return writeSessionPrefs(learnerId, updated);
      });
      trackLearnerEvent("session_choice", {
        key: analyticsKeyFor(field),
        state: next ? "on" : "off",
      });
    },
    [learnerId],
  );

  /* ---------------------------------------------------------------- */
  /* Asking an adult                                                   */
  /* ---------------------------------------------------------------- */

  const onAsk = React.useCallback(
    async (field: string) => {
      if (!isRemovableSupportField(field)) return;
      setAskingFields((prev) => [...prev, field]);
      const result = await createAccommodationRequest({
        learnerId,
        kind: "remove_support",
        field,
      });
      setAskingFields((prev) => prev.filter((f) => f !== field));
      if (result.status !== "success" || !result.data) {
        setNotice("saveFailed");
        return;
      }
      trackLearnerEvent("adult_request_created", {
        kind: "remove_support",
        key: analyticsKeyFor(field as keyof AccessibilityProfile),
      });
      // Render from what the service returned. approverName is unknown until
      // the list is re-read, and unknown renders as no name at all.
      setRequests((prev) => [
        {
          id: result.data!.id,
          kind: "remove_support",
          field,
          detailKey: null,
          status: result.data!.status,
          requestedAt: result.data!.requestedAt,
          resolvedAt: null,
          approverName: null,
        },
        ...prev,
      ]);
      void loadRequests();
    },
    [learnerId, loadRequests],
  );

  const onCancel = React.useCallback(
    async (request: AccommodationChangeRequest) => {
      setCancelling((prev) => [...prev, request.id]);
      const result = await cancelAccommodationRequest(learnerId, request.id);
      setCancelling((prev) => prev.filter((id) => id !== request.id));
      if (result.status !== "success") {
        setNotice("saveFailed");
        return;
      }
      trackLearnerEvent("adult_request_cancelled", {
        kind: "remove_support",
        key: analyticsKeyFor(request.field as keyof AccessibilityProfile),
      });
      setRequests((prev) => prev.filter((r) => r.id !== request.id));
    },
    [learnerId],
  );

  /* ---------------------------------------------------------------- */
  /* Render                                                            */
  /* ---------------------------------------------------------------- */

  const labelForField = React.useCallback(
    (field: string) => t(`prefs.rows.${field}.label` as never),
    [t],
  );

  const pendingFields = new Set(Object.keys(pending));
  const askedFields = new Set(requests.map((r) => r.field));
  const adultRows: AdultSetRow[] = adultSetFields
    .filter((field) => !askedFields.has(field) && isRemovableSupportField(field))
    .map((field) => ({
      field,
      label: labelForField(field),
      busy: askingFields.includes(field),
    }));

  const scanSeconds = (effective.aacScanDelayMs / 1000).toFixed(1);

  return (
    <main
      className="mx-auto w-full max-w-[1180px] px-5 pb-16 pt-2 sm:px-7"
      style={{ ...readingPrefCssVars(effective) } as React.CSSProperties}
    >
      <h1 id={headingId} className="font-heading text-[26px] font-bold text-ink">
        {t("title")}
      </h1>
      <p className="mt-0.5 text-[14px] font-semibold text-muted">{t("subtitle")}</p>

      {/* One honest line for every state change on this page. */}
      <p
        role="status"
        aria-live="polite"
        data-testid="setup-notice"
        className="mt-3 min-h-[20px] text-[13px] font-extrabold text-primary-dark"
      >
        {notice ? t(notice as never) : ""}
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <FloorList hitTarget={hitTarget} headingId={floorHeadingId} />

        <section
          aria-labelledby={prefsHeadingId}
          data-testid="setup-prefs"
          className="rounded-[20px] border border-[#F1F5F9] bg-white p-5 sm:p-[22px]"
        >
          <h2 id={prefsHeadingId} className="font-heading text-[16px] font-bold text-ink">
            {t("prefs.title")}
          </h2>
          <p className="mt-1 text-[12.5px] font-semibold text-muted">{t("prefs.body")}</p>

          {/* De-emphasized lines below use text-muted, not text-muted-faint:
              the faint tone (--fg-4) is 3.63:1 on these white cards, under the
              4.5:1 AA floor at this size. --fg-3 stays visibly secondary. */}
          {readState === "loading" ? (
            <p className="mt-3 text-[13px] font-bold text-muted">{t("loading")}</p>
          ) : readState === "error" ? (
            <div className="mt-3">
              <p className="text-[13px] font-bold text-muted">{t("readFailed")}</p>
              <button
                type="button"
                onClick={() => void loadPreferences()}
                className="mt-2 inline-flex items-center rounded-pill border-[1.5px] border-subtle px-4 text-[13px] font-extrabold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                style={{ minHeight: Math.max(44, hitTarget) }}
              >
                {t("retry")}
              </button>
            </div>
          ) : (
            <>
              <div className="mt-3 flex flex-col gap-2">
                {PREF_ROWS.map((row) => (
                  <PrefToggleRow
                    key={row.field}
                    emoji={row.emoji}
                    label={t(`prefs.rows.${row.field}.label` as never)}
                    sub={t(`prefs.rows.${row.field}.sub` as never)}
                    checked={effective[row.field]}
                    onChange={(next) => onToggleField(row.field, next)}
                    busy={busyFields.includes(row.field)}
                    pending={pendingFields.has(row.field)}
                    adultSet={adultSetFields.includes(row.field)}
                    hitTarget={hitTarget}
                    testId={`pref-row-${row.field}`}
                  />
                ))}
              </div>

              {/* How the board is driven, and how long it waits. Neither can be
                  pinned by a floor: the contract floors presence, never method. */}
              <div className="mt-3 flex flex-col gap-2">
                <div
                  className="rounded-[14px] border border-[#F1F5F9] px-3.5 py-2.5"
                  style={{ minHeight: Math.max(52, hitTarget) }}
                >
                  <label
                    htmlFor="setup-aac-method"
                    className="block text-[13.5px] font-extrabold text-ink"
                  >
                    {t("prefs.aacMethod.label")}
                  </label>
                  <span className="block text-[11.5px] font-bold text-muted">
                    {t("prefs.aacMethod.sub")}
                  </span>
                  <select
                    id="setup-aac-method"
                    data-testid="setup-aac-method"
                    value={effective.aacInputMethod}
                    onChange={(e) => onAacMethod(e.target.value as AacInputMethod)}
                    className="mt-2 w-full rounded-[12px] border border-subtle bg-white px-3 text-[14px] font-bold text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                    style={{ minHeight: Math.max(44, hitTarget) }}
                  >
                    {AAC_INPUT_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {t(`prefs.aacMethod.options.${method}` as never)}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className="rounded-[14px] border border-[#F1F5F9] px-3.5 py-2.5"
                  style={{ minHeight: Math.max(52, hitTarget) }}
                >
                  <label
                    htmlFor="setup-scan-delay"
                    className="block text-[13.5px] font-extrabold text-ink"
                  >
                    {t("prefs.scanDelay.label")}
                  </label>
                  <span className="block text-[11.5px] font-bold text-muted">
                    {t("prefs.scanDelay.sub")}
                  </span>
                  <div className="mt-2 flex items-center gap-3">
                    <span className="text-[11px] font-bold text-muted">
                      {t("prefs.scanDelay.min")}
                    </span>
                    <input
                      id="setup-scan-delay"
                      data-testid="setup-scan-delay"
                      type="range"
                      min={MIN_AAC_SCAN_DELAY_MS}
                      max={MAX_AAC_SCAN_DELAY_MS}
                      step={100}
                      value={effective.aacScanDelayMs}
                      onChange={(e) => onScanDelay(Number(e.target.value))}
                      aria-describedby="setup-scan-delay-value"
                      className="h-6 flex-1 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                    />
                    <span className="text-[11px] font-bold text-muted">
                      {t("prefs.scanDelay.max")}
                    </span>
                  </div>
                  <output
                    id="setup-scan-delay-value"
                    htmlFor="setup-scan-delay"
                    className="mt-1 block text-[12.5px] font-extrabold text-ink"
                  >
                    {t("prefs.scanDelay.value", { seconds: scanSeconds })}
                  </output>
                </div>
              </div>
            </>
          )}
        </section>

        <SessionChips
          prefs={session}
          onToggle={onSessionToggle}
          hitTarget={hitTarget}
          headingId={sessionHeadingId}
        />

        <AdultReviewList
          requests={requests}
          adultSet={adultRows}
          labelForField={labelForField}
          onCancel={(request) => void onCancel(request)}
          onAsk={(field) => void onAsk(field)}
          cancelling={cancelling}
          hitTarget={hitTarget}
          headingId={adultHeadingId}
        />
      </div>

      {/* Interface language only: the learner's menus, never the language they
          are taught in, and never a family action. The section enforces both. */}
      <LearnerLanguageSection />
    </main>
  );
}
