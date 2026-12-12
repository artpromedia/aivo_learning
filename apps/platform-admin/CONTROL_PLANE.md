# Control plane review

This is the Gate P3 review for the Next.js application. The contracts in #576 precede the frontend. Design and proposed service policies are in #575. No new service endpoint, migration, production setting, or role grant ships in this slice.

## Local review

Use the same workspace dependencies, built packages and local identity settings as the existing console. From the repository root, run the existing app once per flag configuration. Restart between runs.

```sh
AIVO_PLATFORM_CONTROL_PLANE_V2=false pnpm --filter @aivo/platform-admin dev
AIVO_PLATFORM_CONTROL_PLANE_V2=true pnpm --filter @aivo/platform-admin dev
```

Use the local origin on port 3200. Only the exact server value `true` enables the new design. A query string or a public environment variable cannot opt in. To roll back, unset it or set it to `false` and restart. Leave Cloudflare Access, session, cookie and identity settings intact.

## Sign-in review

| Existing environment or state | Expected behavior |
| --- | --- |
| Flag off | Existing login and verification frame |
| Optional SSO, complete settings | Work sign-in and password entry, with a password visibility control |
| Optional SSO, incomplete settings | Work email and password, with an explanation of SSO availability |
| Required SSO | Only the staff identity-provider path. An outage shows a retry action. A direct visit to /login/mfa returns to /login |
| Existing second-factor challenge | The server selects email, authenticator, or passkey. Only email offers resend. Switching to recovery clears the entered code |
| Verified platform session | Both login pages redirect to /platform |
| Arabic | The frame and controls mirror. Verification digits stay left-to-right |

Use an authorized test identity and a non-production provider for an end-to-end authentication check. Do not submit credentials to a design preview. Rendering a factor screen alone cannot prove identity verification.

## Operator review

| Entry point | Check |
| --- | --- |
| /platform | Compare all nine existing roles, the period selector, keyboard chart inspection, tables, source ages and unavailable reads. Failed reads must not produce zeroes |
| Navigation | Inspect server-rendered links, drawer, command palette, keyboard dismissal, and density. An unauthorized console or action must be absent |
| /platform/tenants?records=1 | Review verified directory entries. An exact lookup outside the current evidence needs B2 |
| /platform/access?records=1 | Inspect platform operator rows. Workforce grants, sessions and audit stay under their own authorization |
| /platform/learners | Withhold learner context without a verified case and subject binding |
| /platform/intel | Inspect permitted stages, source evidence, license and audit access. Unsupported summaries must describe the missing source |
| /platform/notifications | The new route and shell must never request the old cross-source feed |
| Support session | Confirm the active actor, target, expiry, and self-stop response in an authorized session. Customer Care must not see impersonation |

Density and visible columns are temporary. Cross-tab session freshness, authenticated journeys, live identity-provider behavior, assistive technology review and the full database suite require separate verification. Do not enable the rollout on the strength of unit tests alone.

## Service dependencies

| Item | What remains |
| --- | --- |
| B10a, B8 | Filter events by source before pagination or counts. Review the existing feed independently |
| B2, B4, B1 | Provide exact tenant projections, case-bound learner context and authorized record search |
| B10d, B10e, B10f, B10g | Verify subscription, notice, independent review and support mandate requirements with each owner before enabling the corresponding operation |
| B3 | Persist private preferences and opt-in history |
| B10b, B10i, B7 | Obtain attestations from both policy owners, redacted evaluation evidence and independently scoped stage summaries |
| B5 | Reuse existing workforce reads within the workforce boundary |
| B6, B9, B10c, B10h | Deferred or omitted from this build |

Keep service work separate, with the tests and frontend integration for each approved item. The shared schemas do not grant authority or prove a source is configured.
