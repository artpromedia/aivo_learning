import { requireDistrictCompliance } from "../src/routes/district-compliance.js";
import { workforceRuntimePolicy } from "../src/routes/workforce-runtime.js";
import { workforceConfigChange } from "../src/routes/workforce-config-change.js";
import { auditedConfigRegistry, auditedConfigValidation } from "../src/routes/platform-config.js";
import { auditedFlagInventory } from "../src/routes/feature-flags.js";
import { buildApp } from "../src/index.js";
import { adminRouteReview } from "../src/lib/legacy-route-register.js";
import { retiredStaffAlias } from "../src/lib/legacy-staff-boundary.js";
import { OWNER_POLICY_GUARDS, verifyOwnerPolicyCatalog } from "../src/lib/owner-route-policy.js";
import { verifyRouteRegister, type MountedStaffRoute } from "../src/lib/verify-route-register.js";

const mounted: MountedStaffRoute[] = [];
const app = await buildApp({}, undefined, route => mounted.push(route));
try {
  await app.ready();
  const result = verifyRouteRegister(
    mounted,
    {
      districtCompliance: requireDistrictCompliance,
      runtimePolicy: workforceRuntimePolicy,
      retired: retiredStaffAlias,
      flagInventory: auditedFlagInventory,
      configRegistry: auditedConfigRegistry,
      configValidation: auditedConfigValidation,
      configChange: workforceConfigChange,
      ...OWNER_POLICY_GUARDS,
    },
    {
      testMode: process.env.ADMIN_TEST_MODE === "1" && process.env.NODE_ENV !== "production",
      release: !process.argv.includes("--inventory-only"),
    },
  );
  const catalogErrors = verifyOwnerPolicyCatalog(adminRouteReview);
  result.errors.push(...catalogErrors);
  console.log(JSON.stringify(result, null, 2));
  if (result.errors.length) process.exitCode = 1;
} finally {
  await app.close();
}
