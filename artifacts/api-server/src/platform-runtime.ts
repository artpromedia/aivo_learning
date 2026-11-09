import { platformRuntime } from "../../../scripts/platform-runtime.mjs";

// Runs before importing staff modules. No schema changes or service startup here.
if (process.env.NODE_ENV !== "production") {
  const runtime = platformRuntime();
  const allowed = new Set(["PLATFORM_SESSION_KEY", "INTERNAL_SERVICE_KEY", "AIVO_INTERNAL_SECRET",
    "JWT_PRIVATE_KEY", "JWT_PUBLIC_KEY", "JWT_KEY_DIR", "IDENTITY_SVC_URL", "ADMIN_SVC_URL", "BILLING_SVC_URL"]);
  for (const [key, value] of Object.entries(runtime)) {
    if (allowed.has(key) && value !== undefined && !process.env[key]) process.env[key] = value as string;
  }
}
