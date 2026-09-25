/**
 * The four Discovery areas' visual identity (D01 16-COMPONENT-SPECS): the
 * owning tutor and its token classes, plus the chip base shared by the
 * precision and coverage chips.
 *
 * Area keys, their order and the area → tutor link all come from
 * @aivo/aivo-intelligence-contracts (DISCOVERY_AREA_SUBJECTS → the tutor that
 * owns the area's first subject: math → Nova, ela → Sage, speech → Echo,
 * sel → Harmony). Only the class names live here, spelled out in full so
 * Tailwind's content scanner generates every one (`tutor.*` colours in
 * tailwind.config.ts also feed `border-*`).
 */
import {
  DISCOVERY_AREA_KEYS,
  DISCOVERY_AREA_SUBJECTS,
  tutorForSubject,
  type DiscoveryAreaKey,
  type TutorKey,
} from "@aivo/aivo-intelligence-contracts";

export interface AreaMeta {
  key: DiscoveryAreaKey;
  tutor: TutorKey;
  /** i18n leaf under parent.learningProfile.subjects.* */
  labelLeaf: DiscoveryAreaKey;
  dotClass: string;
  borderClass: string;
}

const AREA_CLASSES: Record<DiscoveryAreaKey, Pick<AreaMeta, "dotClass" | "borderClass">> = {
  math: { dotClass: "bg-tutor-nova", borderClass: "border-tutor-nova" },
  ela: { dotClass: "bg-tutor-sage", borderClass: "border-tutor-sage" },
  speech: { dotClass: "bg-tutor-echo", borderClass: "border-tutor-echo" },
  sel: { dotClass: "bg-tutor-harmony", borderClass: "border-tutor-harmony" },
};

export const AREA_META: Readonly<Record<DiscoveryAreaKey, AreaMeta>> = Object.fromEntries(
  DISCOVERY_AREA_KEYS.map((key) => [
    key,
    {
      key,
      tutor: tutorForSubject(DISCOVERY_AREA_SUBJECTS[key][0]),
      labelLeaf: key,
      ...AREA_CLASSES[key],
    },
  ]),
) as Record<DiscoveryAreaKey, AreaMeta>;

/** The four areas, in DISCOVERY_AREA_KEYS (display) order. */
export const AREA_ORDER: readonly AreaMeta[] = DISCOVERY_AREA_KEYS.map((key) => AREA_META[key]);

/** Chip pill: visible text on a tinted pill — never colour alone. */
const CHIP_PILL = "inline-flex items-center rounded-pill font-extrabold";
const CHIP_HEADER_SIZE = "px-2 py-[3px] text-[10.5px]";
/** Chip base for a short, single-phrase label (kept on one line). */
export const CHIP_BASE = `${CHIP_PILL} whitespace-nowrap`;
/** The card-header chip size. */
export const CHIP = `${CHIP_BASE} ${CHIP_HEADER_SIZE}`;
/** The card-header size for a long label (the ELA two-part coverage label):
 *  it wraps rather than overflowing a narrow card or 200% zoom
 *  (24-ACCESSIBILITY reflow). `cn` does not dedupe classes, so this never
 *  carries `whitespace-nowrap` at all. */
export const CHIP_WRAP = `${CHIP_PILL} whitespace-normal ${CHIP_HEADER_SIZE}`;
/** The compact per-row size (ELA subdomain rows). */
export const CHIP_SHORT = `${CHIP_BASE} px-1.5 py-0.5 text-[10px]`;
