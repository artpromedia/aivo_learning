"use client";

/**
 * Onboarding contributor step (board 1c) — "Who should contribute?"
 *
 * Inserted between the parent-assessment submit success and the learner
 * baseline. Policy invariants (lib/onboarding/contributor-step, unit-tested):
 * the default is NOTHING extra required ("just you is enough"), suggestion
 * cards and invites are NEVER pre-toggled (sole exception: the guardian role
 * card pre-toggles required), and continue is always enabled —
 * skipping is identical to selecting nothing. Every invite/require pair goes
 * through the composed saga endpoint (POST .../baseline-contributors) with
 * honest partial-failure surfacing; navigation to the next station (the
 * official-record step, which then owns the baseline hand-off) only happens
 * after every requested send is confirmed or explicitly abandoned.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, GraduationCap, HeartHandshake, Brain, Loader2, UserPlus, Users, type LucideIcon } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import {
  CONTRIBUTOR_ROLES,
  PARENT_RELATIONSHIPS,
  THERAPIST_DISCIPLINES,
  buildSagaPayload,
  emptyInviteForm,
  isValidInviteEmail,
  suggestionFromMember,
  type ContributorInviteForm,
  type ContributorSuggestion,
} from "@/lib/onboarding/contributor-step";
import { officialRecordStationUrl } from "@/lib/onboarding/official-record-station";
import { journeyRoleFor } from "@/lib/journey/roles";
import { RoleBadge } from "@/components/journey";
import { ContributorStatusPills } from "@/components/brain/state-kit";
import { mapContributorRow } from "@/lib/journey/contributor-row";

const ROLE_ICONS: Record<string, LucideIcon> = { parent: Users, teacher: GraduationCap, caregiver: HeartHandshake, therapist: Brain };

/** Guardian relationship sub-type → message key (snake_case never interpolates into catalog keys). */
const RELATIONSHIP_KEY: Record<string, string> = {
  parent: "relationshipParent",
  legal_guardian: "relationshipLegalGuardian",
  step_parent: "relationshipStepParent",
  grandparent: "relationshipGrandparent",
};

type SendState = { kind: "idle" } | { kind: "sending" } | { kind: "sent"; text: string } | { kind: "error"; text: string };

