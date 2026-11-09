// Plan + review view models shared by web and mobile.
// Content strings (titles, why-this copy) are SERVER-localized, learner-safe text.
// UI chrome labels come from the app i18n catalog via keys.
import type { DataState } from './index';

export type PlanCardKind =
  | 'finished' | 'resume' | 'due' | 'review' | 'idea' | 'choice' | 'build' | 'reset';

export type ResponseMode = 'voice' | 'type' | 'draw' | 'aac' | 'blocks' | 'camera';

export interface TutorRef { id: string; name: string; emoji: string; color: string; }

export interface WhyThisSection { headingKey: string; body: string; }
export interface EvidenceChipVM { label: string; tone: 'positive' | 'early' | 'unknown' | 'supported'; }
export interface WhyThisChoiceVM { id: string; emoji: string; title: string; subtitle: string; }

export interface WhyThisVM {
  sections: WhyThisSection[];
  evidence: EvidenceChipVM[];        // hidden for younger age band by policy
  choices: WhyThisChoiceVM[];        // empty unless policy allows alternates
  footer: string;
  ctaLabelKey: string;
}

export interface TodayPlanItemVM {
  id: string;
  kind: PlanCardKind;
  tutor: TutorRef;
  title: string;                     // learner-safe, server-localized
  meta: string;                      // e.g. 'Nova · Math · 8 min · type or draw'
  estMinutes: number;
  modes: ResponseMode[];
  required: boolean;
  itemState: 'ready' | 'completed' | 'unavailable';
  whyThis: WhyThisVM | null;
  href: string | null;               // deep link ('/learner/review/rc_123'); null => unavailable sheet
}

export interface TodayPlanVM {
  greetingName: string;
  ageBand: 'younger' | 'older';
  estMinutesTotal: number;
  items: TodayPlanItemVM[];
  planId: string;
  asOf?: string;
  sourceState: DataState;
}

export function planProgress(items: readonly TodayPlanItemVM[]): { done: number; total: number } {
  const total = items.length;
  const done = items.filter((i) => i.itemState === 'completed').length;
  return { done, total };
}

export type ReviewOutcome = 'remembered' | 'almost' | 'restored';

export interface ReviewCheckVM {
  id: string;
  tutor: TutorRef;
  subjectLabel: string;
  delayDays: number;
  estMinutes: number;
  prompt: string;
  choices: { id: string; label: string }[];
  supportBody: string;               // shown only after an attempt, per policy
}

/** Deterministic mapping used by both platforms; server remains authoritative. */
export function outcomeForChoice(correct: boolean, partial: boolean): ReviewOutcome {
  if (correct) return 'remembered';
  return partial ? 'almost' : 'restored';
}
