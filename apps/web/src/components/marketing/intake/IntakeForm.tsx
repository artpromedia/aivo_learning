"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, Check, Clock, Info, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { FieldError } from "@/components/states/FieldError";
import * as api from "@/lib/api";
import { track } from "@/lib/marketing/analytics";
import { ENQUIRY_ROLES, type EnquiryKind, type EnquiryRole } from "./enquiry-contract";

/**
 * Discovery / partner-enquiry intake island (D01 §1, M05). The band around it
 * is server-rendered; this form owns the honest state matrix — idle, field
 * validation, sending, received, duplicate, failed, rate-limited, unavailable —
 * each one a glyph plus text, never colour alone. One idempotency key is minted
 * per mounted form and resent on every retry, so a retry after a lost response
 * comes back as the ORIGINAL reference marked duplicate instead of a second
 * lead. A received request is a receipt, not a booking; email is the fallback
 * only while the pipeline itself is down. No field here asks about a learner.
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
type Errors = Partial<Record<Field, boolean>>;
type Phase =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "received"; reference: string | null; duplicate: boolean }
  | { kind: "failed" }
  | { kind: "rateLimited"; seconds: number }
  | { kind: "unavailable" };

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

const INPUT =
  "w-full rounded-input border-[1.5px] border-default bg-card px-3.5 font-body text-sm text-ink placeholder:text-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/40 focus-visible:ring-offset-2 disabled:opacity-70 aria-[invalid=true]:border-red-500";
const LABEL = "font-body text-[12.5px] font-bold text-ink-2";
const PRIMARY =
  "hit-target inline-flex w-full items-center justify-center gap-2 rounded-pill bg-gradient-primary-br px-6 py-[13px] font-body text-[15px] font-bold text-ink-inverse shadow-purple transition duration-fast ease-out hover:-translate-y-0.5 hover:shadow-purple-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-progress disabled:opacity-70 disabled:hover:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0";
const SECONDARY =
  "hit-target inline-flex items-center justify-center gap-1.5 rounded-pill border-[1.5px] border-default bg-card px-5 py-2.5 font-body text-sm font-bold text-ink transition duration-fast ease-out hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none";

export function IntakeForm({
  kind,
  fallbackEmail,
  subjectLine,
}: {
  kind: EnquiryKind;
  /** Where the visitor writes when the pipeline is unavailable — the only mailto on the page. */
  fallbackEmail: string;
  subjectLine: string;
}) {
  const t = useTranslations(NS[kind]);
  const [draft, setDraft] = React.useState<Draft>(EMPTY);
  const [errors, setErrors] = React.useState<Errors>({});
  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });
  // Bot honeypot — humans never fill `hp`; the BFF answers 200 but never forwards it.
  const [hp, setHp] = React.useState("");
  const [idempotencyKey, setIdempotencyKey] = React.useState(mintIdempotencyKey);
  const started = React.useRef(false);
  const sending = phase.kind === "sending";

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

  const submit = async () => {
    const next = validate(draft);
    setErrors(next);
    if (hasErrors(next)) return; // nothing leaves the browser until the draft is complete
    setPhase({ kind: "sending" });
    const res = await api.submitEnquiry({
      kind,
      name: draft.name.trim(),
      email: draft.email.trim(),
      organization: draft.organization.trim(),
      role: draft.role as EnquiryRole,
      message: draft.message.trim() || undefined,
      idempotencyKey,
      hp,
    });
    if (res.status === "success" && res.data) {
      setPhase({ kind: "received", reference: res.data.reference ?? null, duplicate: res.data.duplicate === true });
      if (kind === "discovery") track({ name: "form_submitted", pilot: "undecided" });
      return;
    }
    const code = res.error?.code;
    const details = res.error?.details ?? {};
    const retryAfter = Number(details.retryAfterSeconds);
    if (code === "RATE_LIMITED" && Number.isFinite(retryAfter) && retryAfter > 0) {
      setPhase({ kind: "rateLimited", seconds: Math.ceil(retryAfter) });
      return;
    }
    if (code === "COMMS_UNCONFIGURED" || code === "COMMS_UNREACHABLE") {
      setPhase({ kind: "unavailable" });
      return;
    }
    if (code === "ENQUIRY_CONFLICT") {
      // C12 wire contract: the key already holds a DIFFERENT request. The
      // correction path is a fresh key — the draft stays and the existing
      // retry lands it as a new request. (Dedicated copy state: D01.)
      setIdempotencyKey(mintIdempotencyKey());
      setPhase({ kind: "failed" });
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

  const reset = () => {
    setDraft(EMPTY);
    setErrors({});
    setHp("");
    setPhase({ kind: "idle" });
    setIdempotencyKey(mintIdempotencyKey());
    started.current = false;
  };

  const describedBy = (field: Field) => (errors[field] ? `intake-${field}-error` : undefined);

  if (phase.kind === "received") {
    const duplicate = phase.duplicate;
    return (
      <div
        role="status"
        data-testid="intake-received"
        data-kind={kind}
        data-duplicate={duplicate ? "true" : "false"}
        className={`rounded-card border p-6 shadow-card ${
          duplicate ? "border-violet-200 bg-violet-50" : "border-emerald-200 bg-emerald-50"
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
            <h3 className="font-heading text-[20px] font-bold text-ink">
              {duplicate ? t("duplicate.title") : t("received.title")}
            </h3>
            <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">
              {duplicate ? t("duplicate.body") : t("received.body")}
            </p>
            {phase.reference ? (
              <p
                data-testid="intake-reference"
                className="mt-3 inline-flex items-center gap-2 rounded-input border border-subtle bg-card px-3 py-2 font-mono text-[13px] text-ink"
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
        <p className="mt-5 flex items-start gap-2 font-body text-[13px] text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("noLearnerRecords")}
        </p>
      </div>
    );
  }

  return (
    <div data-testid="intake-form" data-kind={kind} data-phase={phase.kind} className="rounded-card border border-subtle bg-card p-6 shadow-card">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        noValidate
        aria-busy={sending}
        className="flex flex-col gap-4"
      >
        <div>
          <label htmlFor="intake-name" className={LABEL}>{t("fields.name")}</label>
          <input
            id="intake-name"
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
            <RetryButton label={t("failed.retry")} onClick={submit} />
          </StateBanner>
        ) : null}
        {phase.kind === "rateLimited" ? (
          <StateBanner state="rateLimited" tone="amber" icon={<Clock className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />} title={t("rateLimited.title")} body={t("rateLimited.body", { seconds: phase.seconds })}>
            <RetryButton label={t("failed.retry")} onClick={submit} />
          </StateBanner>
        ) : null}
        {phase.kind === "unavailable" ? (
          <StateBanner state="unavailable" tone="amber" icon={<Mail className="mt-0.5 size-[18px] shrink-0 text-amber-700" aria-hidden />} title={t("unavailable.title")} body={t("unavailable.body")}>
            <p className="font-body text-[13px] text-ink">
              {t("unavailable.emailFallback")}{" "}
              <a
                data-testid="intake-email-fallback"
                href={`mailto:${fallbackEmail}?subject=${encodeURIComponent(subjectLine)}`}
                className="font-bold text-primary underline underline-offset-2 hover:text-primary-dark"
              >
                {fallbackEmail}
              </a>
            </p>
            <RetryButton label={t("failed.retry")} onClick={submit} />
          </StateBanner>
        ) : null}

        <button type="submit" disabled={sending} aria-busy={sending} className={PRIMARY}>
          {sending ? (
            <>
              <RefreshCw className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
              {t("sending")}
            </>
          ) : (
            t("submit")
          )}
        </button>
      </form>
      <p className="mt-4 flex items-start gap-2 font-body text-[13px] text-muted">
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
  children,
}: {
  state: "failed" | "rateLimited" | "unavailable";
  tone: "red" | "amber";
  icon: React.ReactNode;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  const tint = tone === "red" ? "border-red-200 bg-red-50" : "border-amber-300 bg-amber-50";
  const text = tone === "red" ? "text-red-700" : "text-amber-900";
  return (
    <div role="alert" data-testid="intake-banner" data-state={state} className={`flex items-start gap-2.5 rounded-[14px] border px-4 py-3.5 ${tint}`}>
      {icon}
      <div className={`flex min-w-0 flex-col gap-2.5 font-body text-[13px] leading-relaxed ${text}`}>
        <p>
          <b>{title}</b> {body}
        </p>
        {children}
      </div>
    </div>
  );
}

function RetryButton({ label, onClick }: { label: string; onClick: () => void | Promise<void> }) {
  return (
    <div>
      <button type="button" data-testid="intake-retry" onClick={() => void onClick()} className={SECONDARY}>
        <RefreshCw className="size-4" aria-hidden />
        {label}
      </button>
    </div>
  );
}
