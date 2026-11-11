/**
 * The family adaptive-learning journey design system.
 *
 * Composition rule from the handoff (02-COMPONENT-INVENTORY.md): "pages
 * assemble from these pieces only; new UI = new inventory entry + token-map
 * rows, or it doesn't ship." Import from this barrel, never from a component
 * file directly, so the inventory stays the one place a new piece is declared.
 */
export { RoleBadge, type RoleBadgeProps } from "./RoleBadge";
export { StatusChip, RequirementChip, type StatusChipProps } from "./StatusChip";
export { TaskSizeChip, ConfidenceChip } from "./EffortChips";
export { StageStepper, type StageStepperProps } from "./StageStepper";
export { JourneyProgressBar } from "./JourneyProgressBar";
export { ChecklistGroup, ChecklistRow, type ChecklistGroupProps, type ChecklistRowProps } from "./Checklist";
export { GateCard, type GateCardProps } from "./GateCard";
export { PrivacyCard, CoachNote } from "./PrivacyCard";
export { SavedToast, SyncBanner, ReceiptCard, type ReceiptCardProps } from "./Feedback";
export { InviteStateChip, InviteRecoveryActions, type InviteStateChipProps } from "./InviteStateChip";
export {
  SetupHomeStation,
  SetupHomeSkeleton,
  SetupHomeEmpty,
  SetupHomeUnavailable,
  SetupHomeChildSelector,
  SetupHomeSiblingSwitcher,
  SetupHomeNotOnRoster,
  type SetupHomeChild,
  type SetupHomeStationProps,
} from "./SetupHomeStation";
