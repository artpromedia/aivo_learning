"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, Clock, Info, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { FieldError } from "@/components/states/FieldError";
import * as api from "@/lib/api";
import { track } from "@/lib/marketing/analytics";
import {
  ENQUIRY_CLIENT_TIMEOUT_MS,
  ENQUIRY_NEXT_STEP,
  ENQUIRY_ROLES,
  type EnquiryKind,
  type EnquiryNextStep,
  type EnquiryRole,
} from "./enquiry-contract";

/**
 * Discovery / partner-enquiry intake island (D01 §1 + §5, M05, C12). The band
 * around it is server-rendered; this form owns the honest state matrix — idle,
 * field validation, sending, received, duplicate, conflict, failed,
 * rate-limited, timeout, unavailable — each one a glyph plus text, never
 * colour alone. One idempotency key is minted per mounted form and resent on
 * every retry, so a retry after a lost response comes back as the ORIGINAL
 * reference marked duplicate instead of a second lead.
 *
 * Every terminal state renders from a server field, never from the click:
 *   · received   — 2xx with `reference` (`duplicate=false`)
 *   · duplicate  — 2xx with `reference` and `duplicate=true` (same key, same
 *                  fingerprint → the original receipt; nothing was created)
 *   · conflict   — 409 ENQUIRY_CONFLICT with `details.reference` (same key,
 *                  CHANGED payload → the original is already in the queue; the
 *                  visitor restores what this form sent first, or sends the
 *                  edit under a fresh key; a 409 to the restore itself says
 *                  "that version doesn't match either" and offers only Send
 *                  as new — the client never guesses the server's original).
 *                  A restore the server refused under a key is never offered
 *                  again under that key: the form remembers the refused key,
 *                  so a later edit + ordinary submit that 409s again renders
 *                  the no-restore copy and Send as new only (the memory is
 *                  dropped by Send as new and "send another", which move to a
 *                  fresh key). The restore travels WITH the key the snapshot was sent
 *                  under (never the form's current key), and "Send as new"
 *                  mints its fresh key only once the draft is valid — so an
 *                  invalid edit can never leave a live conflict banner over a
 *                  rotated key, and a restore can never become a second lead.
 *   · timeout    — COMMS_UNREACHABLE with `details.reason = "timeout"`, or the
 *                  browser-side bound on the BFF wait (ENQUIRY_CLIENT_TIMEOUT_MS)
 *   · unavailable— COMMS_UNCONFIGURED (503: nothing left the BFF, so the copy
 *                  may say "nothing was sent") or COMMS_UNREACHABLE with any
 *                  other reason (the BFF's fetch rejected — possibly AFTER the
 *                  request was written, so the outcome is unknown and the copy
 *                  says only that it could not be confirmed; the same-key
 *                  retry returns the original receipt if it did land)
 *   · rateLimited— RATE_LIMITED with `details.retryAfterSeconds`
 *   · failed     — any other refusal; the draft stays
 * A received request is a receipt, not a booking; email is the fallback only
 * while the pipeline itself is down. The draft is never cleared by a failure.
 * No field here asks about a learner.
 */

const NS: Record<EnquiryKind, string> = {
  discovery: "marketing.gtm.discovery.intake",
  partner: "marketing.gtm.enquiry.intake",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MESSAGE_MAX = 5000;

interface Draft {
  name: string;
  email: string;
  organization: string;
  role: EnquiryRole | "";
  message: string;
}
type Field = keyof Draft;
const FIELD_ORDER: Field[] = ["name", "email", "organization", "role", "message"];
type Errors = Partial<Record<Field, boolean>>;
type Phase =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "received"; reference: string | null; duplicate: boolean; nextStep: EnquiryNextStep }
  /**
   * C12 409: the idempotency key already holds a DIFFERENT request.
   * `reference` is the server's original receipt; `original` is the draft this
   * form sent first under the key TOGETHER WITH that key (null when it cannot
   * be restored here). The key rides along so a restore always replays under
   * the key the snapshot was sent with, whatever the form's key is by then.
   * `restoreRefused` is true when the 409 answered a restore: the version this
   * form sent first is NOT the one the server holds either (possible after two
   * unknown-outcome sends with edits between), so the copy says so and only
   * "Send as new" is offered — the client never guesses a second time, and
   * `original` stays null for every later 409 under that key (see
   * `refusedRestoreKey`), so the refused replay is never re-offered.
   */
  | { kind: "conflict"; reference: string | null; original: SentDraft | null; restoreRefused: boolean }
  | { kind: "failed" }
  | { kind: "rateLimited"; seconds: number }
  /** Bounded wait elapsed (BFF `reason: "timeout"` or the browser-side bound). */
  | { kind: "timeout" }
  /**
   * Pipeline down. `unconfigured` (503) is the only arm where the BFF KNOWS
   * nothing left it; `unreachable` covers every other fetch rejection, where
   * the request may already have been written — its copy claims no outcome.
   */
  | { kind: "unavailable"; reason: "unconfigured" | "unreachable" };

