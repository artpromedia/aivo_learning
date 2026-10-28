"use client";

/**
 * ParentIepReview — the parent-mode Living IEP surface (ADR 0010,
 * AivoIEPParentReview.dc.html). Plain language throughout: worded
 * sufficiency, complete sentences, statuses as glyph + text (never color
 * alone). AI drafts, humans decide — the parent's consent + version-bound
 * signature are recorded through the server-enforced decision/signature
 * APIs; controls the parent cannot execute are absent from the DOM.
 * Internal team notes are never rendered in this mode.
 */

import * as React from "react";
import Link from "next/link";
import {
  Check, CheckCircle2, Circle, Download, FileText, PenLine, MessageSquarePlus,
  ShieldCheck, Sparkles, Bell, XCircle, MinusCircle, AlertTriangle, Type,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { apiUrl } from "@/lib/api/wire/base";
import type { IEPSigner } from "@/lib/contracts/types";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Card } from "@/components/primitives/Card";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/* ── lifecycle → the 4-step "where we are" tracker ───────────────────────── */

const STEPS = ["Gathering evidence", "AIVO drafted", "Team review", "Signed & active"] as const;

const STEP_FOR_STATE: Record<string, number> = {
  evidence_collecting: 0, ready_for_generation: 0,
  generating: 1, generation_failed: 1, draft: 1,
  team_review: 2, changes_requested: 2, approval_pending: 2, signature_pending: 2,
  amendment_proposed: 2, amendment_review: 2,
  approved: 3, active: 3, superseded: 3, archived: 3,
};

const STAGE_NOTE: Record<string, string> = {
  evidence_collecting: "Right now the team is gathering evidence — assessments, observations, and progress data. AIVO drafts nothing until the evidence is complete.",
  ready_for_generation: "The evidence is complete. AIVO will draft a plan from it next — a human team reviews everything before anything is decided.",
  generating: "AIVO is drafting the plan from the collected evidence right now. The draft goes to the human team for review — nothing is final without you.",
  generation_failed: "AIVO's draft hit a snag and the team has been notified. No data was lost, and nothing was decided without you.",
  draft: "AIVO has written a draft from the evidence. The team reviews and edits it next — nothing is final without you.",
  team_review: "The team is reading and discussing the draft right now. You can read along and request changes at any time.",
  changes_requested: "Someone on the team asked for a change, so the plan is being revised. It cannot move forward until every request is resolved.",
  approval_pending: "The team has reviewed the plan. It is now waiting on approvals and your consent — only you can give consent, and you can take your time.",
  signature_pending: "It's your turn. Read the plan, then give or decline consent and sign when you're ready. Signing is voluntary — you can request changes instead.",
  approved: "Every approval, consent, and signature is in. The plan becomes active next, and you'll see progress here as it happens.",
  active: "This plan is active. AIVO keeps watching progress and may suggest updates — every suggestion comes to the team and to you before anything changes.",
  amendment_proposed: "An update to the active plan has been proposed. It follows the same path as the original: team review, your consent where required, then signatures.",
  amendment_review: "The team is reviewing a proposed update to the active plan. Nothing changes until the review, consent, and signature steps are complete.",
  superseded: "A newer signed plan has replaced this one. The full history is preserved below.",
  archived: "This plan is archived. The full history is preserved below.",
};

/** States where the consent + signature section is the parent's next action. */
const AWAITING_PARENT = new Set(["approval_pending", "signature_pending"]);

const SIGN_AFFIRMATIONS = [
  "I consent to the services and supports described in this IEP.",
  "I understand I can withdraw consent in writing at any time.",
  "I received prior written notice and a copy of my parent rights.",
];

/** Plain-language section choices for "Request a change" (sectionKey = server vocabulary). */
const CHANGE_SECTIONS: Array<{ key: string; label: string }> = [
  { key: "goals", label: "A goal" },
  { key: "accommodations", label: "Supports (accommodations)" },
  { key: "services", label: "Services" },
  { key: "plaafp", label: "What the plan says about my child" },
  { key: "meetings", label: "Meetings" },
  { key: "overview", label: "Something else" },
];

const COMMENT_STATUS: Record<string, { glyph: string; label: string; cls: string }> = {
  open: { glyph: "✋", label: "Open — blocks activation until resolved", cls: "bg-amber-50 text-amber-800" },
  resolved: { glyph: "✓", label: "Resolved", cls: "bg-emerald-50 text-emerald-700" },
  accepted: { glyph: "✓", label: "Accepted", cls: "bg-emerald-50 text-emerald-700" },
  rejected: { glyph: "✕", label: "Not adopted", cls: "bg-rose-50 text-rose-700" },
  withdrawn: { glyph: "–", label: "Withdrawn", cls: "bg-slate-100 text-slate-600" },
};

