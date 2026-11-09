# 09 — SSO & SCIM Administration (district/sponsor console)

Both live under District admin → Data & integrations. Backend: identity-svc (SSO), integration-svc (SCIM) — endpoints exist for platform SSO (`api/auth/sso/*`); org-level management APIs are a **documented backend requirement** where absent (15 packet A7/A8 lists them explicitly).

## SSO console (gap E)

**Layout**: status header (Enforced / Grace period / Testing / Off + since/when) → connection card → tabs: Configuration · Mappings · Test · Enforcement · History.

**Configuration**: protocol picker (OIDC | SAML). OIDC: issuer, client ID, client secret (SecretField — write-only, "Replace" never reveals), redirect URIs (copy chips), scopes. SAML: metadata URL *or* upload (validated on save w/ parsed summary), entity ID, ACS URL (copy chip), signing + encryption certificates w/ `CertificateStatus` (subject, expiry, days-left glyph; warning ≤30d, danger ≤7d), **rollover**: stage secondary cert → verify → promote (both accepted during overlap; receipted). Domain verification: add domain → DNS TXT record shown w/ copy → verify button → verified badge; unverified domains cannot be enforced. Login-domain discovery preview ("who lands on this IdP").

**Mappings**: attribute mapping grid (IdP claim → AIVO field, required rows pinned), role mapping (IdP group/claim value → org role w/ default-role fallback), group mapping, school/program assignment mapping (claim → school), unmapped-value policy (default role vs reject). Every save validates server-side and shows a diff before apply.

**Test**: "Run test login" (opens IdP in popup w/ test flag) → `SsoTestResult`: received claims table, mapped result (role, school), failures w/ per-claim diagnostics; test-user impersonation never creates a session. Required green test within the last 24h to enable enforcement.

**Enforcement** (flow #18): schedule (immediate | at datetime), grace period (SSO-or-password window, default 7d), excluded break-glass accounts (min 1 required, must have MFA; listed w/ owner ack), impact preview ("1,204 staff will require {IdP}; 3 unverified domains excluded"), reason, **step-up `org.sso`**, receipt. **Lockout prevention**: cannot enforce without ≥1 verified domain + passing test + ≥1 break-glass account; enabling shows explicit "If the IdP fails, break-glass accounts keep password sign-in" copy. **Rollback** (flow #19): one-click "Suspend enforcement" (step-up) → grace mode; auto-rollback offer when failure rate spikes (failure monitor tile). 

**History**: every change (config, mapping, enforcement) as receipts w/ before/after diff + actor + audit ref.

## SCIM console (gap F)

**Layout**: sync status header (last sync, counts, failures) → tabs: Tokens · Activity · Groups · Diagnostics · History.

**Tokens** (flows #15/#16/#17): grid (name, scope, resource classes, created, expires, last used, last source IP, status). Issue: name, scope (users | groups | both), allowed resource classes, expiry (90d default, max 365), allowed IP ranges (CIDR chips) → **step-up `org.scim`** → `OneTimeSecretDisplay`: token shown ONCE w/ blurred-until-reveal, copy button w/ confirmation ("Copied — store it now"), handling warning ("Treat as a password; AIVO cannot show it again"), continue disabled until copy confirmed. **Never redisplayed** — detail view shows prefix + fingerprint only. Rotate: issues successor w/ overlap period picker (0–30d; both valid until cutover) → same one-time display → receipt. Revoke: reason + step-up; **Emergency revoke**: immediate, no overlap, prominent danger treatment, notifies org admins, receipt flagged emergency.

**Activity**: provision/update/suspend/deprovision counts (period picker), per-user/group sync rows (server-cursor grid), failed records w/ error class + retry (single + batch retry w/ partial-success table), skipped rows w/ why.

**Groups**: unmapped-groups queue → resolve to role/school mapping (reuses SSO mapping rows) or ignore (receipted); resolution preview shows affected members count.

**Diagnostics**: last payload sample (redacted), endpoint URL + supported schema versions (copy chips), common-error explainers (401 → token expired/revoked; 403 → IP range; 409 → conflict rows link).

**History**: token lifecycle + mapping changes as receipts.

## Shared behaviors

Both consoles: read-only for narrowed district admins (ReadOnlyNotice), absent for school/SPED roles; every mutation uses lifecycle (12) + receipt (10); all copy localized incl. sponsor terminology; RTL-safe forms; secrets never in URLs, logs, or exports.
