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
import { useTranslations } from "next-intl";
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
  const t = useTranslations("platformB.tutorOps.chrome");
  const known = (TUTOR_READINESS_STATES as readonly string[]).includes(state);
  if (!known) {
    return (
      <IntelBadge tone="neutral" title={t("unknownState", { state })}>
        <CircleSlash className="h-3 w-3" aria-hidden /> {state}
      </IntelBadge>
    );
  }
  const s = state as TutorReadinessState;
  const meta = READINESS_STATE_META[s];
  const Icon = READINESS_ICONS[s];
  return (
    <IntelBadge tone={meta.tone as IntelTone} title={t(`blurb_${s}`)}>
      <Icon className="h-3 w-3" aria-hidden /> {t(`state_${s}`)}
    </IntelBadge>
  );
}

/** Icon + word chip for the operator control switches. */
export function ControlChip({ control }: { control: TutorOpsControl }) {
  const t = useTranslations("platformB.tutorOps.chrome");
  const st = controlStateOf(control);
  const word = t(`control_${st.key}`);
  const Icon: LucideIcon =
    st.key === "killed" || st.key === "paused_killed" ? OctagonX : st.key === "paused" ? Pause : CircleCheck;
  // This is operator-authored free text, not a wire enum.
  const operatorNote = control.reason;
  const title = operatorNote
    ? t("operatorReason", { state: word, reason: operatorNote })
    : word;
  return (
    <IntelBadge tone={st.tone as IntelTone} title={title}>
      <Icon className="h-3 w-3" aria-hidden /> {word}
    </IntelBadge>
  );
}

/** Icon + word chip for the post-layers serving gate. */
export function GateChip({ gate }: { gate: TutorOpsGate }) {
  const t = useTranslations("platformB.tutorOps.chrome");
  if (gate.available) {
    return (
      <IntelBadge tone="ok" title={gate.reason || t("tutorAgentAvailable")}>
        <CircleCheck className="h-3 w-3" aria-hidden /> {t("available")}</IntelBadge>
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
export function NotInstrumented({ label }: { label?: string }) {
  const t = useTranslations("platformB.tutorOps.chrome");
  const description = label ?? t("notYetInstrumented");
  return (
    <span className="font-semibold text-slate-500" title={description} aria-label={description}>
      —
    </span>
  );
}

/** Full legend of the 13 contract lifecycle states (icon + word + blurb). */
export function ReadinessLegend() {
  const t = useTranslations("platformB.tutorOps.chrome");
  return (
    <section
      aria-label={t("lifecycleLegend")}
      className="rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-3"
    >
      <div className="text-xs font-extrabold text-slate-500">
        {t("lifecycleLegend")}</div>
      <ul className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {TUTOR_READINESS_STATES.map((state) => {
          const Icon = READINESS_ICONS[state];
          return (
            <li key={state} className="flex items-start gap-1.5 text-xs font-semibold text-slate-500">
              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                <span className="font-extrabold text-slate-600">{t(`state_${state}`)}</span>
                <span className="text-slate-500"> · {t(`blurb_${state}`)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