export default function ContributorsStepPage() {
  const t = useTranslations("parent.careTeam.step");
  const tr = useTranslations("team.roles");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") || "your child";

  const team = useResult(
    () => (learnerId ? api.listTeamMembers(learnerId) : Promise.resolve({ status: "success" as const, data: [] })),
    [learnerId],
  );

  const [suggestions, setSuggestions] = React.useState<ContributorSuggestion[]>([]);
  React.useEffect(() => {
    if (team.status !== "success") return;
    const cards = (team.data ?? [])
      .filter((m) => (m.status === "accepted" || m.status === "contributed") && m.email)
      .map((m) => suggestionFromMember(m))
      .filter((s): s is ContributorSuggestion => s !== null);
    setSuggestions(cards);
  }, [team.status, team.data]);

  const [form, setForm] = React.useState<ContributorInviteForm>(emptyInviteForm());
  const [invite, setInvite] = React.useState<SendState>({ kind: "idle" });
  const [continueState, setContinueState] = React.useState<SendState>({ kind: "idle" });
  const [navigating, setNavigating] = React.useState(false);

  const sending = invite.kind === "sending" || continueState.kind === "sending" || navigating;

  // Next station in the onboarding order: the official-record step (which
  // owns the topology-aware baseline hand-off on ITS continue/skip).
  const goToNextStation = React.useCallback(async () => {
    setNavigating(true);
    router.push(officialRecordStationUrl(learnerId, name));
  }, [router, learnerId, name]);

  /** Send the new-invite form through the saga; success clears the form. */
  const sendInvite = async () => {
    if (sending) return;
    const email = form.email.trim();
    if (!isValidInviteEmail(email)) {
      setInvite({ kind: "error", text: t("emailInvalid") });
      return;
    }
    setInvite({ kind: "sending" });
    const res = await api.inviteBaselineContributor(learnerId, buildSagaPayload(form));
    if (res.status !== "success" || !res.data) {
      setInvite({ kind: "error", text: t("inviteFailed") });
      return;
    }
    if (res.data.partial) {
      // One saga leg failed — honest partial state; a retry with the same
      // content completes idempotently without duplicating.
      setInvite({ kind: "error", text: t("invitePartial") });
      return;
    }
    setInvite({ kind: "sent", text: form.required ? t("invitedRequired", { email }) : t("invited", { email }) });
    setForm(emptyInviteForm(form.role));
  };

  /** Continue: send every SELECTED suggestion through the saga, then route. */
  const onContinue = async () => {
    if (sending) return;
    // A half-typed email is never silently dropped.
    if (form.email.trim().length > 0) {
      setInvite({ kind: "error", text: t("continueBlocked") });
      return;
    }
    const selected = suggestions.filter((s) => s.selected && s.email);
    if (selected.length > 0) {
      setContinueState({ kind: "sending" });
      for (const s of selected) {
        const res = await api.inviteBaselineContributor(
          learnerId,
          buildSagaPayload({ role: s.role, email: s.email!, required: s.required, dueAt: s.dueAt }),
        );
        if (res.status !== "success" || !res.data || res.data.partial) {
          setContinueState({ kind: "error", text: res.data?.partial ? t("invitePartial") : t("inviteFailed") });
          return;
        }
        setSuggestions((cur) => cur.map((x) => (x.memberId === s.memberId ? { ...x, selected: false } : x)));
      }
      setContinueState({ kind: "idle" });
    }
    await goToNextStation();
  };

  // No learner in the URL — nothing to configure; hand off to the parent home.
  React.useEffect(() => {
    if (!learnerId) router.replace("/parent/home");
  }, [learnerId, router]);
  if (!learnerId) return null;

  return (
    <div className="theme-cool font-rounded min-h-screen bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] px-4 py-10 text-ink sm:px-6">
      <div className="mx-auto w-full max-w-[680px]">
        <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{t("subtitle", { name })}</p>

        {/* Teaching empty state — the DEFAULT: nothing extra required. */}
        <div className="mt-5 flex items-start gap-3 rounded-[18px] border border-emerald-200 bg-emerald-50 p-5">
          <Check className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden />
          <div>
            <div className="font-heading text-[15.5px] font-bold text-emerald-900">{t("justYouTitle")}</div>
            <p className="mt-0.5 text-[13.5px] leading-relaxed text-emerald-800">{t("justYouBody", { name })}</p>
          </div>
        </div>

        {/* Suggestion cards: existing accepted members — never pre-toggled. */}
        {suggestions.length > 0 && (
          <section className="mt-7" aria-label={t("suggestionsTitle", { name })}>
            <h2 className="font-heading text-[17px] font-bold text-ink">{t("suggestionsTitle", { name })}</h2>
            <div className="mt-3 space-y-2.5">
              {suggestions.map((s) => {
                const Icon = ROLE_ICONS[s.role] ?? UserPlus;
                return (
                  <div key={s.memberId} className="rounded-[16px] border border-default bg-card p-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary/10 text-primary">
                        <Icon className="size-[18px]" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-extrabold text-ink">{s.name}</span>
                          {/* Canonical role identity — a guardian is ⬤ Guardian
                              here exactly as on the setup home and on native. */}
                          {journeyRoleFor(s.role) ? <RoleBadge role={journeyRoleFor(s.role)!} /> : null}
                        </div>
                        {s.email ? <div className="text-[12px] text-muted-faint">{s.email}</div> : null}
                        {/* R3: access + submission + the policy being set —
                            separate pills, never one blended status. */}
                        <div className="mt-1.5">
                          <ContributorStatusPills
                            row={mapContributorRow({
                              inviteStatus: "accepted",
                              required: s.required ? "required" : "optional",
                            })}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-pressed={s.selected}
                        disabled={sending}
                        onClick={() =>
                          setSuggestions((cur) =>
                            cur.map((x) => (x.memberId === s.memberId ? { ...x, selected: !x.selected, required: x.selected ? false : x.required } : x)),
                          )
                        }
                        className={cn(
                          "rounded-[10px] border px-3 py-2 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          s.selected
                            ? "border-primary bg-primary/10 text-primary-dark"
                            : "border-subtle bg-card text-muted-strong hover:bg-surface",
                        )}
                      >
                        {s.selected ? t("suggestionAdded") : t("suggestionAdd")}
                      </button>
                    </div>
                    {s.selected && (
                      <div className="mt-3 border-t border-default pt-3">
                        <RequiredToggle
                          checked={s.required}
                          disabled={sending}
                          name={name}
                          onChange={(v) =>
                            setSuggestions((cur) => cur.map((x) => (x.memberId === s.memberId ? { ...x, required: v } : x)))
                          }
                        />
                        <DueDateField
                          value={s.dueAt}
                          disabled={sending}
                          onChange={(v) =>
                            setSuggestions((cur) => cur.map((x) => (x.memberId === s.memberId ? { ...x, dueAt: v } : x)))
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Invite someone new */}
        <section className="mt-7 rounded-[20px] border border-default bg-card p-5" aria-label={t("inviteTitle")}>
          <h2 className="font-heading text-[17px] font-bold text-ink">{t("inviteTitle")}</h2>

          <div className="mb-2 mt-3.5 text-[13px] font-extrabold text-ink-2">{t("roleLabel")}</div>
          <div role="radiogroup" className="grid gap-2.5 sm:grid-cols-2">
            {CONTRIBUTOR_ROLES.map((r) => {
              const Icon = ROLE_ICONS[r] ?? UserPlus;
              const on = form.role === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={sending}
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      role: r,
                      discipline: r === "therapist" ? f.discipline : null,
                      relationship: r === "parent" ? f.relationship : null,
                      // Each role card re-derives its default: only a guardian
                      // is pre-toggled to required (design exception).
                      required: r === "parent",
                    }))
                  }
                  className={cn(
                    "flex items-center gap-2.5 rounded-[14px] border-[1.5px] p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    on ? "border-primary bg-primary/5" : "border-default bg-card hover:bg-surface",
                  )}
                >
                  <Icon className="size-[18px] shrink-0 text-primary" aria-hidden />
                  <span className="text-[13.5px] font-extrabold text-ink">{r === "parent" ? t("roleParent") : tr(r)}</span>
                  {/* The role chip is the identity system, not decoration: it is
                      what keeps "other parent or guardian" visibly a guardian. */}
                  {journeyRoleFor(r) ? <RoleBadge role={journeyRoleFor(r)!} compact className="ms-auto" /> : null}
                </button>
              );
            })}
          </div>

          {form.role === "parent" && (
            <div className="mt-3">
              <div className="text-[12.5px] font-extrabold text-primary-dark">{t("parentAccess")}</div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{t("parentDistinct")}</p>
              <div className="mb-1.5 mt-3 text-[13px] font-extrabold text-ink-2">{t("relationshipLabel")}</div>
              <div className="flex flex-wrap gap-2">
                {PARENT_RELATIONSHIPS.map((rel) => (
                  <button
                    key={rel}
                    type="button"
                    aria-pressed={form.relationship === rel}
                    disabled={sending}
                    onClick={() => setForm((f) => ({ ...f, relationship: f.relationship === rel ? null : rel }))}
                    className={cn(
                      "rounded-pill border px-3 py-1.5 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      form.relationship === rel ? "border-primary bg-primary/10 text-primary-dark" : "border-subtle bg-card text-muted-strong",
                    )}
                  >
                    {t(RELATIONSHIP_KEY[rel])}
                  </button>
                ))}
              </div>
            </div>
          )}

          {form.role === "therapist" && (
            <div className="mt-3">
              <div className="mb-1.5 text-[13px] font-extrabold text-ink-2">{t("disciplineLabel")}</div>
              <div className="flex flex-wrap gap-2">
                {THERAPIST_DISCIPLINES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={form.discipline === d}
                    disabled={sending}
                    onClick={() => setForm((f) => ({ ...f, discipline: f.discipline === d ? null : d }))}
                    className={cn(
                      "rounded-pill border px-3 py-1.5 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      form.discipline === d ? "border-primary bg-primary/10 text-primary-dark" : "border-subtle bg-card text-muted-strong",
                    )}
                  >
                    {t(`discipline${d.charAt(0).toUpperCase()}${d.slice(1)}`)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="mt-3.5 block">
            <span className="text-[13px] font-extrabold text-ink-2">{t("emailLabel")}</span>
            <input
              type="email"
              value={form.email}
              disabled={sending}
              onChange={(e) => {
                setInvite({ kind: "idle" });
                setForm((f) => ({ ...f, email: e.target.value }));
              }}
              className="mt-1.5 h-12 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </label>

          <div className="mt-3.5">
            <RequiredToggle
              checked={form.required}
              disabled={sending}
              name={name}
              onChange={(v) => setForm((f) => ({ ...f, required: v }))}
            />
            {form.role === "parent" && form.required && (
              <p className="mt-1.5 rounded-[10px] bg-primary/5 px-3 py-2 text-[12px] font-semibold text-primary-dark">
                {t("parentRequiredConsequence", { name })}
              </p>
            )}
            <DueDateField value={form.dueAt} disabled={sending} onChange={(v) => setForm((f) => ({ ...f, dueAt: v }))} />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={sending || form.email.trim().length === 0}
              onClick={() => void sendInvite()}
              className="inline-flex items-center gap-2 rounded-[12px] bg-gradient-primary px-4 py-2.5 font-heading text-[13.5px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {invite.kind === "sending" ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden /> {t("sending")}
                </>
              ) : (
                <>
                  <UserPlus className="size-4" aria-hidden /> {t("sendInvite")}
                </>
              )}
            </button>
            {invite.kind === "sent" && (
              <span role="status" className="inline-flex items-center gap-1.5 text-[13px] font-bold text-emerald-700">
                <Check className="size-4" aria-hidden /> {invite.text}
              </span>
            )}
            {invite.kind === "error" && (
              <span role="alert" className="text-[13px] font-bold text-red-700">
                {invite.text}
              </span>
            )}
          </div>
        </section>

        {continueState.kind === "error" && (
          <p role="alert" className="mt-4 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-bold text-red-700">
            {continueState.text}
          </p>
        )}

        <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            disabled={sending}
            onClick={() => void goToNextStation()}
            className="rounded-[14px] px-5 py-3 text-[14px] font-bold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("skip")}
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => void onContinue()}
            className="inline-flex items-center justify-center gap-2 rounded-[14px] bg-gradient-primary px-6 py-3.5 font-heading text-[15px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {continueState.kind === "sending" || navigating ? (
              <Loader2 className="size-[18px] animate-spin" aria-hidden />
            ) : (
              <>
                {t("continue")} <ArrowRight className="size-[18px]" aria-hidden />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function RequiredToggle({
  checked,
  disabled,
  name,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  name: string;
  onChange: (v: boolean) => void;
}) {
  const t = useTranslations("parent.careTeam.step");
  return (
    <div>
      <label className="flex cursor-pointer items-center gap-2.5">
        <span className="text-[13px] font-bold text-ink">{t("requiredToggle")}</span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={cn(
            "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
            checked ? "bg-primary" : "bg-slate-300",
          )}
        >
          <span
            aria-hidden
            className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "start-[22px]" : "start-0.5")}
          />
        </button>
      </label>
      <p className="mt-1 text-[12px] text-muted">{t("requiredNote", { name })}</p>
    </div>
  );
}

function DueDateField({
  value,
  disabled,
  onChange,
}: {
  value: string | null;
  disabled: boolean;
  onChange: (v: string | null) => void;
}) {
  const t = useTranslations("parent.careTeam.step");
  return (
    <label className="mt-2.5 block">
      <span className="text-[12.5px] font-extrabold text-ink-2">{t("dueLabel")}</span>
      <input
        type="date"
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || null)}
        className="mt-1 block h-10 rounded-xl border border-subtle bg-card px-3 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
    </label>
  );
}
