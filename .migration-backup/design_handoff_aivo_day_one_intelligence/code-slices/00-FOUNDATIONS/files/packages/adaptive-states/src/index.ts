// @aivo/adaptive-states — cross-platform state vocabulary + view models (web/mobile shared)
// No policy, no auth, no server access. Pure types + presentation resolvers.

export type DataState =
  | 'live' | 'partial' | 'stale' | 'unavailable' | 'unsupported'
  | 'not-enough-evidence' | 'not-run' | 'degraded';

export type WorkflowState =
  | 'draft' | 'ready' | 'queued' | 'in-progress' | 'paused' | 'awaiting-review'
  | 'approved' | 'rejected' | 'superseded' | 'completed' | 'failed' | 'cancelled';

export type LearnerSkillState =
  | 'not-assessed' | 'emerging' | 'building' | 'independent' | 'independent-uncertain'
  | 'supported' | 'remembered-later' | 'review-due' | 'fragile' | 'lapsed-restored'
  | 'checking-pattern' | 'resolved';

/** Every read the UI renders arrives wrapped — unknown is a state, never a zero. */
export interface SourceEnvelope<T> {
  state: DataState;
  data: T | null;
  asOf?: string;
  reason?: string;
}

export interface OperationReceipt {
  id: string;
  kind: string;
  actor: string;
  at: string;
  scope?: string;
  expiresAt?: string;
}

export type MutationResult<T = undefined> =
  | { ok: true; receipt: OperationReceipt; data?: T }
  | { ok: false; state: Extract<DataState, 'unavailable' | 'degraded' | 'unsupported'>; reason: string }
  | { ok: false; state: 'conflict'; reason: string };

/** Chip tones map onto brand tints (50-bg / 600-700-fg). Never a single red/green scale. */
export type ChipTone =
  | 'positive' | 'supported' | 'brand' | 'early' | 'checking' | 'blocked' | 'unknown' | 'governed';

const DATA_TONE: Record<DataState, ChipTone> = {
  live: 'positive', partial: 'early', stale: 'early', unavailable: 'blocked',
  unsupported: 'unknown', 'not-enough-evidence': 'unknown', 'not-run': 'unknown', degraded: 'checking',
};

const SKILL_TONE: Record<LearnerSkillState, ChipTone> = {
  'not-assessed': 'unknown', emerging: 'checking', building: 'brand', independent: 'positive',
  'independent-uncertain': 'supported', supported: 'supported', 'remembered-later': 'positive',
  'review-due': 'early', fragile: 'checking', 'lapsed-restored': 'brand',
  'checking-pattern': 'checking', resolved: 'positive',
};

export const dataStateTone = (s: DataState): ChipTone => DATA_TONE[s];
export const skillStateTone = (s: LearnerSkillState): ChipTone => SKILL_TONE[s];

/** i18n key resolvers — UI never embeds English for state labels. */
export const dataStateLabelKey = (s: DataState): string => 'states.data.' + s;
export const skillStateLabelKey = (s: LearnerSkillState): string => 'states.skill.' + s;

/** Tailwind class pairs per tone (brand palette: violet=AIVO purple, teal, emerald, amber, slate). */
export const chipToneClasses: Record<ChipTone, string> = {
  positive: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  supported: 'bg-teal-50 text-teal-600 border-teal-100',
  brand: 'bg-violet-50 text-violet-600 border-violet-100',
  early: 'bg-amber-50 text-amber-700 border-amber-100',
  checking: 'bg-orange-50 text-orange-600 border-orange-100',
  blocked: 'bg-red-50 text-red-700 border-red-100',
  unknown: 'bg-slate-100 text-slate-500 border-slate-200',
  governed: 'bg-indigo-50 text-indigo-600 border-indigo-100',
};