/** Friendly text for the known server error codes this surface can hit. */
function friendlyError(message: string | undefined): string {
  const code = (message ?? "").split(":")[0].trim();
  switch (code) {
    case "signature_must_be_own":
      return "That signature line belongs to another team member — you can only sign your own line.";
    case "no_version_to_sign":
      return "There is no finished version to sign yet. You'll be notified when it's ready.";
    case "not_team_member":
      return "You're not on this IEP team yet. Ask the case manager to check the team roster.";
    case "no_consent_authority":
      return "Only the parent of record can give consent for this plan.";
    case "version_not_found":
      return "This plan changed since the page loaded. Reload and try again.";
    default:
      return message || "That didn't go through. Try again.";
  }
}

/* ── root component ──────────────────────────────────────────────────────── */

export function ParentIepReview({ learnerId, userId }: { learnerId: string; userId: string }) {
  const living = useResult(() => api.getLivingIep(learnerId), [learnerId]);
  const team = useResult(() => api.getIepTeam(learnerId), [learnerId]);
  const versions = useResult(() => api.listIepVersions(learnerId), [learnerId]);
  const comments = useResult(() => api.listIepComments(learnerId), [learnerId]);
  const recs = useResult(() => api.listIepRecommendations({ learnerId }), [learnerId]);
  const notifs = useResult(() => api.listIepNotifications(), [learnerId]);
  const [largeText, setLargeText] = React.useState(false);
  // aria-live announcer for async results (consent, sign, requests, decisions).
  const [announce, setAnnounce] = React.useState("");

  if (living.status === "loading" || team.status === "loading") return <Loading />;
  if (living.status === "error") return <ErrorState onRetry={living.reload} />;
  if (!living.data) {
    return (
      <EmptyState
        title="No IEP yet"
        body="When an IEP is started for your child, you'll see it here explained in plain language — and nothing in it becomes final without you."
        illustration="coach"
      />
    );
  }

  const iep = living.data;
  const firstName = iep.learnerName.split(" ")[0] || iep.learnerName;
  const lifecycleState = team.data?.lifecycleState ?? "";
  const currentVersionId = team.data?.currentVersionId || "";
  const approval = team.data?.approval ?? null;
  const me = approval?.members.find((m) => m.personId === userId && m.active) ?? null;
  const step = STEP_FOR_STATE[lifecycleState] ?? 0;
  const stageNote = STAGE_NOTE[lifecycleState] ?? "The team keeps this plan current — you'll always see where it stands here.";
  const awaiting = AWAITING_PARENT.has(lifecycleState);

  const myRequests = (comments.data ?? []).filter((c) => c.authorId === userId && c.kind === "change_request");
  const consentRecs = (recs.data ?? []).filter((r) => r.status === "open" && r.requires?.consent);

  const reloadDecisionState = () => {
    team.reload();
    living.reload();
    versions.reload();
  };

  return (
    <div className="space-y-4" style={{ fontSize: largeText ? "17.7px" : "15px" }}>
      <span aria-live="polite" role="status" className="sr-only">{announce}</span>

      {/* ── hero: where we are ── */}
      <div className="rounded-[22px] bg-gradient-to-r from-violet-900 to-[#312E81] p-6 text-white">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-[240px] flex-1">
            {/* globals.css base h1–h5 rule sets color: var(--fg-1) — on this dark
                gradient the heading must opt into white explicitly, inheritance
                from the panel's text-white is not enough */}
            <h2 className="font-heading text-[1.55em] font-semibold text-white">{firstName}&rsquo;s IEP — explained simply</h2>
            <p className="mt-1 max-w-[520px] text-[0.93em] leading-relaxed text-violet-300">
              Everything here comes from evidence about {firstName}. AIVO drafts — the team and you decide. Nothing is final without you.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLargeText((v) => !v)}
            aria-pressed={largeText}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border-[1.5px] border-white/25 bg-white/10 px-3.5 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white"
          >
            <Type className="size-4" aria-hidden /> Larger text
          </button>
        </div>
        <div className="mt-4 rounded-[16px] border-[1.5px] border-white/20 bg-white/10 p-4">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-violet-300">Where we are</div>
          <ol className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2">
            {STEPS.map((label, i) => (
              <li key={label} className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid size-[28px] shrink-0 place-items-center rounded-full text-[12px] font-extrabold",
                    i < step && "bg-emerald-500 text-white",
                    i === step && "bg-white text-violet-800",
                    i > step && "border-[1.5px] border-white/30 bg-white/10 text-violet-300",
                  )}
                  aria-hidden
                >
                  {i < step ? "✓" : i + 1}
                </span>
                <span className={cn("text-[0.85em] font-bold", i === step ? "text-white" : "text-violet-300")}>
                  {label}
                  {i === step && <span className="sr-only"> (current step)</span>}
                </span>
                {i < STEPS.length - 1 && <span className="h-[2px] w-3.5 bg-white/25" aria-hidden />}
              </li>
            ))}
          </ol>
          <div className="mt-2 text-[0.85em] font-extrabold text-white">
            Step {step + 1} of {STEPS.length} — {STEPS[step]}
          </div>
        </div>
      </div>

      {/* ── stage note ── */}
      <Card padding="sm" className="flex items-start gap-3 rounded-[18px]">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-primary/10">
          <Sparkles className="size-[18px] text-primary" aria-hidden />
        </span>
        <p className="text-[0.95em] leading-[1.65] text-ink-2">{stageNote}</p>
      </Card>

      {consentRecs.length > 0 && (
        <section aria-label="Suggestions that need your decision" className="space-y-3">
          {consentRecs.map((r) => (
            <RecommendationConsentCard key={r.id} rec={r} onDecided={(msg) => { setAnnounce(msg); recs.reload(); reloadDecisionState(); }} />
          ))}
        </section>
      )}

      {awaiting && me && currentVersionId && (
        <DecisionSection
          learnerId={learnerId}
          versionId={currentVersionId}
          me={me}
          signers={iep.signers}
          firstName={firstName}
          onChanged={(msg) => { setAnnounce(msg); reloadDecisionState(); }}
        />
      )}

      {/* ── what this plan says ── */}
      <Card className="rounded-[22px]">
        <h3 className="font-heading text-[1.3em] font-semibold text-ink">What this plan says</h3>
        <p className="mt-1 text-[0.93em] leading-relaxed text-muted">
          Each goal says where {firstName} is starting from, where the plan aims, how it&rsquo;s measured, and how often you&rsquo;ll hear how it&rsquo;s going.
        </p>
        {iep.goals.length === 0 ? (
          <p className="mt-3 text-[0.93em] text-muted">No goals are written yet. They&rsquo;ll appear here as soon as the draft has them.</p>
        ) : (
          <div className="mt-3.5 flex flex-col gap-2.5">
            {iep.goals.map((g) => (
              <div key={g.id} className="rounded-[16px] border-[1.5px] border-[#EDE9F7] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{g.domain}</span>
                  {g.standard && <span className="rounded-pill bg-primary/10 px-2.5 py-0.5 text-[0.75em] font-extrabold text-primary-dark">{g.standard}</span>}
                </div>
                <p className="mt-1.5 leading-[1.65] text-ink-2">{g.text}</p>
                <p className="mt-2 text-[0.93em] leading-[1.6] text-muted">
                  Starting point: <strong className="text-ink-2">{g.baseline || "not recorded yet"}</strong>. Goal: <strong className="text-ink-2">{g.target || "not recorded yet"}</strong>.
                </p>
                <p className="mt-1 inline-block rounded-[10px] bg-[#E6F7F4] px-3 py-1.5 text-[0.87em] font-extrabold text-[#0D7E72]">
                  Measured by {g.measure || "the team's progress checks"}{g.probes ? ` — checked ${g.probes.toLowerCase()}` : ""}. You&rsquo;ll see the results here.
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ── supports ── */}
      <Card className="rounded-[22px]">
        <h3 className="font-heading text-[1.3em] font-semibold text-ink">Supports {firstName} gets</h3>
        <p className="mt-1 text-[0.93em] leading-relaxed text-muted">
          These change <em>how</em> {firstName} learns — not what {firstName} is expected to learn.
        </p>
        {iep.accommodations.length === 0 ? (
          <p className="mt-3 text-[0.93em] text-muted">No supports are listed yet.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {iep.accommodations.map((a) => (
              <li key={a.id} className="flex items-start gap-2.5 rounded-[14px] bg-surface px-3.5 py-3">
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                <span className="leading-[1.6] text-ink-2">
                  <strong className="text-ink">{a.name}</strong>
                  {a.detail ? ` — ${a.detail}` : ""}
                  {!a.enabled && <span className="ml-1.5 text-[0.85em] font-extrabold text-muted">(currently paused)</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ── services ── */}
      <Card className="rounded-[22px]">
        <h3 className="font-heading text-[1.3em] font-semibold text-ink">Services</h3>
        <p className="mt-1 text-[0.93em] leading-relaxed text-muted">
          The dedicated help {firstName} receives, who provides it, and how often.
        </p>
        {iep.services.length === 0 ? (
          <p className="mt-3 text-[0.93em] text-muted">No services are listed yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left">
              <thead>
                <tr className="text-[0.8em] font-extrabold uppercase tracking-[0.04em] text-muted">
                  <th scope="col" className="pb-2 pr-3">Service</th>
                  <th scope="col" className="pb-2 pr-3">How often</th>
                  <th scope="col" className="pb-2 pr-3">Where</th>
                  <th scope="col" className="pb-2">Provided by</th>
                </tr>
              </thead>
              <tbody className="text-[0.95em] text-ink-2">
                {iep.services.map((sv) => (
                  <tr key={sv.id} className="border-t border-subtle">
                    <td className="py-2.5 pr-3 font-bold text-ink">{sv.name}</td>
                    <td className="py-2.5 pr-3">{sv.freq}</td>
                    <td className="py-2.5 pr-3">{sv.setting}</td>
                    <td className="py-2.5">{sv.provider}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ── meetings ── */}
      <Card className="rounded-[22px]">
        <h3 className="font-heading text-[1.3em] font-semibold text-ink">Meetings</h3>
        {iep.meetings.length === 0 ? (
          <p className="mt-3 text-[0.93em] text-muted">No meetings are scheduled yet. You&rsquo;ll be invited to every one.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {iep.meetings.map((m) => (
              <li key={m.id} className="flex items-center gap-3.5 rounded-[14px] border border-subtle px-3.5 py-3">
                <span className="grid w-[52px] shrink-0 place-items-center rounded-[10px] bg-primary/10 py-1.5 text-center">
                  <span className="text-[0.7em] font-extrabold text-primary-dark">{m.mon}</span>
                  <span className="font-heading text-[1.15em] font-bold text-primary-dark">{m.day}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-ink">{m.title}</span>
                  <span className="block text-[0.87em] text-muted">{m.detail}</span>
                </span>
                <span className={cn(
                  "rounded-pill px-2.5 py-1 text-[0.75em] font-extrabold",
                  m.tagKind === "upcoming" ? "bg-sky-50 text-sky-700" : m.tagKind === "complete" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600",
                )}>
                  {m.tagKind === "upcoming" ? "◔ " : m.tagKind === "complete" ? "✓ " : "▣ "}{m.tag}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {currentVersionId && (
        <RequestChangeSection
          learnerId={learnerId}
          versionId={currentVersionId}
          myRequests={myRequests}
          onSent={(msg) => { setAnnounce(msg); comments.reload(); }}
        />
      )}

      <VersionHistorySection learnerId={learnerId} versions={versions.data ?? []} onAnnounce={setAnnounce} />

      <UpdatesFeed learnerId={learnerId} notifications={notifs.data ?? []} />

      <div className="pb-2 text-center">
        <Link href={`/learners/${learnerId}/iep`} className="text-[0.93em] font-extrabold text-primary underline underline-offset-2 hover:text-primary-dark">
          See the full document →
        </Link>
      </div>
    </div>
  );
}

/* ── consent + signature (rendered only while the profile awaits it) ─────── */

function DecisionSection({
  learnerId, versionId, me, signers, firstName, onChanged,
}: {
  learnerId: string;
  versionId: string;
  me: api.IepTeamMemberState;
  signers: IEPSigner[];
  firstName: string;
  onChanged: (announcement: string) => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [declineOpen, setDeclineOpen] = React.useState(false);
  const [declineReason, setDeclineReason] = React.useState("");
  const [signFor, setSignFor] = React.useState<IEPSigner | null>(null);

  // Prefer hiding foreign signature rows: the parent's own rows are the ones
  // whose roster name matches their team-member row (both come from the same
  // people directory). When no row matches AND this parent carries a signature
  // duty, fall back to rendering Sign on every unsigned row and let the
  // server's own-row check (signature_must_be_own) answer.
  const ownRow = (sg: IEPSigner) => sg.name === me.name;
  const canIdentifyOwn = signers.some(ownRow);
  const fallbackSignAll = !canIdentifyOwn && me.signatureRequired && !me.signed;

  const decideConsent = async (decision: "consented" | "consent_declined", reason?: string) => {
    setBusy(true);
    setError("");
    const res = await api.recordIepDecision(learnerId, { versionId, authority: "consent", decision, reason });
    setBusy(false);
    if (res.status === "success") {
      setDeclineOpen(false);
      setDeclineReason("");
      const msg = decision === "consented" ? "Your consent is recorded." : "Your decision not to consent is recorded, with your reason.";
      toast(msg, { tone: "success" });
      onChanged(msg);
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Card className="rounded-[22px] border-[1.5px] border-primary-light/50">
      <h3 className="font-heading text-[1.3em] font-semibold text-ink">Your decision</h3>
      <p className="mt-1 text-[0.93em] leading-[1.65] text-muted">
        Reviewing, consenting, and signing mean different things — you choose which applies, and no one can sign for you.
      </p>

      {/* consent */}
      {me.canConsent && (
        <div className="mt-4 rounded-[16px] border border-subtle bg-surface p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-[18px] text-primary" aria-hidden />
            <span className="font-bold text-ink">Consent</span>
          </div>
          <p className="mt-1.5 text-[0.93em] leading-[1.65] text-ink-2">
            Consent is your legal permission for the services in this plan. Only you — the parent — can give it, and you can
            withdraw it in writing at any time. If you don&rsquo;t agree, you can request changes or a meeting instead; {firstName}&rsquo;s
            current services continue in the meantime.
          </p>
          {me.consent === "consented" ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-[12px] bg-emerald-50 px-3.5 py-2.5 text-[0.93em] font-extrabold text-emerald-700" role="status">
              <CheckCircle2 className="size-4" aria-hidden /> You gave consent for this version.
            </p>
          ) : me.consent === "declined" ? (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-[12px] bg-rose-50 px-3.5 py-2.5 text-[0.93em] font-extrabold text-rose-700" role="status">
              <XCircle className="size-4" aria-hidden /> You declined consent for this version. The team will follow up with you.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void decideConsent("consented")}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-pill bg-gradient-primary px-6 font-heading text-[15px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <Check className="size-4" aria-hidden /> I consent
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeclineOpen(true)}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-pill border-[1.5px] border-rose-200 bg-card px-5 text-[14px] font-extrabold text-rose-700 hover:bg-rose-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
              >
                <XCircle className="size-4" aria-hidden /> I do not consent
              </button>
            </div>
          )}
        </div>
      )}

      {/* signatures */}
      <div className="mt-4 rounded-[16px] border border-subtle bg-surface p-4">
        <div className="flex items-center gap-2">
          <PenLine className="size-[18px] text-primary" aria-hidden />
          <span className="font-bold text-ink">Signatures</span>
        </div>
        <p className="mt-1.5 text-[0.93em] leading-[1.65] text-ink-2">
          A signature is the formal record of your decision, stored with the exact version you signed. If the plan changes,
          open signatures are voided and everyone signs the new version.
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {signers.map((sg) => {
            const mine = canIdentifyOwn ? ownRow(sg) : fallbackSignAll;
            return (
              <li key={sg.id} className="flex flex-wrap items-center gap-3 rounded-[13px] border border-subtle bg-card px-3.5 py-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white" style={{ background: sg.avatarColor }} aria-hidden>
                  {sg.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-ink">{sg.name}{ownRow(sg) ? " (you)" : ""}</span>
                  <span className="block text-[0.85em] text-muted">{sg.role}</span>
                </span>
                {sg.signed ? (
                  <span className="inline-flex items-center gap-1 rounded-pill bg-emerald-50 px-2.5 py-1 text-[0.8em] font-extrabold text-emerald-700">
                    ✍️ Signed{sg.date ? ` ${sg.date}` : ""}
                  </span>
                ) : mine ? (
                  <button
                    type="button"
                    onClick={() => { setError(""); setSignFor(sg); }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill bg-gradient-primary px-5 text-[13.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <PenLine className="size-4" aria-hidden /> Give consent &amp; sign
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-pill bg-slate-100 px-2.5 py-1 text-[0.8em] font-extrabold text-slate-600">
                    <Circle className="size-3" aria-hidden /> Awaiting their signature
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[0.85em] leading-[1.6] text-muted">
          Signing is voluntary. Your electronic signature is legally valid and is stored with the date, time, and the exact
          version you signed.
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-[12px] bg-rose-50 px-3.5 py-2.5 text-[0.93em] font-bold text-rose-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}

      {/* decline-consent reason dialog */}
      <Modal
        open={declineOpen}
        onClose={() => setDeclineOpen(false)}
        title="Tell the team why"
        description="Your reason goes to the whole team with your decision. Declining does not stop current services — it opens the conversation."
        footer={
          <>
            <button type="button" onClick={() => setDeclineOpen(false)} className="min-h-[44px] flex-1 rounded-pill border border-default bg-card px-4 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !declineReason.trim()}
              onClick={() => void decideConsent("consent_declined", declineReason.trim())}
              className="min-h-[44px] flex-1 rounded-pill bg-rose-600 px-4 text-[13px] font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
            >
              Record my decision
            </button>
          </>
        }
      >
        <textarea
          rows={4}
          value={declineReason}
          onChange={(e) => setDeclineReason(e.target.value)}
          placeholder="What in the plan doesn't work for your child?"
          aria-label="Reason you do not consent"
          className="w-full resize-y rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        {error && <p role="alert" className="mt-2 text-[13px] font-bold text-rose-700">{error}</p>}
      </Modal>

      <SignDialog
        learnerId={learnerId}
        signer={signFor}
        onClose={() => setSignFor(null)}
        onSigned={() => { setSignFor(null); onChanged("Your consent and signature are recorded."); }}
      />
    </Card>
  );
}

function SignDialog({
  learnerId, signer, onClose, onSigned,
}: {
  learnerId: string;
  signer: IEPSigner | null;
  onClose: () => void;
  onSigned: () => void;
}) {
  const { toast } = useToast();
  const [typedName, setTypedName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (signer) { setTypedName(""); setError(""); }
  }, [signer]);

  const submit = async () => {
    if (!signer || typedName.trim().length < 3) return;
    setBusy(true);
    setError("");
    const res = await api.captureIepSignature(learnerId, signer.id, typedName.trim(), SIGN_AFFIRMATIONS.join(" "));
    setBusy(false);
    if (res.status === "success") {
      toast("Thank you! Your consent and signature are recorded.", { tone: "success" });
      onSigned();
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Modal
      open={!!signer}
      onClose={onClose}
      title="Consent & signature"
      description="Read what signing means. Take your time — you can close this and decide later."
      footer={
        <>
          <button type="button" onClick={onClose} className="min-h-[44px] flex-1 rounded-pill border border-default bg-card px-4 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || typedName.trim().length < 3}
            onClick={() => void submit()}
            className="min-h-[44px] flex-1 rounded-pill bg-gradient-primary px-4 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Sign the IEP
          </button>
        </>
      }
    >
      <ul className="flex flex-col gap-2">
        {SIGN_AFFIRMATIONS.map((line) => (
          <li key={line} className="flex items-start gap-2 text-[13.5px] leading-[1.55] text-ink-2">
            <span className="font-extrabold text-emerald-600" aria-hidden>✓</span> {line}
          </li>
        ))}
      </ul>
      <label className="mt-4 block text-[12.5px] font-extrabold text-ink-2" htmlFor="parent-sign-name">
        Type your full name as your signature
      </label>
      <input
        id="parent-sign-name"
        value={typedName}
        onChange={(e) => setTypedName(e.target.value)}
        placeholder="Your full legal name"
        className="mt-1.5 w-full rounded-[12px] border border-subtle bg-surface px-3.5 py-3 font-heading text-[18px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-[12px] bg-rose-50 px-3.5 py-2.5 text-[13px] font-bold text-rose-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
      <p className="mt-3 text-[12px] leading-[1.6] text-muted">
        Your electronic signature is stored with the date, time, and the exact version you signed.
      </p>
    </Modal>
  );
}

/* ── request a change ────────────────────────────────────────────────────── */

function RequestChangeSection({
  learnerId, versionId, myRequests, onSent,
}: {
  learnerId: string;
  versionId: string;
  myRequests: api.IepComment[];
  onSent: (announcement: string) => void;
}) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [sectionKey, setSectionKey] = React.useState(CHANGE_SECTIONS[0].key);
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const send = async () => {
    if (!body.trim()) return;
    setBusy(true);
    setError("");
    const res = await api.addIepComment(learnerId, { versionId, sectionKey, kind: "change_request", body: body.trim() });
    setBusy(false);
    if (res.status === "success") {
      setOpen(false);
      setBody("");
      toast("Request sent to the team.", { tone: "success" });
      onSent("Your change request was sent to the team. The plan cannot be activated while it is unresolved.");
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Card className="rounded-[22px]">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1">
          <h3 className="font-heading text-[1.3em] font-semibold text-ink">Want something changed?</h3>
          <p className="mt-1 text-[0.93em] leading-[1.6] text-muted">
            Your request goes to the whole team and is logged. The plan cannot be activated while a request from you is unresolved.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setError(""); setOpen(true); }}
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-pill border-[1.5px] border-primary-light/60 bg-card px-5 text-[14px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <MessageSquarePlus className="size-4" aria-hidden /> Request a change
        </button>
      </div>

      {myRequests.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2" aria-label="Your requests">
          {myRequests.map((c) => {
            const st = COMMENT_STATUS[c.status] ?? COMMENT_STATUS.open;
            return (
              <li key={c.id} className="flex flex-wrap items-start gap-3 rounded-[14px] border border-subtle px-3.5 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.95em] leading-[1.55] text-ink-2">{c.body}</span>
                  <span className="mt-0.5 block text-[0.8em] text-muted">
                    About: {CHANGE_SECTIONS.find((s) => s.key === c.sectionKey)?.label ?? c.sectionKey} · {formatDate(c.createdAt)}
                  </span>
                  {c.resolutionNote && <span className="mt-1 block text-[0.87em] leading-[1.55] text-muted">Team response: {c.resolutionNote}</span>}
                </span>
                <span className={cn("rounded-pill px-2.5 py-1 text-[0.78em] font-extrabold", st.cls)}>
                  {st.glyph} {st.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Request a change"
        description="Your request goes to the whole team and is logged. This doesn't erase anything — it opens the conversation, and the plan can't be activated until it's resolved."
        footer={
          <>
            <button type="button" onClick={() => setOpen(false)} className="min-h-[44px] flex-1 rounded-pill border border-default bg-card px-4 text-[13px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !body.trim()}
              onClick={() => void send()}
              className="min-h-[44px] flex-1 rounded-pill bg-gradient-primary px-4 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Send to team
            </button>
          </>
        }
      >
        <label className="block text-[12.5px] font-extrabold text-ink-2" htmlFor="change-section">Which part?</label>
        <select
          id="change-section"
          value={sectionKey}
          onChange={(e) => setSectionKey(e.target.value)}
          className="mt-1.5 w-full rounded-[12px] border border-subtle bg-surface px-3 py-3 text-[14px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {CHANGE_SECTIONS.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        <label className="mt-3.5 block text-[12.5px] font-extrabold text-ink-2" htmlFor="change-body">What would you like to change?</label>
        <textarea
          id="change-body"
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="E.g., I'd like movement breaks to apply in music class too…"
          className="mt-1.5 w-full resize-y rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        {error && <p role="alert" className="mt-2 text-[13px] font-bold text-rose-700">{error}</p>}
      </Modal>
    </Card>
  );
}

/* ── AIVO suggestion awaiting the parent's consent ───────────────────────── */

function RecommendationConsentCard({
  rec, onDecided,
}: {
  rec: api.IepRecommendationRecord;
  onDecided: (announcement: string) => void;
}) {
  const { toast } = useToast();
  const detail = useResult(() => api.getIepRecommendation(rec.id), [rec.id]);
  const [busy, setBusy] = React.useState<"approve" | "defer" | "reject" | null>(null);
  const [error, setError] = React.useState("");
  const [declining, setDeclining] = React.useState(false);
  const [note, setNote] = React.useState("");

  const changes = React.useMemo(() => {
    const impact = detail.data?.impact;
    if (!impact?.current || !impact?.proposed) return [];
    return diffInWords(impact.current, impact.proposed);
  }, [detail.data]);

  const decide = async (decision: "approve" | "defer" | "reject", declineNote?: string) => {
    setBusy(decision);
    setError("");
    const res = await api.decideIepRecommendation(rec.id, decision, declineNote);
    setBusy(null);
    if (res.status === "success") {
      const msg =
        decision === "approve"
          ? res.data?.applied
            ? "You approved this suggestion and it was applied as a new version."
            : `You approved this suggestion.${res.data?.awaiting?.length ? ` Still waiting on: ${res.data.awaiting.join(", ")}.` : ""}`
          : decision === "defer"
            ? "This suggestion was sent to the team to discuss first."
            : "You declined this suggestion. Your note went to the team.";
      toast(msg, { tone: "success" });
      onDecided(msg);
    } else {
      setError(friendlyError(res.error?.message));
    }
  };

  return (
    <Card className="rounded-[22px] border-[1.5px] border-dashed border-primary-light/70">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-primary/10">
          <Sparkles className="size-[18px] text-primary" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[0.8em] font-extrabold uppercase tracking-[0.05em] text-primary-dark">
            ✦ AIVO suggests — your consent decides
          </div>
          <h3 className="mt-0.5 font-heading text-[1.15em] font-semibold text-ink">{rec.title}</h3>
          <p className="mt-1.5 text-[0.95em] leading-[1.65] text-ink-2">Because: {rec.rationale}</p>
          {rec.sufficiencyText && (
            <p className="mt-2 rounded-[12px] bg-surface px-3.5 py-2.5 text-[0.9em] leading-[1.6] text-muted">
              How sure the evidence is: {rec.sufficiencyText}
            </p>
          )}
          {changes.length > 0 && (
            <div className="mt-2.5 rounded-[12px] border border-subtle px-3.5 py-2.5">
              <div className="text-[0.8em] font-extrabold uppercase tracking-[0.04em] text-muted">What would change</div>
              <ul className="mt-1.5 flex flex-col gap-1 text-[0.93em] leading-[1.55] text-ink-2">
                {changes.slice(0, 6).map((c) => (
                  <li key={c.label}>
                    {c.label}: now <strong>{c.from}</strong> → would become <strong>{c.to}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-2 text-[0.85em] text-muted">
            Nothing changes until the team&rsquo;s approvals and your consent are recorded.
          </p>

          {!declining ? (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void decide("approve")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill bg-gradient-primary px-5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <Check className="size-4" aria-hidden /> Approve
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void decide("defer")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] border-primary-light/60 bg-card px-4 text-[13.5px] font-extrabold text-primary hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <MinusCircle className="size-4" aria-hidden /> Ask the team first
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => { setError(""); setDeclining(true); }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] border-rose-200 bg-card px-4 text-[13.5px] font-extrabold text-rose-700 hover:bg-rose-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
              >
                <XCircle className="size-4" aria-hidden /> Decline
              </button>
            </div>
          ) : (
            <div className="mt-3">
              <label className="block text-[12.5px] font-extrabold text-ink-2" htmlFor={`decline-note-${rec.id}`}>
                Tell the team why (goes with your decision)
              </label>
              <textarea
                id={`decline-note-${rec.id}`}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1.5 w-full resize-y rounded-[12px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <div className="mt-2 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busy !== null || !note.trim()}
                  onClick={() => void decide("reject", note.trim())}
                  className="min-h-[44px] rounded-pill bg-rose-600 px-5 text-[13.5px] font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
                >
                  Send my decline
                </button>
                <button
                  type="button"
                  onClick={() => setDeclining(false)}
                  className="min-h-[44px] rounded-pill border border-default bg-card px-4 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 flex items-start gap-2 rounded-[12px] bg-rose-50 px-3.5 py-2.5 text-[0.93em] font-bold text-rose-700">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}

/** Flatten the impact preview's current/proposed objects into worded field changes. */
function diffInWords(
  current: Record<string, unknown>,
  proposed: Record<string, unknown>,
): Array<{ label: string; from: string; to: string }> {
  const flat = (obj: Record<string, unknown>, prefix = "", out: Record<string, string> = {}) => {
    for (const [k, v] of Object.entries(obj)) {
      const label = prefix ? `${prefix} ${k}` : k;
      if (v === null || v === undefined) continue;
      if (typeof v === "object" && !Array.isArray(v)) flat(v as Record<string, unknown>, label, out);
      else out[label] = Array.isArray(v) ? v.join(", ") : String(v);
    }
    return out;
  };
  const a = flat(current);
  const b = flat(proposed);
  const changes: Array<{ label: string; from: string; to: string }> = [];
  for (const key of Object.keys(b)) {
    if (a[key] !== undefined && a[key] !== b[key]) {
      changes.push({ label: key.replace(/[_.]/g, " "), from: a[key], to: b[key] });
    }
  }
  return changes;
}

/* ── version history + downloads ─────────────────────────────────────────── */

function VersionHistorySection({
  learnerId, versions, onAnnounce,
}: {
  learnerId: string;
  versions: api.IepVersionSummary[];
  onAnnounce: (msg: string) => void;
}) {
  const { toast } = useToast();
  const [exporting, setExporting] = React.useState(false);

  // The print-ready export replaces the old client-side text download: the
  // server renders the document and only a confirmed URL opens.
  const exportPlan = async () => {
    setExporting(true);
    const res = await api.exportIep(learnerId);
    setExporting(false);
    if (res.status === "success" && res.data?.url) {
      window.open(apiUrl(res.data.url), "_blank", "noopener");
      onAnnounce("Your download is ready in a new tab.");
    } else {
      toast(friendlyError(res.error?.message), { tone: "error" });
    }
  };

  return (
    <Card className="rounded-[22px]">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="min-w-[200px] flex-1 font-heading text-[1.3em] font-semibold text-ink">Versions &amp; downloads</h3>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void exportPlan()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] border-primary-light/60 bg-card px-4 text-[13.5px] font-extrabold text-primary hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Download className="size-4" aria-hidden /> Download this plan
        </button>
      </div>
      <p className="mt-1 text-[0.93em] leading-[1.6] text-muted">
        Every version is kept forever — the untouched AIVO draft (v0), every team edit, and the copy you signed.
      </p>
      {versions.length === 0 ? (
        <p className="mt-3 text-[0.93em] text-muted">No saved versions yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {versions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-subtle px-3.5 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary/10">
                <FileText className="size-4 text-primary" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">v{v.versionNumber}</span>
                  <span className="text-[0.8em] font-extrabold text-muted">
                    {v.createdByKind === "ai" ? "✦ AIVO draft" : "✎ Team edit"} · {formatDate(v.createdAt)}
                  </span>
                  {v.activatedAt && !v.supersededAt && (
                    <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[0.72em] font-extrabold text-emerald-700">● Active</span>
                  )}
                  {v.supersededAt && (
                    <span className="rounded-pill bg-slate-100 px-2 py-0.5 text-[0.72em] font-extrabold text-slate-600">▣ Replaced</span>
                  )}
                </span>
                {v.changeSummary && <span className="mt-0.5 block text-[0.87em] leading-[1.5] text-muted">{v.changeSummary}</span>}
              </span>
              {v.hasArtifact && (
                <a
                  href={apiUrl(api.iepArtifactUrl(learnerId, v.id))}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-default bg-card px-3.5 text-[13px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <Download className="size-3.5" aria-hidden /> Download signed copy
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ── updates feed (in-app IEP notifications, marked read on view) ────────── */

function UpdatesFeed({ learnerId, notifications }: { learnerId: string; notifications: api.IepNotification[] }) {
  const mine = notifications.filter((n) => !n.learnerId || n.learnerId === learnerId);
  const [readIds, setReadIds] = React.useState<Set<string>>(new Set());

  // Viewing the feed marks unread items read (server-confirmed, once per item).
  const marked = React.useRef(new Set<string>());
  React.useEffect(() => {
    for (const n of mine) {
      if (!n.readAt && !marked.current.has(n.id)) {
        marked.current.add(n.id);
        void api.markIepNotificationRead(n.id).then((res) => {
          if (res.status === "success") setReadIds((prev) => new Set(prev).add(n.id));
          else marked.current.delete(n.id);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifications]);

  if (mine.length === 0) return null;
  return (
    <Card className="rounded-[22px]">
      <div className="flex items-center gap-2">
        <Bell className="size-[18px] text-primary" aria-hidden />
        <h3 className="font-heading text-[1.3em] font-semibold text-ink">Updates for you</h3>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {mine.map((n) => {
          const unread = !n.readAt && !readIds.has(n.id);
          return (
            <li key={n.id} className={cn("rounded-[14px] border px-3.5 py-3", unread ? "border-primary-light/60 bg-primary/5" : "border-subtle")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{n.subject}</span>
                {unread && <span className="rounded-pill bg-primary/10 px-2 py-0.5 text-[0.72em] font-extrabold text-primary-dark">● New</span>}
                <span className="ml-auto text-[0.8em] text-muted">{formatDate(n.createdAt)}</span>
              </div>
              {n.body && <p className="mt-1 text-[0.93em] leading-[1.55] text-ink-2">{n.body}</p>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
