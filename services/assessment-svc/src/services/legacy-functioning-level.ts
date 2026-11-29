/**
 * @deprecated ACCESS-COMPAT ADAPTER — ADR 0009 §4.
 *
 * The legacy `functioningLevel` conflated three unrelated things:
 * communication/access method, global ability, and baseline performance. The
 * canonical replacement is the learner-adaptive-profile's `accessProfile` +
 * `communicationProfile` (per-dimension, evidence-cited). This adapter exists
 * ONLY so consumers that still read `learners.functioningLevel` (stage
 * say-guard floor, pedagogy choice caps, homework adapters) keep working
 * during migration.
 *
 * What this value IS: a coarse proxy for how the learner communicates and
 * accesses a device — derived from parent-reported access fields.
 * What it is NOT: an aptitude, cognitive-capacity, or eligibility
 * classification. Nothing may use it to lower an ability estimate, gate
 * curriculum, or suggest a disability category. No NEW consumer may read it.
 */

export interface AccessCompatSignals {
  communicationMode: string;
  deviceInteraction: string;
  responseMethod: string;
  attentionSpan?: string;
}

export interface AccessCompatLevel {
  level: "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
  /**
   * Legacy wire-compat field. This is NOT statistical confidence — it is the
   * historical hard-coded weight the old level-router attached to each
   * branch, preserved so downstream readers don't break.
   */
  confidence: number;
  assessmentMode: string;
  reasoning: string;
}

/**
 * @deprecated Derive the legacy access-compat level from parent-reported
 * access signals. Mapping preserved from the retired level-router so behavior
 * is unchanged for existing consumers while they migrate to the access
 * profile, with one correction (LJ WS2, B-01): device interaction alone never
 * yields PRE_SYMBOLIC.
 */
export function deriveLegacyAccessCompatLevel(signals: AccessCompatSignals): AccessCompatLevel {
  const { communicationMode, deviceInteraction, responseMethod } = signals;

  // LJ WS2 / B-01: PRE_SYMBOLIC comes from the communication mode ONLY. It
  // routes discovery to the observational path, where every academic subject
  // is recorded as not measured (routes/baseline-run.ts, isObservationalLearner).
  // A motor-access answer ("with a partner's help", "hand-under-hand") says how
  // the learner reaches the device, not how they communicate: a child who reads
  // on grade level and answers through a partner must get the SCORED run, in
  // partner presentation. That presentation is selected from the same answer by
  // baseline-access-context.ts (deriveAccessFromCanonicalRow), so the branch
  // below only keeps the legacy level honest.
  if (communicationMode === "pre_symbolic") {
    return {
      level: "PRE_SYMBOLIC",
      confidence: 85,
      assessmentMode: "OBSERVATIONAL",
      reasoning:
        "Access-compat proxy: pre-symbolic communication — presentation/observation mode only, not an ability estimate",
    };
  }

  if (
    communicationMode === "non_verbal" ||
    deviceInteraction === "eye_gaze" ||
    responseMethod === "eye_gaze"
  ) {
    return {
      level: "NON_VERBAL",
      confidence: 80,
      assessmentMode: "SWITCH_SCAN",
      reasoning:
        "Access-compat proxy: non-spoken communication or eye-gaze access — presentation mode only, not an ability estimate",
    };
  }

  if (
    communicationMode === "limited_verbal" ||
    deviceInteraction === "switch_access" ||
    responseMethod === "switch_scan"
  ) {
    return {
      level: "LOW_VERBAL",
      confidence: 75,
      assessmentMode: "PICTURE_BASED",
      reasoning:
        "Access-compat proxy: limited spoken language or switch access — presentation mode only, not an ability estimate",
    };
  }

  if (
    communicationMode === "aac_device" ||
    communicationMode === "sign_language" ||
    deviceInteraction === "guided" ||
    deviceInteraction === "with_prompts" ||
    // B-01: partner-assisted and hand-under-hand device access are supported
    // presentation, never the observational path (see the note above).
    deviceInteraction === "partner_assisted" ||
    deviceInteraction === "hand_over_hand"
  ) {
    return {
      level: "SUPPORTED",
      confidence: 70,
      assessmentMode: "MODIFIED",
      reasoning:
        "Access-compat proxy: AAC, sign language, guided or partner-assisted interaction — presentation mode only, not an ability estimate",
    };
  }

  return {
    level: "STANDARD",
    confidence: 90,
    assessmentMode: "STANDARD",
    reasoning: "Access-compat proxy: spoken communication with independent device interaction",
  };
}
