// Stateless chrome for the Tutor Agent Operations console — server-renderable,
// client islands may import freely (IntelChrome pattern).
// Design: Tutor Agent Operations console (design program Phase 5, honest MVP)
// — every state cell is ICON + WORD, never colour alone; missing signals
// render an em-dash with an explicit "not yet instrumented" tooltip.
import {
  AlertTriangle, Ban, Bird, CircleCheck, CircleOff, CircleSlash, ClipboardCheck,
  DatabaseZap, FileText, GraduationCap, Hammer, Lock, Moon, OctagonX, Pause,
  Plug, Rocket, type LucideIcon,
} from "lucide-react";
import { IntelBadge, type IntelTone } from "@/components/intel/IntelChrome";
import {
  READINESS_STATE_META,
  TUTOR_READINESS_STATES,
  controlStateOf,
  type TutorOpsControl,
  type TutorOpsGate,
  type TutorReadinessState,
} from "@/lib/platform-api/tutor-ops-shared";

/** One icon per contract lifecycle state (word + tone from the shared meta). */
export const READINESS_ICONS: Record<TutorReadinessState, LucideIcon> = {
  absent: CircleOff,
  declared_only: FileText,
  implemented: Hammer,
  wired: Plug,
  training_data_insufficient: DatabaseZap,
  trained: GraduationCap,
  evaluated: ClipboardCheck,
  shadow: Moon,
  canary: Bird,
  production: Rocket,
  degraded: AlertTriangle,
  disabled: Ban,
  unsupported: CircleSlash,
};

/** Icon + word chip for a lifecycle state. Unlisted wire values render as
 *  themselves with a neutral treatment — never coerced onto a known state. */
export function ReadinessChip({ state }: { state: string }) {
  const known = (TUTOR_READINESS_STATES as readonly string[]).includes(state);
  if (!known) {
    return (
      <IntelBadge tone="neutral" title={`"${state}" is not in the contract lifecycle vocabulary`}>
        <CircleSlash className="h-3 w-3" aria-hidden /> {state}
      </IntelBadge>
    );
  }
  const s = state as TutorReadinessState;
  const meta = READINESS_STATE_META[s];
  const Icon = READINESS_ICONS[s];
  return (
    <IntelBadge tone={meta.tone as IntelTone} title={meta.blurb}>
      <Icon className="h-3 w-3" aria-hidden /> {meta.word}
    </IntelBadge>
  );
}

/** Icon + word chip for the operator control switches. */
export function ControlChip({ control }: { control: TutorOpsControl }) {
  const st = controlStateOf(control);
  const Icon: LucideIcon =
    st.key === "killed" || st.key === "paused_killed" ? OctagonX : st.key === "paused" ? Pause : CircleCheck;
  const title = control.reason
    ? `${st.word} — operator reason: ${control.reason}`
    : st.word;
  return (
    <IntelBadge tone={st.tone as IntelTone} title={title}>
      <Icon className="h-3 w-3" aria-hidden /> {st.word}
    </IntelBadge>
  );
}

/** Icon + word chip for the post-layers serving gate. */
export function GateChip({ gate }: { gate: TutorOpsGate }) {
  if (gate.available) {
    return (
      <IntelBadge tone="ok" title={gate.reason || "tutor agent available"}>
        <CircleCheck className="h-3 w-3" aria-hidden /> available
      </IntelBadge>
    );
  }
  return (
    <IntelBadge tone="danger" title={gate.reason || gate.reasonCode}>
      <Lock className="h-3 w-3" aria-hidden /> {gate.reasonCode}
    </IntelBadge>
  );
}

/**
 * The honest missing-signal cell: an em-dash with a tooltip naming why the
 * value is absent. NEVER a zero, never a fabricated reading.
 */
export function NotInstrumented({ label = "not yet instrumented" }: { label?: string }) {
  return (
    <span className="font-semibold text-slate-300" title={label} aria-label={label}>
      —
    </span>
  );
}

/** Full legend of the 13 contract lifecycle states (icon + word + blurb). */
export function ReadinessLegend() {
  return (
    <section
      aria-label="Readiness state legend"
      className="rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-3"
    >
      <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
        Lifecycle legend — contract vocabulary (icon + word, never colour alone)
      </div>
      <ul className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {TUTOR_READINESS_STATES.map((state) => {
          const meta = READINESS_STATE_META[state];
          const Icon = READINESS_ICONS[state];
          return (
            <li key={state} className="flex items-start gap-1.5 text-[11.5px] font-semibold text-slate-500">
              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                <span className="font-extrabold text-slate-600">{meta.word}</span>
                <span className="text-slate-400"> · {meta.blurb}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
