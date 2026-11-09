// Tailwind reads source text, so escapes must be written once (String.raw).
// Compensates for apps/web/src/components/marketing/primitives/Cta.tsx.
export const CTA_OVERRIDES =
  String.raw`[&_.border-\[1\.5px\]]:!border [&_.rounded-action]:!rounded-chip [&_a:focus-visible]:!outline [&_a:focus-visible]:!outline-2 [&_a:focus-visible]:!outline-offset-2 [&_a:focus-visible]:!outline-action`;

// Compensates for apps/web/src/components/marketing/intake/IntakeForm.tsx.
export const INTAKE_FORM_OVERRIDES =
  String.raw`[&_.bg-ink]:!bg-action [&_.bg-violet-50]:!bg-surface [&_.border-violet-200]:!border-default [&_.border-\[1\.5px\]]:!border [&_.focus-visible\:ring-primary\/40]:!ring-0 [&_.focus-visible\:ring-ink]:!ring-0 [&_.rounded-lg]:!rounded-card [&_.rounded-pill]:!rounded-chip [&_.shadow-card]:!shadow-none [&_.text-ink-inverse]:!text-action-fg [&_.text-primary]:!text-action [&_*:focus-visible]:!outline [&_*:focus-visible]:!outline-2 [&_*:focus-visible]:!outline-offset-2 [&_*:focus-visible]:!outline-action [&_*:focus-visible]:!ring-0`;

// Compensates for apps/web/src/components/marketing/primitives/StatusChip.tsx.
export const STATUS_CHIP_OVERRIDES =
  "[&_.bg-cyan-50]:!bg-surface [&_.bg-violet-50]:!bg-surface [&_.border-cyan-200]:!border-default [&_.border-violet-200]:!border-default [&_.rounded-pill]:!rounded-chip [&_.text-cyan-700]:!text-ink-2 [&_.text-violet-800]:!text-ink-2";

// Compensates for ProductFrame in apps/web/src/components/marketing/primitives/Editorial.tsx.
export const PRODUCT_FRAME_OVERRIDES = {
  aside:
    String.raw`[&_img]:!drop-shadow-none [&_.bg-violet-50\/60]:!bg-surface [&_.bg-violet-200]:!bg-slate-300 [&_.border-violet-100]:!border-default [&_.shadow-\[var\(--shadow-card-cool\)\]]:!shadow-none`,
  frame: "!rounded-panel !border-default !bg-card !shadow-none",
} as const;

// Compensates for JourneyRail in apps/web/src/components/marketing/primitives/Editorial.tsx.
export const JOURNEY_RAIL_OVERRIDES =
  "[&_.bg-primary]:!bg-action [&_.border-subtle]:!border-default [&_.rounded-pill]:!rounded-chip [&_.shadow-card]:!shadow-none [&_.text-primary-dark]:!text-action [&_.text-violet-300]:!text-muted-strong";

// Compensates for apps/web/src/components/marketing/tour/ProductTour.tsx.
export const PRODUCT_TOUR_OVERRIDES =
  String.raw`[&_.bg-cyan-50]:!bg-surface [&_.bg-ink]:!bg-action [&_.bg-violet-50]:!bg-surface [&_.bg-violet-200]:!bg-slate-300 [&_.border-cyan-200]:!border-default [&_.border-ink]:!border-action [&_.border-violet-100]:!border-default [&_.border-violet-200]:!border-default [&_.border-\[1\.5px\]]:!border [&_.rounded-2xl]:!rounded-card [&_.rounded-pill]:!rounded-chip [&_.rounded-xl]:!rounded-card [&_.shadow-card]:!shadow-none [&_.text-cyan-700]:!text-ink-2 [&_.bg-ink.text-ink-inverse]:!text-action-fg [&_.text-violet-300]:!text-muted-strong [&_.text-violet-800]:!text-ink [&_.uppercase]:normal-case [&_*:focus-visible]:!outline [&_*:focus-visible]:!outline-2 [&_*:focus-visible]:!outline-offset-2 [&_*:focus-visible]:!outline-action [&_*:focus-visible]:!ring-0`;

// Compensates for apps/web/src/components/marketing/TutorCard.tsx.
export const TUTOR_CARD_OVERRIDES =
  "[&_.group]:!rounded-card [&_.group]:!border-default [&_.group]:!bg-card [&_.group]:!shadow-none [&_.group:focus-visible]:!outline [&_.group:focus-visible]:!outline-2 [&_.group:focus-visible]:!outline-offset-2 [&_.group:focus-visible]:!outline-action [&_.group]:motion-reduce:!transform-none [&_.group]:motion-reduce:!transition-none [&_.text-xs.font-extrabold]:!text-ink-2 [&_.mt-4.inline-flex]:!text-action [&_.lucide-arrow-right]:rtl:rotate-180";
