# Native admin assessment

**Status: outstanding — no authorized native administrator workspace.**
School, district, sponsor-organization and Platform Admin identities are not
native workspace roles. The browser consoles do not count as native parity.

| Contract checked                                                                                                                         | Finding                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/mobile/src/navigation/destinations.ts`, `apps/mobile/src/navigation/destinationContracts.ts`, and `apps/mobile/src/routeParity.ts` | Only learner, parent, caregiver, teacher and therapist have registered native destinations. An admin URL has no native destination. The navigation helper's fallback for an unknown role is not an authorization grant.                                                                                                                                                                                     |
| `apps/mobile/src/auth.ts`, `clerkExchange.ts`, `jwt.ts` and `App.tsx`                                                                    | A shared role or an identity/available-roles claim can name an admin, including the existing sponsor-to-district mapping. Neither the claim nor that mapping supplies native authorization, tenant scope, or admin destinations. The signed-in shell denies roles without registered native parity instead of mounting a family workspace. No role, credential override or local permission path was added. |
| `apps/mobile/eas.json`, `app.config.js`, `.github/workflows/mobile-release.yml`                                                          | Development, preview, production and production-focus-future ship the same mobile client. Focus and distribution settings are not admin eligibility; no separate admin binary is declared here.                                                                                                                                                                                                             |
| `services/identity-svc/src/lib/platform-authz.ts` and `apps/platform-admin`                                                              | The Platform Admin control plane has its own authorization boundary. Its web console and internal-use banner are outside the native surface.                                                                                                                                                                                                                                                                |

## Owners and acceptance

- **Identity / School and District Platform:** Decide supported device and
  distribution policy. If native is approved, define server-verified role,
  tenant/school scope, revocation, audit and step-up requirements for each
  permitted operation. Demonstrate that a permitted school can be accessed
  and a second, ungranted school is denied.
- **Platform Admin / Security:** Confirm whether the internal control plane
  remains browser-only. If native access is required, separately approve an
  internal distribution and staff-identity contract; verify environment scope,
  read-only permissions, step-up and an audit receipt on a test operation.
- **Mobile:** After those contracts exist, register only approved destinations
  and links for the designated binary. Verify denied and expired sessions,
  offline behavior, role/tenant change and logout clearing prior data, and
  real authorized entry and return journeys on iOS and Android. Until then,
  keep administrator work in the existing authorized browser consoles.
