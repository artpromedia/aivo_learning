export const TARGET_STEPS = {
  aivoPadUserBuild: ["build_flash", "selinux_enforcing", "engage_verified", "escape_home", "escape_recents", "escape_notifications", "escape_relaunch", "escape_restart", "orphan_lock_after_deadline", "native_deadline_no_js", "adult_release_verified", "settlement_row_verified"],
  managedAndroidDeviceOwner: ["provision_device_owner", "engage_lock_task", "escape_home", "escape_recents", "escape_notifications", "escape_relaunch", "escape_restart", "remote_release_verified", "local_release_verified", "recovery_drill_unverified_release"],
  standardAndroidPinning: ["engage_pinning_confirmed", "pinning_label_honest", "pinning_cancel_no_claim", "gesture_exit_degrades", "escape_home", "escape_recents", "escape_notifications", "escape_relaunch", "escape_restart", "exit_and_save_verified", "settlement_row_verified"],
  iosFamilyControlsDev: ["authorization_granted", "selection_counts_only", "shield_engage_verified", "extension_marker_written", "shield_clear_verified", "force_quit_after_test", "stale_callback_no_reshield", "authorization_revoked_drill", "short_deadline_limit_honest", "escape_home", "escape_recents", "escape_notifications", "escape_relaunch", "escape_restart", "settlement_row_verified"],
  iosTestFlightDistribution: ["distribution_entitlement_present", "testflight_install", "shield_engage_verified", "shield_clear_verified", "escape_home", "escape_recents", "escape_notifications", "escape_relaunch", "escape_restart", "settlement_row_verified"],
};

// Drift-tested against mobile-store-contract and the native Focus plugin.
export const DISTRIBUTION_BUNDLES = ["com.aivolearning.aivo", "com.aivolearning.aivo.DeviceActivityMonitor", "com.aivolearning.aivo.ShieldConfiguration", "com.aivolearning.aivo.ShieldAction"];
export const FOCUS_APP_GROUP = "group.com.aivolearning.aivo.focus";
const digest = (v) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const present = (v) => typeof v === "string" && !!v.trim();

export function signingProblems(signing, now = Date.now()) {
  if (!signing || typeof signing !== "object") return ["distributionSigning observations required for app and ALL three extensions"];
  const problems = [];
  if (!/^[A-Z0-9]{10}$/.test(signing.teamId ?? "")) problems.push("distribution Apple Team ID required");
  if (!digest(signing.ipaSha256)) problems.push("exact distributable IPA sha256 required");
  const bundles = Array.isArray(signing.bundles) ? signing.bundles : [];
  if (bundles.length !== DISTRIBUTION_BUNDLES.length || new Set(bundles.map((b) => b.bundleId)).size !== bundles.length) problems.push("exactly four unique distribution bundle records required");
  for (const bundleId of DISTRIBUTION_BUNDLES) {
    const b = bundles.find((b) => b.bundleId === bundleId);
    if (!b) { problems.push(`missing signed bundle ${bundleId}`); continue; }
    if (b.teamId !== signing.teamId || b.profileType !== "distribution" || b.familyControls !== true || !b.appGroups?.includes(FOCUS_APP_GROUP)) problems.push(`${bundleId}: distribution team/entitlement/App Group mismatch`);
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.profileUuid ?? "") || !digest(b.profileSha256) || !digest(b.entitlementsSha256) || !digest(b.signerSha256) || !present(b.evidenceRef)) problems.push(`${bundleId}: exact provisioning/signing evidence required`);
    if (!Number.isFinite(Date.parse(b.expiresAt)) || Date.parse(b.expiresAt) <= now) problems.push(`${bundleId}: expired/invalid distribution profile`);
  }
  return problems;
}
