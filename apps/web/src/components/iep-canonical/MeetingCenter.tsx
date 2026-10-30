"use client";

/**
 * Meeting Center — design_handoff_iep_agent `01-information-architecture.md`
 * `/learners/:learnerId/iep/meetings/:id`.
 *
 * Role-readiness comes from `GET .../readiness` (server-evaluated against
 * the active compliance pack — `evaluateMeetingReadiness`); a role with no
 * attending participant AND no `parent_agreed` excusal blocks readiness,
 * rendered as an explicit gap, never silently passed.
 *
 * KNOWN BACKEND GAP (documented, not worked around): iep-svc has no
 * `GET /api/iep/meetings/:id/participants` or `.../excusals` list route
 * (`services/iep-svc/src/routes/meetings.ts` — only add/update-attendance
 * for participants, request/decide for excusals). This screen can add a
 * participant or request/decide an excusal, but cannot read back a roster
 * created in an earlier session — it shows exactly what was added in THIS
 * browser session and says so, rather than rendering an empty roster as if
 * none had ever been invited (05-states.md "unavailable — never renders 0").
 * Role-level readiness (attended vs. excused, per role) is unaffected —
 * that comes from the authoritative readiness endpoint, not this roster.
 */
import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import {
  addMeetingParticipant,
  decideExcusal,
  getMeeting,
  getMeetingReadiness,
  getNotice,
  isCanonicalNotEnabled,
  recordMeetingDecision,
  requestExcusal,
  updateMeeting,
  updateMeetingParticipantAttendance,
  type ExcusalWire,
  type MeetingDetailWire,
  type MeetingParticipantWire,
  type MeetingReadinessWire,
  type NoticeWire,
} from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { FormErrorBanner } from "@/components/states/FieldError";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { ATTENDANCE_META, DELIVERY_STATE_META, EXCUSAL_STATE_META, MEETING_TYPE_LABELS, NOTICE_TYPE_LABELS, TEAM_ROLE_LABELS } from "./tokens";

const inputCls = "min-h-[44px] w-full rounded-md border border-default bg-card p-2 text-[13px]";

