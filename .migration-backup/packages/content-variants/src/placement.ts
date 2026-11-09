/**
 * K-T4 placement items in other languages: the placement block of an item
 * unit's variant record. Client-safe (no data, no Node built-ins), so the
 * review console can build and show the same labels.
 *
 * Design: docs/i18n/kt4-placement-locales-design.md.
 */
import type { PlacementCalibrationStatus, PlacementItemState } from "./types.js";

/** "uncalibrated for es", "calibrated for es". */
export function calibrationLabel(status: PlacementCalibrationStatus, locale: string): string {
  return `${status} for ${locale}`;
}

/**
 * The placement block every new translated item starts with: review state
 * `draft`, calibration "uncalibrated for <locale>". K-T2 writes it with the
 * item's first machine draft. Only the review console sets a reviewer, and
 * only the reviewed calibration step records a calibration.
 */
export function initialPlacementState(locale: string): PlacementItemState {
  return {
    reviewState: "draft",
    reviewer: null,
    reviewedAt: null,
    reviewedUnitHash: null,
    calibration: { status: "uncalibrated", locale, label: calibrationLabel("uncalibrated", locale) },
  };
}