/** A draft and the idempotency key it was sent under — inseparable on a restore. */
interface SentDraft {
  key: string;
  draft: Draft;
}

/** Failure phases whose first action receives focus (D01: retry ≥44px, focused). */
const FOCUS_PHASES = new Set<Phase["kind"]>(["failed", "rateLimited", "timeout", "unavailable", "conflict"]);

const EMPTY: Draft = { name: "", email: "", organization: "", role: "", message: "" };

/** One key per mounted form; browsers without randomUUID get 32 hex chars from getRandomValues. */
function mintIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  c?.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function validate(d: Draft): Errors {
  return {
    name: d.name.trim().length === 0,
    email: !EMAIL_RE.test(d.email.trim()),
    organization: d.organization.trim().length === 0,
    role: d.role === "",
    message: d.message.trim().length > MESSAGE_MAX,
  };
}
const hasErrors = (e: Errors) => Object.values(e).some(Boolean);
const sameDraft = (a: Draft, b: Draft) => (Object.keys(EMPTY) as Field[]).every((f) => a[f].trim() === b[f].trim());

const INPUT =
  "w-full rounded-input border border-default bg-card px-3.5 font-body text-sm text-ink placeholder:text-muted focus-visible:border-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-70 aria-[invalid=true]:border-red-500";
const LABEL = "font-body text-xs font-bold text-ink-2";
const PRIMARY =
  "hit-target inline-flex w-full items-center justify-center gap-2 rounded-chip bg-action px-6 py-[13px] font-body text-base font-bold text-action-fg transition duration-fast ease-out hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-progress disabled:opacity-70 motion-reduce:transition-none";
const SECONDARY =
  "hit-target inline-flex items-center justify-center gap-1.5 rounded-chip border border-default bg-card px-5 py-2.5 font-body font-bold text-ink transition duration-fast ease-out hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none";