export function MeetingCenter({ learnerId, meetingId }: { learnerId: string; meetingId: string }) {
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [meeting, setMeeting] = React.useState<MeetingDetailWire | null>(null);
  const [readiness, setReadiness] = React.useState<MeetingReadinessWire | null>(null);
  const [linkedNotices, setLinkedNotices] = React.useState<NoticeWire[]>([]);
  const [sessionParticipants, setSessionParticipants] = React.useState<MeetingParticipantWire[]>([]);
  const [sessionExcusals, setSessionExcusals] = React.useState<ExcusalWire[]>([]);
  const [mutationError, setMutationError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const [showAddParticipant, setShowAddParticipant] = React.useState(false);
  const [participantForm, setParticipantForm] = React.useState({ displayRole: "", personId: "", required: true });
  const [showExcusalFor, setShowExcusalFor] = React.useState<string | null>(null);
  const [excusalForm, setExcusalForm] = React.useState({ areaDiscussed: false, writtenInputDocumentId: "" });
  const [grantForm, setGrantForm] = React.useState<Record<string, { parentAgreementDocumentId: string; writtenInputDocumentId: string }>>({});

  const [agendaItem, setAgendaItem] = React.useState("");
  const [decisionSubject, setDecisionSubject] = React.useState("");
  const [decisionText, setDecisionText] = React.useState("");
  const [agreedTimeInput, setAgreedTimeInput] = React.useState("");
  const [interpreterLanguage, setInterpreterLanguage] = React.useState("");
  const [interpreterStatus, setInterpreterStatus] = React.useState<"not_required" | "requested" | "booked" | "confirmed">("not_required");

  const load = React.useCallback(() => {
    let alive = true;
    setBoot("loading");
    void (async () => {
      const meetingResult = await getMeeting(meetingId);
      if (!alive) return;
      if (meetingResult.status !== "success" || !meetingResult.data) {
        if (isCanonicalNotEnabled(meetingResult.error)) return setBoot("not_enabled");
        setBootError(meetingResult.error?.message ?? "Could not load this meeting.");
        return setBoot("error");
      }
      setMeeting(meetingResult.data);
      setAgreedTimeInput(meetingResult.data.agreedTime ? meetingResult.data.agreedTime.slice(0, 16) : "");
      setInterpreterLanguage(meetingResult.data.interpreter?.language ?? "");
      setInterpreterStatus(meetingResult.data.interpreter?.status ?? "not_required");

      const readinessResult = await getMeetingReadiness(meetingId);
      if (!alive) return;
      setReadiness(readinessResult.status === "success" ? (readinessResult.data ?? null) : null);

      if (meetingResult.data.noticeIds.length > 0) {
        const notices = await Promise.all(meetingResult.data.noticeIds.map((id) => getNotice(id)));
        if (!alive) return;
        setLinkedNotices(notices.filter((n) => n.status === "success" && n.data).map((n) => n.data!));
      } else {
        setLinkedNotices([]);
      }
      setBoot("ready");
    })();
    return () => {
      alive = false;
    };
  }, [meetingId]);

  React.useEffect(() => load(), [load]);

  async function onAddParticipant(e: React.FormEvent) {
    e.preventDefault();
    if (!participantForm.displayRole.trim()) return;
    setBusy("add-participant");
    setMutationError(null);
    try {
      const result = await addMeetingParticipant(meetingId, {
        displayRole: participantForm.displayRole,
        personId: participantForm.personId || undefined,
        required: participantForm.required,
      });
      if (result.status !== "success" || !result.data) {
        setMutationError(result.error?.message ?? "Could not add the participant.");
        return;
      }
      setSessionParticipants((prev) => [...prev, result.data!]);
      setParticipantForm({ displayRole: "", personId: "", required: true });
      setShowAddParticipant(false);
      const r = await getMeetingReadiness(meetingId);
      if (r.status === "success") setReadiness(r.data ?? null);
    } catch {
      setMutationError("Could not add the participant — the request failed unexpectedly.");
    } finally {
      setBusy(null);
    }
  }

  async function onUpdateAttendance(participantId: string, attendance: MeetingParticipantWire["attendance"]) {
    setBusy(participantId);
    const result = await updateMeetingParticipantAttendance(meetingId, participantId, { attendance });
    setBusy(null);
    if (result.status !== "success" || !result.data) {
      setMutationError(result.error?.message ?? "Could not update attendance.");
      return;
    }
    setSessionParticipants((prev) => prev.map((p) => (p.id === participantId ? result.data! : p)));
    const r = await getMeetingReadiness(meetingId);
    if (r.status === "success") setReadiness(r.data ?? null);
  }

  async function onRequestExcusal(participant: MeetingParticipantWire) {
    setBusy(`excusal-${participant.id}`);
    setMutationError(null);
    const result = await requestExcusal(meetingId, {
      participantId: participant.id,
      role: participant.displayRole,
      areaDiscussed: excusalForm.areaDiscussed,
      writtenInputDocumentId: excusalForm.writtenInputDocumentId || undefined,
    });
    setBusy(null);
    if (result.status !== "success" || !result.data) {
      setMutationError(result.error?.message ?? "Could not request the excusal.");
      return;
    }
    setSessionExcusals((prev) => [...prev, result.data!]);
    setShowExcusalFor(null);
    setExcusalForm({ areaDiscussed: false, writtenInputDocumentId: "" });
  }

  async function onDecideExcusal(excusal: ExcusalWire, state: "parent_agreed" | "denied" | "withdrawn") {
    setBusy(`decide-${excusal.id}`);
    setMutationError(null);
    const grant = grantForm[excusal.id];
    const result = await decideExcusal(excusal.id, {
      state,
      parentAgreementDocumentId: state === "parent_agreed" ? grant?.parentAgreementDocumentId || undefined : undefined,
      writtenInputDocumentId: state === "parent_agreed" ? grant?.writtenInputDocumentId || undefined : undefined,
    });
    setBusy(null);
    if (result.status !== "success" || !result.data) {
      setMutationError(result.error?.message ?? "Excusal grant requirements not met.");
      return;
    }
    setSessionExcusals((prev) => prev.map((e) => (e.id === excusal.id ? result.data! : e)));
    const r = await getMeetingReadiness(meetingId);
    if (r.status === "success") setReadiness(r.data ?? null);
  }

  async function onAddAgendaItem() {
    if (!meeting || !agendaItem.trim()) return;
    setBusy("agenda");
    const result = await updateMeeting(meetingId, {
      agenda: [...meeting.agenda, { item: agendaItem.trim(), decisionNeeded: false }],
    });
    setBusy(null);
    if (result.status === "success" && result.data) {
      setMeeting(result.data);
      setAgendaItem("");
    } else {
      setMutationError(result.error?.message ?? "Could not update the agenda.");
    }
  }

  async function onRecordDecision() {
    if (!decisionSubject.trim() || !decisionText.trim()) return;
    setBusy("decision");
    const result = await recordMeetingDecision(meetingId, { subject: decisionSubject.trim(), decision: decisionText.trim() });
    setBusy(null);
    if (result.status === "success" && result.data) {
      setMeeting(result.data);
      setDecisionSubject("");
      setDecisionText("");
    } else {
      setMutationError(result.error?.message ?? "Meeting decisions must be recorded by a human team member.");
    }
  }

  async function onAgreeTime() {
    if (!agreedTimeInput) return;
    setBusy("agree-time");
    const result = await updateMeeting(meetingId, { agreedTime: new Date(agreedTimeInput).toISOString() });
    setBusy(null);
    if (result.status === "success" && result.data) setMeeting(result.data);
    else setMutationError(result.error?.message ?? "Could not agree this time.");
  }

  async function onSaveInterpreter() {
    setBusy("interpreter");
    const result = await updateMeeting(meetingId, { interpreter: { language: interpreterLanguage, status: interpreterStatus } });
    setBusy(null);
    if (result.status === "success" && result.data) setMeeting(result.data);
    else setMutationError(result.error?.message ?? "Could not update interpreter status.");
  }

  if (boot === "loading") return <div className="p-7"><Loading label="Loading meeting center…" /></div>;
  if (boot === "not_enabled") return <NotEnabledState backHref={`/learners/${learnerId}/iep`} backLabel="Back to IEP overview" />;
  if (boot === "error") {
    return (
      <div className="p-7">
        <ErrorState title="Could not load the meeting" body={bootError ?? undefined} onRetry={load} />
      </div>
    );
  }
  if (!meeting) return null;

  const excusalByParticipant = new Map<string, ExcusalWire>();
  for (const e of sessionExcusals) excusalByParticipant.set(e.participantId, e);

  return (
    <div className="mx-auto flex max-w-[940px] flex-col gap-5 p-5">
      <div className="flex items-center gap-2">
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep`}
          className="inline-flex items-center gap-1 text-[12.5px] font-extrabold text-muted hover:text-ink"
        >
          <ChevronLeft className="size-4" aria-hidden /> Back to IEP overview
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-xl font-bold text-ink">
          {MEETING_TYPE_LABELS[meeting.meetingType] ?? meeting.meetingType} meeting
        </h1>
        <Pill visual={{ glyph: "◑", label: meeting.status, text: "#075985", bg: "#E0F2FE" }} />
      </div>
      <p className="text-[13px] text-muted">{meeting.purpose}</p>

      {mutationError && <FormErrorBanner title="Could not save">{mutationError}</FormErrorBanner>}

      <section aria-labelledby="readiness-heading" className="rounded-input border border-default bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 id="readiness-heading" className="text-[14px] font-extrabold text-ink">
            Role readiness
          </h2>
          <Pill
            visual={
              readiness?.ready
                ? { glyph: "✓", label: "Ready", text: "#047857", bg: "#ECFDF5" }
                : { glyph: "⚠", label: readiness ? "Not ready — role gaps" : "Unavailable", text: readiness ? "#B91C1C" : "#64748B", bg: readiness ? "#FEECEB" : "#F1F5F9" }
            }
          />
        </div>
        {readiness ? (
          <ul className="mt-2.5 space-y-1.5">
            {readiness.checks.map((c) => (
              <li key={c.ruleId} className="flex items-start gap-2 text-[12.5px]">
                <span aria-hidden className={c.passed ? "text-emerald-700" : "text-red-700"}>
                  {c.passed ? "✓" : "◌"}
                </span>
                <span className={c.passed ? "text-ink-2" : "font-semibold text-red-700"}>{c.finding ?? c.ruleId}</span>
              </li>
            ))}
            {readiness.checks.length === 0 && <li className="text-muted">No required-role rules apply to this meeting type.</li>}
          </ul>
        ) : (
          <p className="mt-2 text-[12.5px] font-semibold text-muted">Readiness unavailable — could not evaluate required roles.</p>
        )}
      </section>

      <section aria-labelledby="times-heading" className="rounded-input border border-default bg-card p-4">
        <h2 id="times-heading" className="text-[14px] font-extrabold text-ink">
          Proposed / agreed time
        </h2>
        {meeting.proposedTimes.length > 0 && (
          <ul className="mt-1.5 space-y-0.5 text-[12.5px] text-ink-2">
            {meeting.proposedTimes.map((t, i) => (
              <li key={i}>Proposed: {t}</li>
            ))}
          </ul>
        )}
        <p className="mt-1.5 text-[12.5px] font-bold text-ink">
          Agreed: {meeting.agreedTime ?? "not yet agreed"} ({meeting.timezone})
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-[12px] font-extrabold text-ink-2">
            Set agreed time
            <input type="datetime-local" className={inputCls} value={agreedTimeInput} onChange={(e) => setAgreedTimeInput(e.target.value)} />
          </label>
          <button
            type="button"
            className="min-h-[44px] rounded-input border border-default px-3.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface disabled:opacity-60"
            disabled={!agreedTimeInput || busy === "agree-time"}
            onClick={() => void onAgreeTime()}
          >
            Agree this time
          </button>
        </div>
      </section>

      <section aria-labelledby="interpreter-heading" className="rounded-input border border-default bg-card p-4">
        <h2 id="interpreter-heading" className="text-[14px] font-extrabold text-ink">
          Interpreter
        </h2>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-[12px] font-extrabold text-ink-2">
            Language
            <input className={inputCls} value={interpreterLanguage} onChange={(e) => setInterpreterLanguage(e.target.value)} />
          </label>
          <label className="text-[12px] font-extrabold text-ink-2">
            Status
            <select className={inputCls} value={interpreterStatus} onChange={(e) => setInterpreterStatus(e.target.value as typeof interpreterStatus)}>
              <option value="not_required">Not required</option>
              <option value="requested">Requested</option>
              <option value="booked">Booked</option>
              <option value="confirmed">Confirmed</option>
            </select>
          </label>
          <button
            type="button"
            className="min-h-[44px] rounded-input border border-default px-3.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface disabled:opacity-60"
            disabled={busy === "interpreter"}
            onClick={() => void onSaveInterpreter()}
          >
            Save
          </button>
        </div>
      </section>

      <section aria-labelledby="participants-heading" className="rounded-input border border-default bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 id="participants-heading" className="text-[14px] font-extrabold text-ink">
            Participants &amp; attendance
          </h2>
          <button
            type="button"
            className="min-h-[36px] rounded-input border border-default px-3 text-[12.5px] font-extrabold text-muted hover:bg-surface"
            onClick={() => setShowAddParticipant((v) => !v)}
          >
            {showAddParticipant ? "Cancel" : "+ Add participant"}
          </button>
        </div>
        <p className="mt-1.5 rounded-md border border-dashed border-default bg-surface px-3 py-2 text-[11.5px] font-semibold text-muted">
          iep-svc has no route to read back a saved participant roster (only add / update-attendance) — this list
          shows only participants added during this browser session. Role-level readiness above is still
          authoritative and server-computed.
        </p>

        {showAddParticipant && (
          <form onSubmit={onAddParticipant} className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-[12px] font-extrabold text-ink-2">
              Display role
              <input className={inputCls} required list="team-roles" value={participantForm.displayRole} onChange={(e) => setParticipantForm((f) => ({ ...f, displayRole: e.target.value }))} />
              <datalist id="team-roles">
                {Object.keys(TEAM_ROLE_LABELS).map((r) => (
                  <option key={r} value={r}>
                    {TEAM_ROLE_LABELS[r]}
                  </option>
                ))}
              </datalist>
            </label>
            <label className="text-[12px] font-extrabold text-ink-2">
              Person id (optional)
              <input className={inputCls} value={participantForm.personId} onChange={(e) => setParticipantForm((f) => ({ ...f, personId: e.target.value }))} />
            </label>
            <label className="flex min-h-[44px] items-center gap-2 text-[12.5px] font-semibold text-ink-2">
              <input type="checkbox" checked={participantForm.required} onChange={(e) => setParticipantForm((f) => ({ ...f, required: e.target.checked }))} />
              Required role
            </label>
            <button type="submit" className="min-h-[44px] rounded-input px-3.5 text-[12.5px] font-extrabold text-white disabled:opacity-60" style={{ backgroundColor: "var(--brand-600)" }} disabled={busy === "add-participant"}>
              Add
            </button>
          </form>
        )}

        {sessionParticipants.length === 0 ? (
          <p className="mt-3 text-[12.5px] text-muted">No participants added yet this session.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {sessionParticipants.map((p) => {
              const excusal = excusalByParticipant.get(p.id);
              return (
                <li key={p.id} className="rounded-input border border-default p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-ink">
                      {TEAM_ROLE_LABELS[p.displayRole] ?? p.displayRole}
                      {p.required && <span className="ml-1.5 text-[11px] font-bold text-muted">(required)</span>}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Pill visual={ATTENDANCE_META[p.attendance] ?? ATTENDANCE_META.invited} />
                      <select
                        className="min-h-[32px] rounded-input border border-default bg-card px-2 text-[11.5px]"
                        value={p.attendance}
                        onChange={(e) => void onUpdateAttendance(p.id, e.target.value as MeetingParticipantWire["attendance"])}
                        aria-label={`Attendance for ${p.displayRole}`}
                      >
                        {["invited", "confirmed", "declined", "attended", "absent", "excused"].map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {p.displayRole !== "parent_guardian" && (
                    <div className="mt-2 border-t border-default pt-2">
                      {excusal ? (
                        <div className="flex flex-col gap-1.5">
                          <Pill visual={EXCUSAL_STATE_META[excusal.state] ?? EXCUSAL_STATE_META.requested} />
                          {excusal.state === "requested" && (
                            <div className="flex flex-col gap-1.5 rounded-md border border-default bg-surface p-2">
                              <label className="text-[11.5px] font-bold text-ink-2">
                                Written parent agreement (document id or consent id)
                                <input
                                  className={inputCls}
                                  value={grantForm[excusal.id]?.parentAgreementDocumentId ?? ""}
                                  onChange={(e) =>
                                    setGrantForm((f) => ({ ...f, [excusal.id]: { ...f[excusal.id], parentAgreementDocumentId: e.target.value, writtenInputDocumentId: f[excusal.id]?.writtenInputDocumentId ?? "" } }))
                                  }
                                />
                              </label>
                              {excusal.areaDiscussed && (
                                <label className="text-[11.5px] font-bold text-ink-2">
                                  Written input document id (required — member&apos;s area is discussed)
                                  <input
                                    className={inputCls}
                                    value={grantForm[excusal.id]?.writtenInputDocumentId ?? ""}
                                    onChange={(e) =>
                                      setGrantForm((f) => ({ ...f, [excusal.id]: { ...f[excusal.id], writtenInputDocumentId: e.target.value, parentAgreementDocumentId: f[excusal.id]?.parentAgreementDocumentId ?? "" } }))
                                    }
                                  />
                                </label>
                              )}
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  className="min-h-[36px] rounded-input border border-emerald-600 px-2.5 text-[11.5px] font-extrabold text-emerald-700 disabled:opacity-60"
                                  disabled={busy === `decide-${excusal.id}`}
                                  onClick={() => void onDecideExcusal(excusal, "parent_agreed")}
                                >
                                  Grant (parent agreed)
                                </button>
                                <button
                                  type="button"
                                  className="min-h-[36px] rounded-input border border-default px-2.5 text-[11.5px] font-extrabold text-muted disabled:opacity-60"
                                  disabled={busy === `decide-${excusal.id}`}
                                  onClick={() => void onDecideExcusal(excusal, "denied")}
                                >
                                  Deny
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : showExcusalFor === p.id ? (
                        <div className="flex flex-col gap-1.5 rounded-md border border-default bg-surface p-2">
                          <label className="flex items-center gap-2 text-[11.5px] font-semibold text-ink-2">
                            <input type="checkbox" checked={excusalForm.areaDiscussed} onChange={(e) => setExcusalForm((f) => ({ ...f, areaDiscussed: e.target.checked }))} />
                            This member&apos;s curriculum/service area is being discussed
                          </label>
                          <button
                            type="button"
                            className="min-h-[36px] self-start rounded-input border border-default px-2.5 text-[11.5px] font-extrabold text-ink-2 disabled:opacity-60"
                            disabled={busy === `excusal-${p.id}`}
                            onClick={() => void onRequestExcusal(p)}
                          >
                            Request excusal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="text-[11.5px] font-extrabold text-muted underline decoration-dotted underline-offset-2 hover:text-ink"
                          onClick={() => setShowExcusalFor(p.id)}
                        >
                          Request excusal — requires written parent agreement
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="agenda-heading" className="rounded-input border border-default bg-card p-4">
        <h2 id="agenda-heading" className="text-[14px] font-extrabold text-ink">
          Agenda
        </h2>
        {meeting.agenda.length === 0 ? (
          <p className="mt-1.5 text-[12.5px] text-muted">No agenda items yet.</p>
        ) : (
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] text-ink-2">
            {meeting.agenda.map((a, i) => (
              <li key={i}>
                {a.item}
                {a.decisionNeeded && <span className="ml-1.5 text-[10.5px] font-bold uppercase text-muted">decision needed</span>}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex gap-2">
          <input className={inputCls} placeholder="New agenda item" value={agendaItem} onChange={(e) => setAgendaItem(e.target.value)} />
          <button type="button" className="min-h-[44px] shrink-0 rounded-input border border-default px-3 text-[12.5px] font-extrabold text-ink-2 disabled:opacity-60" disabled={!agendaItem.trim() || busy === "agenda"} onClick={() => void onAddAgendaItem()}>
            Add
          </button>
        </div>
      </section>

      <section aria-labelledby="decisions-heading" className="rounded-input border border-default bg-card p-4">
        <h2 id="decisions-heading" className="text-[14px] font-extrabold text-ink">
          Decisions log
        </h2>
        <p className="mt-1 text-[11.5px] font-semibold text-muted">
          Human-recorded only — the Agent is structurally absent from decision writes; there is no agent pathway
          into this list.
        </p>
        {meeting.decisions.length === 0 ? (
          <p className="mt-1.5 text-[12.5px] text-muted">No decisions recorded yet.</p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {meeting.decisions.map((d, i) => (
              <li key={i} className="rounded-input border border-default bg-surface p-2 text-[12.5px]">
                <span className="font-extrabold text-ink">{d.subject}</span>: <span className="text-ink-2">{d.decision}</span>
                <div className="mt-0.5 text-[11px] text-muted">{d.decidedAt.slice(0, 16).replace("T", " ")}</div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input className={inputCls} placeholder="Subject" value={decisionSubject} onChange={(e) => setDecisionSubject(e.target.value)} />
          <input className={inputCls} placeholder="Decision" value={decisionText} onChange={(e) => setDecisionText(e.target.value)} />
          <button
            type="button"
            className="min-h-[44px] shrink-0 rounded-input px-3.5 text-[12.5px] font-extrabold text-white disabled:opacity-60"
            style={{ backgroundColor: "var(--brand-600)" }}
            disabled={!decisionSubject.trim() || !decisionText.trim() || busy === "decision"}
            onClick={() => void onRecordDecision()}
          >
            Record decision
          </button>
        </div>
      </section>

      <section aria-labelledby="notices-heading" className="rounded-input border border-default bg-card p-4">
        <h2 id="notices-heading" className="text-[14px] font-extrabold text-ink">
          Linked notices
        </h2>
        {linkedNotices.length === 0 ? (
          <p className="mt-1.5 text-[12.5px] text-muted">No notices linked to this meeting.</p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {linkedNotices.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 rounded-input border border-default p-2">
                <span className="text-[12.5px] font-bold text-ink-2">{NOTICE_TYPE_LABELS[n.noticeType] ?? n.noticeType}</span>
                <div className="flex items-center gap-2">
                  <Pill visual={DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.draft} />
                  <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/notices/${encodeURIComponent(n.id)}`} className="text-[11.5px] font-extrabold text-primary underline underline-offset-2">
                    Open
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
