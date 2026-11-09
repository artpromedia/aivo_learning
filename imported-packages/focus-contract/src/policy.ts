/**
 * Focus policy contract (Phase 10) — ONE policy shape for consumer (parent
 * per-learner) and managed (district fleet/pool) deployments. Validation
 * lives with the server policy service (zod, versioned + checksummed);
 * these are the shared field types every surface reads.
 */

import type { FocusCapability } from "./capability.js";
import type { ProtectedSessionType } from "./session.js";
import type { FocusReleaseRole } from "./release.js";

/** Whether the guard may run with reduced (in-app-only) protection. */
export type ReducedProtectionPermission = "never" | "ask" | "allow";

/** Guided Access posture for iOS devices. */
export type GuidedAccessRequirement = "off" | "recommended" | "required";

/** Notification behavior while a Focus session is active. */
export type FocusNotificationBehavior = "silence_all" | "allow_priority" | "unchanged";

export type BrowserLessonLock = "save_and_exit" | "strict";
export const BROWSER_LESSON_LOCK_MODES = ["save_and_exit", "strict"] as const;

/** A weekly schedule window during which Focus sessions may start. */
export interface FocusScheduleWindow {
  /** 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** "HH:MM" 24h local device time. */
  start: string;
  end: string;
}

/**
 * Accessibility allowances are ADDITIVE-ONLY (schema-enforced): a policy
 * may allow more supports, never disable emergency, break, read-aloud,
 * AAC, or switch-scanning paths — those are never blocked, by invariant.
 */
export type FocusAccessibilityAllowance =
  | "system_accessibility_settings"
  | "external_switch_hardware"
  | "voice_control"
  | "screen_reader_navigation";

export interface FocusPolicyConfig {
  enabled: boolean;
  /** Session types the policy protects (others start unprotected). */
  protectedSessionTypes: ProtectedSessionType[];
  /** The internal Lesson Focus Guard is required while protected. */
  internalGuardRequired: boolean;
  /**
   * Minimum platform capability the policy asks for; `in_app_focus_only`
   * means the guard alone satisfies the policy.
   */
  requiredCapability: FocusCapability;
  /** May a session run guard-only when the platform tier is unavailable. */
  reducedProtectionAllowed: ReducedProtectionPermission;
  /** Standard Android: may screen pinning be used (honest PINNED tier). */
  screenPinningAllowed: boolean;
  /** iOS BYOD: are Family Controls shields required before "ready". */
  iosShieldsRequired: boolean;
  guidedAccess: GuidedAccessRequirement;
  /** 5–120 minutes; the local deadline releases protection past this. */
  maxSessionMinutes: number;
  /** Approved break allowance within a session. */
  breakAllowance: { count: number; minutes: number };
  /** Roles that may release an active session (authenticated identity). */
  releaseRoles: FocusReleaseRole[];
  /** How long a cached policy stays valid offline. */
  offlinePolicyLifetimeHours: number;
  /** Minimum app version allowed to run protected sessions ("" = any). */
  minAppVersion: string;
  /** Minimum AivoOS version for Pad devices ("" = any). */
  minAivoosVersion: string;
  accessibilityAllowances: FocusAccessibilityAllowance[];
  /** Empty = any time. */
  schedule: FocusScheduleWindow[];
  notificationBehavior: FocusNotificationBehavior;
  browserLessonLock: BrowserLessonLock;
}

/**
 * Safe consumer default: Focus off until a parent turns it on; when on,
 * strongest available protection with honest fallbacks disabled until
 * explicitly allowed.
 */
export const DEFAULT_FOCUS_POLICY: FocusPolicyConfig = {
  enabled: false,
  protectedSessionTypes: ["tutor_lesson", "tutor_homework", "homework", "quiz", "baseline_assessment"],
  internalGuardRequired: true,
  requiredCapability: "in_app_focus_only",
  reducedProtectionAllowed: "ask",
  screenPinningAllowed: true,
  iosShieldsRequired: true,
  guidedAccess: "recommended",
  maxSessionMinutes: 45,
  breakAllowance: { count: 2, minutes: 5 },
  releaseRoles: ["parent", "caregiver", "teacher", "district_admin"],
  offlinePolicyLifetimeHours: 72,
  minAppVersion: "",
  minAivoosVersion: "",
  accessibilityAllowances: [
    "system_accessibility_settings",
    "external_switch_hardware",
    "voice_control",
    "screen_reader_navigation",
  ],
  schedule: [],
  notificationBehavior: "allow_priority",
  browserLessonLock: "save_and_exit",
};

/** Bounds shared by both policy editors and server validation. */
export const FOCUS_POLICY_LIMITS = {
  maxSessionMinutes: { min: 5, max: 120 },
  breakCount: { min: 0, max: 6 },
  breakMinutes: { min: 1, max: 15 },
  offlinePolicyLifetimeHours: { min: 1, max: 24 * 14 },
} as const;

/** The scope an effective policy was resolved from (pool wins over fleet). */
export type FocusPolicyScope = "parent" | "fleet" | `pool:${string}`;

/** The sync envelope every device receives (Phase 10). */
export interface EffectiveFocusPolicy {
  scope: FocusPolicyScope;
  version: number;
  /** sha256 of the sorted-key JSON config; device MUST verify. */
  checksum: string;
  generatedAt: string;
  /** After this instant an offline device falls back to last-known-good. */
  validUntil: string;
  config: FocusPolicyConfig;
}