export function IntakeForm({
  kind,
  fallbackEmail,
  subjectLine,
  initialDraft,
  review,
}: {
  kind: EnquiryKind;
  /** Where the visitor writes when the pipeline is unavailable — the only mailto on the page. */
  fallbackEmail: string;
  subjectLine: string;
  initialDraft?: Pick<Draft, "role" | "message">;
  review?: { button: string; title: string; edit: string };
}) {
  const t = useTranslations(NS[kind]);
  const [draft, setDraft] = React.useState<Draft>(() => ({ ...EMPTY, ...initialDraft }));
  const [reviewing, setReviewing] = React.useState(false);
  const reviewRef = React.useRef<HTMLDivElement>(null);
  const editRef = React.useRef<HTMLInputElement>(null);
  const editing = React.useRef(false);
  React.useEffect(() => {
    if (reviewing) reviewRef.current?.focus();
    else if (editing.current) {
      editing.current = false;
      editRef.current?.focus();
    }
  }, [reviewing]);
  const [errors, setErrors] = React.useState<Errors>({});
  const [invalidSubmitCount, setInvalidSubmitCount] = React.useState(0);
  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });
  // Bot honeypot — humans never fill `hp`; the BFF answers 200 but never forwards it.
  const [hp, setHp] = React.useState("");
  const [idempotencyKey, setIdempotencyKey] = React.useState(mintIdempotencyKey);
  const started = React.useRef(false);
  /** The draft first sent under the CURRENT key — what "Restore original" restores. */
  const sentUnderKey = React.useRef<SentDraft | null>(null);
  /**
   * The key under which the server already REFUSED a restore of the snapshot.
   * While the form is still on that key, no later 409 (an edit + ordinary
   * submit, say) may offer that same replay again — the client already knows
   * the answer. Cleared when the key moves on (Send as new, send another).
   */
  const refusedRestoreKey = React.useRef<string | null>(null);
  /** The first action of the current failure banner; focus lands here once per failure. */
  const focusRef = React.useRef<HTMLButtonElement | null>(null);
  /** The receipt card: when the form unmounts on success, focus lands here instead of <body>. */
  const receivedRef = React.useRef<HTMLDivElement | null>(null);
  const errorSummaryRef = React.useRef<HTMLDivElement | null>(null);
  const sending = phase.kind === "sending";

  // Focus management (D01 §5): when a failure or conflict lands, keyboard and
  // screen-reader users are taken to its first real action, not left on the
  // now-disabled submit button. The banner itself is role="alert", so the copy
  // is announced before focus moves.
  React.useEffect(() => {
    if (FOCUS_PHASES.has(phase.kind)) focusRef.current?.focus();
    // On success the form element (and the focused submit button) unmounts; the
    // receipt card is role="status" (announced) and takes focus so the
    // keyboard journey ends on the receipt, not on document.body.
    if (phase.kind === "received") receivedRef.current?.focus();
  }, [phase]);
  React.useEffect(() => {
    if (invalidSubmitCount > 0) errorSummaryRef.current?.focus();
  }, [invalidSubmitCount]);

  const set =
    (field: Field) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const value = e.target.value;
      setDraft((d) => ({ ...d, [field]: value }));
      setErrors((p) => (p[field] ? { ...p, [field]: false } : p));
    };

  // Institutional funnel only: the first focus marks the form started, once per form.
  const onFirstFocus = () => {
    if (kind !== "discovery" || started.current) return;
    started.current = true;
    track({ name: "institutional_form_started" });
  };

  /**
   * Send `d` under `key`. The draft and key are passed explicitly so "Restore
   * original" (the snapshot, same key) and "Send as new" (the current draft,
   * fresh key) do not race React state. `restoring` marks a replay of the
   * snapshot, so a 409 to it renders as "that version doesn't match either".
   */
  const send = async (d: Draft, key: string, { restoring = false }: { restoring?: boolean } = {}) => {
    const next = validate(d);
    setErrors(next);
    if (hasErrors(next)) return; // nothing leaves the browser until the draft is complete
    setPhase({ kind: "sending" });
    if (sentUnderKey.current?.key !== key) sentUnderKey.current = { key, draft: d };
    // Bounded wait (D01 §5: no infinite spinner). The BFF bounds the comms-svc
    // hop; this bounds the BFF hop itself. The key is kept, so a retry after a
    // timeout returns the original reference if the request did land.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENQUIRY_CLIENT_TIMEOUT_MS);
    const res = await api.submitEnquiry(
      {
        kind,
        name: d.name.trim(),
        email: d.email.trim(),
        organization: d.organization.trim(),
        role: d.role as EnquiryRole,
        message: d.message.trim() || undefined,
        idempotencyKey: key,
        hp,
      },
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (res.status === "success" && res.data) {
      setPhase({
        kind: "received",
        reference: res.data.reference ?? null,
        duplicate: res.data.duplicate === true,
        nextStep: res.data.nextStep ?? ENQUIRY_NEXT_STEP[kind],
      });
      if (kind === "discovery") track({ name: "form_submitted", pilot: "undecided" });
      return;
    }
    if (controller.signal.aborted) {
      setPhase({ kind: "timeout" });
      return;
    }
    const code = res.error?.code;
    const details = res.error?.details ?? {};
    const retryAfter = Number(details.retryAfterSeconds);
    if (code === "NETWORK") {
      setPhase({ kind: "unavailable", reason: "unreachable" });
      return;
    }
    if (code === "RATE_LIMITED" && Number.isFinite(retryAfter) && retryAfter > 0) {
      setPhase({ kind: "rateLimited", seconds: Math.ceil(retryAfter) });
      return;
    }
    if (code === "COMMS_UNREACHABLE" && details.reason === "timeout") {
      setPhase({ kind: "timeout" });
      return;
    }
    if (code === "COMMS_UNCONFIGURED") {
      setPhase({ kind: "unavailable", reason: "unconfigured" }); // 503: the BFF never called comms — nothing was sent
      return;
    }
    if (code === "COMMS_UNREACHABLE") {
      // Any non-timeout fetch rejection (connection refused, reset after the
      // request was written, DNS…): the BFF cannot say whether the lead was
      // committed, so neither does the copy. The key is kept for the retry.
      setPhase({ kind: "unavailable", reason: "unreachable" });
      return;
    }
    if (code === "ENQUIRY_CONFLICT") {
      // C12 wire contract: the key already holds a DIFFERENT request, whose
      // receipt is `details.reference`. Neither request is lost: the visitor
      // can restore the original (same key → the server answers duplicate
      // with that reference) or send the edit as a new request (fresh key).
      const reference = typeof details.reference === "string" ? details.reference : null;
      // A 409 to the restore itself: the server refused the snapshot under
      // this key — remember that, so no later conflict under the same key
      // offers the very replay the server already turned down.
      if (restoring) refusedRestoreKey.current = key;
      // Restorable only when the snapshot differs from what was just refused
      // AND the server has not already refused it under this key: if the
      // snapshot itself was refused (now or earlier), the server's original
      // is not known here, and the honest offer is "send as new" alone.
      const snap = sentUnderKey.current;
      const original =
        snap && snap.key === key && !sameDraft(snap.draft, d) && refusedRestoreKey.current !== key ? snap : null;
      setPhase({ kind: "conflict", reference, original, restoreRefused: restoring });
      return;
    }
    if (code === "VALIDATION" && Array.isArray(details.fields)) {
      const server: Errors = {};
      for (const f of details.fields) if (typeof f === "string" && f in EMPTY) server[f as Field] = true;
      if (hasErrors(server)) {
        setErrors(server);
        setPhase({ kind: "idle" });
        return;
      }
    }
    setPhase({ kind: "failed" });
  };

  /** Submit / retry: the current draft under the current key. */
  const submit = () => send(draft, idempotencyKey);

  /**
   * Conflict → restore what was first sent and replay it under the key it was
   * SENT WITH (carried in the snapshot, never read from the form's state), so
   * the server answers the original receipt marked duplicate — a second lead
   * is impossible by construction. The form's key is realigned to that key so
   * any later retry (a timeout on the restore, say) stays on the same receipt.
   */
  const restoreOriginal = (original: SentDraft) => {
    setDraft(original.draft);
    setErrors({});
    setIdempotencyKey(original.key);
    void send(original.draft, original.key, { restoring: true });
  };

  /**
   * Conflict → the edited draft is a NEW request: fresh key, so the retry
   * lands as one. The key is minted only once the draft is valid — an invalid
   * edit sends nothing AND rotates nothing, so the conflict banner that stays
   * on screen (with its restore action) still belongs to the key it names.
   */
  const sendAsNew = () => {
    const next = validate(draft);
    setErrors(next);
    if (hasErrors(next)) return; // nothing leaves the browser, and the key does not move
    const fresh = mintIdempotencyKey();
    setIdempotencyKey(fresh);
    refusedRestoreKey.current = null; // the refusal belonged to the key being left behind
    void send(draft, fresh);
  };

  const reset = () => {
    setDraft(EMPTY);
    setErrors({});
    setHp("");
    setPhase({ kind: "idle" });
    setIdempotencyKey(mintIdempotencyKey());
    sentUnderKey.current = null;
    refusedRestoreKey.current = null;
    started.current = false;
  };

  const describedBy = (field: Field) => (errors[field] ? `intake-${field}-error` : undefined);

  if (phase.kind === "received") {
    const duplicate = phase.duplicate;
    return (
      <div
        ref={receivedRef}
        tabIndex={-1}
        role="status"
        data-testid="intake-received"
        data-kind={kind}
        data-duplicate={duplicate ? "true" : "false"}
        className={`rounded-card border p-6 shadow-none outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
          duplicate ? "border-default bg-surface" : "border-emerald-200 bg-emerald-50"
        }`}
      >
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden
            className={`flex size-10 shrink-0 items-center justify-center rounded-input bg-card ${
              duplicate ? "text-primary" : "text-emerald-700"
            }`}
          >
            {duplicate ? <Info className="size-5" /> : <Check className="size-5" strokeWidth={2.4} />}
          </span>
          <div className="min-w-0">
            <h3 className="font-heading text-xl font-bold text-ink">
              {duplicate ? t("duplicate.title") : t("received.title")}
            </h3>
            <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">
              {duplicate ? t("duplicate.body") : t("received.body")}
            </p>
            <p data-testid="intake-next-step" className="mt-2 font-body text-sm font-semibold text-ink-2">
              {t("received.nextStep", { days: phase.nextStep.replyWithinBusinessDays })}
            </p>
            {phase.reference ? (
              <p
                data-testid="intake-reference"
                className="mt-3 inline-flex items-center gap-2 rounded-input border border-subtle bg-card px-3 py-2 font-mono text-sm text-ink"
              >
                {t("received.reference", { ref: phase.reference })}
              </p>
            ) : null}
            <div className="mt-5">
              <button type="button" onClick={reset} className={SECONDARY}>
                {t("received.another")}
              </button>
            </div>
          </div>
        </div>
        <p className="mt-5 flex items-start gap-2 font-body text-sm text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("noLearnerRecords")}
        </p>
      </div>
    );
  }

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = validate(draft);
    if (hasErrors(next)) {
      setErrors(next);
      setInvalidSubmitCount((count) => count + 1);
      return;
    }
    // First requests may require review. The existing recovery controls
    // continue to retry the same validated draft and idempotency key.
    if (review && phase.kind === "idle") {
      setErrors({});
      setReviewing(true);
      return;
    }
    void submit();
  };

  if (reviewing && review) {
    return (
      <div ref={reviewRef} tabIndex={-1} aria-labelledby="review-title" role="region">
        <h3 id="review-title">{review.title}</h3>
        <dl>
          {FIELD_ORDER.map((field) => draft[field].trim() && (
            <React.Fragment key={field}>
              <dt>{t(`fields.${field}`)}</dt>
              <dd dir="auto">{field === "role" ? t(`roles.${draft.role}`) : draft[field].trim()}</dd>
            </React.Fragment>
          ))}
        </dl>
        <p>{t("noLearnerRecords")}</p>
        <button type="button" className={PRIMARY} onClick={() => {
          setReviewing(false);
          void submit();
        }}>{t("submit")}</button>
        <button type="button" className={SECONDARY} onClick={() => {
          editing.current = true;
          setReviewing(false);
        }}>{review.edit}</button>
      </div>
    );
  }

  return (
    <div data-testid="intake-form" data-kind={kind} data-phase={phase.kind} className="rounded-card border border-default bg-card p-6">
      <form
        onSubmit={onSubmit}
        noValidate
        aria-busy={sending}
        className="flex flex-col gap-4"
      >
        {FIELD_ORDER.some((field) => errors[field]) ? (
          <div
            ref={errorSummaryRef}
            tabIndex={-1}
            role="alert"
            aria-labelledby="intake-error-summary-title"
            className="scroll-mt-24 rounded-input border border-red-300 bg-red-50 p-4 text-sm text-red-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            <p id="intake-error-summary-title" className="font-bold">{t("validation.summary")}</p>
            <ul className="mt-2 list-inside list-disc">
              {FIELD_ORDER.filter((field) => errors[field]).map((field) => (
                <li key={field}>
                  <a href={`#intake-${field}`} className="font-semibold underline underline-offset-2">
                    {t(`fields.${field}`)}: {t(`validation.${field}`)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div>
          <label htmlFor="intake-name" className={LABEL}>{t("fields.name")}</label>
          <input
            id="intake-name"
            ref={editRef}
            name="name"
            type="text"
            autoComplete="name"
            value={draft.name}
            onChange={set("name")}
            onFocus={onFirstFocus}
            aria-invalid={errors.name === true}
            aria-describedby={describedBy("name")}
            disabled={sending}
            className={`${INPUT} mt-1.5 h-11`}
          />
          {errors.name ? <FieldError id="intake-name-error">{t("validation.name")}</FieldError> : null}
        </div>
        <div>
          <label htmlFor="intake-email" className={LABEL}>{t("fields.email")}</label>
          <input
            id="intake-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={draft.email}
            onChange={set("email")}
            onFocus={onFirstFocus}
            aria-invalid={errors.email === true}
            aria-describedby={describedBy("email")}
            disabled={sending}
            className={`${INPUT} mt-1.5 h-11`}
          />
          {errors.email ? <FieldError id="intake-email-error">{t("validation.email")}</FieldError> : null}
        </div>
        <div>
          <label htmlFor="intake-organization" className={LABEL}>{t("fields.organization")}</label>
          <input
            id="intake-organization"
            name="organization"
            type="text"
            autoComplete="organization"
            value={draft.organization}
            onChange={set("organization")}
            onFocus={onFirstFocus}
            aria-invalid={errors.organization === true}
            aria-describedby={describedBy("organization")}
            disabled={sending}
            className={`${INPUT} mt-1.5 h-11`}
          />
          {errors.organization ? (
            <FieldError id="intake-organization-error">{t("validation.organization")}</FieldError>
          ) : null}
        </div>
        <div>
          <label htmlFor="intake-role" className={LABEL}>{t("fields.role")}</label>
          <select
            id="intake-role"
            name="role"
            value={draft.role}
            onChange={set("role")}
            onFocus={onFirstFocus}
            aria-invalid={errors.role === true}
            aria-describedby={describedBy("role")}
            disabled={sending}
            className={`${INPUT} mt-1.5 h-11`}
          >
            <option value="">{t("fields.rolePlaceholder")}</option>
            {ENQUIRY_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`roles.${role}`)}
              </option>
            ))}
          </select>
          {errors.role ? <FieldError id="intake-role-error">{t("validation.role")}</FieldError> : null}
        </div>
        <div>
          <label htmlFor="intake-message" className={LABEL}>
            {t("fields.message")} <span className="font-semibold text-muted">{t("fields.optional")}</span>
          </label>
          <textarea
            id="intake-message"
            name="message"
            rows={4}
            value={draft.message}
            onChange={set("message")}
            onFocus={onFirstFocus}
            aria-invalid={errors.message === true}
            aria-describedby={describedBy("message")}
            disabled={sending}
            className={`${INPUT} mt-1.5 min-h-24 resize-y py-3`}
          />
          {errors.message ? <FieldError id="intake-message-error">{t("validation.message")}</FieldError> : null}
        </div>
        {/* Honeypot — hidden from sighted users and screen readers; bots fill every input. */}
        <div aria-hidden className="hidden" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
          <label htmlFor="intake-hp">Leave blank</label>
          <input id="intake-hp" name="company_url" type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
        </div>

        {phase.kind === "failed" ? (
          <StateBanner state="failed" tone="red" icon={<AlertCircle className="mt-0.5 size-[18px] shrink-0 text-red-600" aria-hidden />} title={t("failed.title")} body={t("failed.body")}>
            <RetryButton label={t("failed.retry")} onClick={submit} buttonRef={focusRef} />
          </StateBanner>
        ) : null}
        {phase.kind === "conflict" ? (
          <StateBanner
            state="conflict"
            tone="red"
            icon={<AlertCircle className="mt-0.5 size-[18px] shrink-0 text-red-600" aria-hidden />}
            title={t("conflict.title")}
            body={
              // The copy invites a restore ONLY when the restore button is
              // actually offered; otherwise it names the one honest action.
              phase.restoreRefused
                ? t("conflict.bodyRestoreRefused")
                : phase.original
                  ? phase.reference
                    ? t("conflict.body", { ref: phase.reference })
                    : t("conflict.bodyNoRef")
                  : phase.reference
                    ? t("conflict.bodyNoRestore", { ref: phase.reference })
                    : t("conflict.bodyNoRefNoRestore")
            }
          >
            {phase.reference ? (
              <p data-testid="intake-conflict-reference" className="inline-flex max-w-full items-center rounded-input border border-subtle bg-card px-3 py-2 font-mono text-sm text-ink">
                {t("received.reference", { ref: phase.reference })}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {phase.original ? (
                <button
                  type="button"
                  ref={focusRef}
                  data-testid="intake-restore-original"
                  onClick={() => restoreOriginal(phase.original!)}
                  className={SECONDARY}
                >
                  {t("conflict.restore")}
                </button>
              ) : null}
              <button
                type="button"
                ref={phase.original ? undefined : focusRef}
                data-testid="intake-send-as-new"
                onClick={sendAsNew}
                className={SECONDARY}
              >
                <RefreshCw className="size-4" aria-hidden />
                {t("conflict.sendAsNew")}
              </button>
            </div>
          </StateBanner>
        ) : null}
        {phase.kind === "rateLimited" ? (
          <StateBanner state="rateLimited" tone="amber" icon={<Clock className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />} title={t("rateLimited.title")} body={t("rateLimited.body", { seconds: phase.seconds })}>
            <RetryButton label={t("failed.retry")} onClick={submit} buttonRef={focusRef} />
          </StateBanner>
        ) : null}
        {phase.kind === "timeout" || phase.kind === "unavailable" ? (
          <StateBanner
            state={phase.kind}
            tone="amber"
            icon={<Mail className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />}
            title={phase.kind === "timeout" ? t("timeout.title") : t("unavailable.title")}
            body={
              phase.kind === "timeout"
                ? t("timeout.body")
                : phase.reason === "unconfigured"
                  ? t("unavailable.body") // 503: the BFF verified nothing was sent
                  : t("unavailable.bodyUnreachable") // fetch rejected: outcome unknown, no claim
            }
            reason={phase.kind === "unavailable" ? phase.reason : undefined}
          >
            <p className="font-body text-sm text-ink">
              {t("unavailable.emailFallback")}{" "}
              <a
                data-testid="intake-email-fallback"
                href={`mailto:${fallbackEmail}?subject=${encodeURIComponent(subjectLine)}`}
                className="font-bold text-ink underline underline-offset-2 hover:text-ink
              ">
                {fallbackEmail}
              </a>
            </p>
            <RetryButton label={t("failed.retry")} onClick={submit} buttonRef={focusRef} />
          </StateBanner>
        ) : null}

        <button type="submit" disabled={sending} aria-busy={sending} className={PRIMARY}>
          {sending ? (
            <>
              <RefreshCw className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
              {t("sending")}
            </>
          ) : (
            review && phase.kind === "idle" ? review.button : t("submit")
          )}
        </button>
      </form>
      <p className="mt-4 flex items-start gap-2 font-body text-sm text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t("noLearnerRecords")}
      </p>
    </div>
  );
}

function StateBanner({
  state,
  tone,
  icon,
  title,
  body,
  reason,
  children,
}: {
  state: "failed" | "conflict" | "rateLimited" | "timeout" | "unavailable";
  tone: "red" | "amber";
  icon: React.ReactNode;
  title: string;
  body: string;
  /** The unavailable arm's server reason (`unconfigured` | `unreachable`), exposed for tests and analytics-free debugging. */
  reason?: string;
  children?: React.ReactNode;
}) {
  const tint = tone === "red" ? "border-red-200 bg-red-50" : "border-amber-300 bg-amber-50";
  const text = tone === "red" ? "text-red-700" : "text-amber-900";
  return (
    <div role="alert" data-testid="intake-banner" data-state={state} data-reason={reason} className={`flex items-start gap-2.5 rounded-lg border px-4 py-3.5 ${tint}`}>
      {icon}
      <div className={`flex min-w-0 flex-col gap-2.5 font-body text-sm leading-relaxed ${text}`}>
        <p>
          <b>{title}</b> {body}
        </p>
        {children}
      </div>
    </div>
  );
}

function RetryButton({
  label,
  onClick,
  buttonRef,
}: {
  label: string;
  onClick: () => void | Promise<void>;
  /** Receives focus when the failure lands (≥44px via `hit-target`). */
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <div>
      <button type="button" ref={buttonRef} data-testid="intake-retry" onClick={() => void onClick()} className={SECONDARY}>
        <RefreshCw className="size-4" aria-hidden />
        {label}
      </button>
    </div>
  );
}
