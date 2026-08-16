/**
 * BREAK-GLASS: flip ONE user's MFA method back to email OTP.
 *
 * For the operator lockout where an account has mfa_method='totp' but the
 * authenticator enrollment (and its recovery codes) are lost: login then
 * challenges for an app code nothing can produce. This clears the TOTP
 * enrollment so the next sign-in challenges via email OTP instead.
 *
 * Scope and safety:
 *   - touches exactly one row, matched by lowercased email;
 *   - requires cluster credentials to run at all (kubectl exec into the
 *     identity pod) — the same trust level as psql against the users table;
 *   - never prints secrets; the address is masked in output;
 *   - does NOT touch WebAuthn passkeys (a passkey remains the stronger
 *     factor and still wins challenge selection when STRONG_MFA is on);
 *   - does NOT write audit_events directly — rows there are hash-chained
 *     and an out-of-band insert would break chain verification. The kubectl
 *     audit log is the accountability trail for this action.
 *
 * Usage (from a machine with prod kubectl):
 *   kubectl -n aivo-prod exec -i deploy/identity-svc -- \
 *     env "RESET_MFA_EMAIL=person@example.com" \
 *     sh -c 'cd /app && node --input-type=module -' \
 *     < scripts/ops/reset-user-mfa-to-email.mjs
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import * as fs from "node:fs";
import * as path from "node:path";

// Same driver resolution the email-rail diagnosis uses: pnpm deploy does not
// hoist transitive deps, so scan the virtual store before giving up.
function resolvePostgres() {
  const roots = [...new Set([process.cwd(), "/app"])];
  for (const r of roots) {
    try {
      return createRequire(path.join(r, "package.json")).resolve("postgres");
    } catch {
      /* next strategy */
    }
  }
  for (const r of roots) {
    const store = path.join(r, "node_modules", ".pnpm");
    let entries = [];
    try {
      entries = fs.readdirSync(store);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.startsWith("postgres@")) continue;
      try {
        return createRequire(
          path.join(store, entry, "node_modules", "_resolve_anchor.js"),
        ).resolve("postgres");
      } catch {
        /* keep scanning */
      }
    }
  }
  throw new Error("cannot locate the postgres driver in this pod");
}

const email = (process.env.RESET_MFA_EMAIL ?? "").trim().toLowerCase();
if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
  console.error(
    "reset-user-mfa-to-email: RESET_MFA_EMAIL is missing or not a plausible address",
  );
  process.exit(1);
}
const mask = (e) => `${e.slice(0, 2)}***@${e.split("@").pop()}`;

const { default: postgres } = await import(
  pathToFileURL(resolvePostgres()).href
);
const sql = postgres(process.env.DATABASE_URL ?? "", {
  max: 1,
  idle_timeout: 3,
  connect_timeout: 10,
});

try {
  const [before] = await sql`
    SELECT id, mfa_enabled, mfa_method,
           totp_secret_encrypted IS NOT NULL AS has_totp_secret
    FROM users WHERE lower(email) = ${email} LIMIT 1`;
  if (!before) {
    console.error(`no user found for ${mask(email)} in this database`);
    process.exit(1);
  }
  console.log(
    `before: ${mask(email)} mfa_enabled=${before.mfa_enabled} mfa_method=${before.mfa_method} totp_enrolled=${before.has_totp_secret}`,
  );
  if (before.mfa_method !== "totp" && !before.has_totp_secret) {
    console.log(
      "nothing to reset — the account already challenges via email OTP",
    );
    process.exit(0);
  }
  await sql`
    UPDATE users
    SET mfa_method = 'email', totp_secret_encrypted = NULL, updated_at = now()
    WHERE id = ${before.id}`;
  console.log(
    `after:  ${mask(email)} mfa_method=email totp_enrolled=false — next sign-in sends an email OTP`,
  );
} finally {
  await sql.end({ timeout: 3 });
}
