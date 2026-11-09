import type { DiscoveryAreaKey } from "@/lib/api/family-learning-profile.v2";

/** Area → tutor + token classes. Colors come from the tutor palette in tailwind.config.ts (`tutor.*`). */
export const AREA_META: Record<DiscoveryAreaKey, { tutor: string; dotClass: string; borderClass: string }> = {
  math: { tutor: "Nova", dotClass: "bg-tutor-nova", borderClass: "border-tutor-nova" },
  ela: { tutor: "Sage", dotClass: "bg-tutor-sage", borderClass: "border-tutor-sage" },
  speech: { tutor: "Echo", dotClass: "bg-tutor-echo", borderClass: "border-tutor-echo" },
  sel: { tutor: "Harmony", dotClass: "bg-tutor-harmony", borderClass: "border-tutor-harmony" },
};

export const CHIP = "inline-flex items-center whitespace-nowrap rounded-pill px-2 py-[3px] text-[10.5px] font-extrabold";
export const CARD = "flex flex-col gap-2.5 rounded-[16px] border border-default bg-card p-4 shadow-card";
export const ROW = "flex items-baseline justify-between gap-3";
export const DT = "shrink-0 text-xs font-bold text-muted";
export const DD = "m-0 flex flex-col items-end gap-px text-right";
export const VALUE = "text-[13.5px] font-extrabold text-ink";
export const NOTE = "text-[11px] text-muted";
export const EYEBROW = "text-[11px] font-extrabold uppercase tracking-[.04em] text-muted-faint";
export const GHOST_PILL = "inline-flex min-h-[40px] items-center rounded-pill border border-default bg-card px-3.5 text-[12.5px] font-extrabold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";
