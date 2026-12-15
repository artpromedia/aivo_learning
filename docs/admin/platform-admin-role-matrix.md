# AIVO platform administration · Role and workspace matrix

**Gate P2 · Design**  
Source revision `05f14d466326d62e0383aab9560ea9437d6628f5` in `artpromedia/aivo_learning`.

The nine families below are the existing platform console families. Each table describes the maximum that the console registry permits. The owning service may refuse a read or allow a narrower operation. A verified workforce assignment remains separate.

## Workspace overview

Each pair gives **read-only keys / manage keys**. A manage key also allows the operator to view that console after the read check. A dash means the role has no console in that group. A key is counted once even if several pages use it. The Intelligence overview and ten stages account for eleven keys under AI and models. Settings is a separate personal destination.

| Family | Wire role | Command | Customers | Revenue | Learning and content | AI and models | Trust | Platform |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Super Admin | `PLATFORM_ADMIN` | 2 / 3 | 0 / 6 | 0 / 7 | 1 / 8 | 0 / 14 | 0 / 6 | 1 / 4 |
| DevOps | `DEVOPS` | 3 / 2 | – | – | 1 / 0 | 14 / 0 | 2 / 0 | 2 / 1 |
| Engineering | `ENGINEERING` | 5 / 0 | – | – | 1 / 0 | 14 / 0 | 2 / 0 | 3 / 0 |
| Finance | `FINANCE` | 2 / 0 | 1 / 0 | 0 / 7 | – | – | 2 / 0 | 1 / 0 |
| Sales | `SALES` | 2 / 0 | 0 / 4 | 7 / 0 | – | – | – | 1 / 0 |
| Marketing | `MARKETING` | 2 / 0 | 1 / 0 | 0 / 1 | 5 / 0 | 3 / 0 | – | 1 / 0 |
| Security | `SECURITY` | 3 / 0 | 1 / 0 | – | 1 / 0 | 11 / 3 | 1 / 5 | 2 / 0 |
| Support | `SUPPORT` | 3 / 0 | 2 / 1 | – | – | – | 2 / 1 | 1 / 0 |
| Customer Care | `CUSTOMER_CARE` | 2 / 0 | 2 / 1 | – | – | – | 1 / 0 | 2 / 0 |

## How the decision is made

1. Resolve the credential family, session, environment and wire role on the server. An unknown role has no console access. An explicit empty permission list remains empty. Only an absent list can fall back to the baseline role grants.
2. Intersect `ROLE_ACCESS` with the read permission in `NAV_PERMISSION`. Apply the same check to child links, dashboard sources, palette entries, search records, notification rows and shortcuts. Omit anything the operator may not use.
3. For a change, require the manage entry plus `NAV_MANAGE_PERMISSION`. Where a distinct manage permission is absent, the current helper uses the read permission as a coarse check. That fallback grants no operation by itself. Apply owner policy, target scope, action-specific permissions and current proof again. Unknown operations fail closed.
4. A permitted read with insufficient change authority shows the evidence and a notice naming what management would permit. Never send a disabled mutation, shortcut, title or concealed action. If an open grant is revoked, remove protected details and clear drafts. A step-up timeout alone preserves the current form in memory until revalidation.

The [route map](platform-admin-route-map.md) lists child-page restrictions. Consult the tables below for exact console keys. **R** means read only, **M** means management may be available, and **–** means absent. The permission column gives the read check followed by the manage check where applicable. “Same” means the same coarse permission applies. A wildcard is a literal `Permission.All` requirement.

### Command

| Console key | Read → manage | Super Admin | DevOps | Engineering | Finance | Sales | Marketing | Security | Support | Customer Care |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `overview` | `platform:read` | R | R | R | R | R | R | R | R | R |
| `system-health` | `platform:read` → `jobs:manage` | M | M | R | – | – | – | – | – | – |
| `status-page` | `platform:read` → `*` | M | R | R | – | – | – | R | R | R |
| `jobs` | `jobs:read` → `jobs:manage` | M | M | R | – | – | – | – | – | – |
| `notifications` | `platform:read` | R | R | R | R | R | R | R | R | R |

### Customers

| Console key | Read → manage | Super Admin | DevOps | Engineering | Finance | Sales | Marketing | Security | Support | Customer Care |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `tenants` | `tenant:read` → `tenant:write` | M | – | – | R | M | R | – | R | R |
| `provision` | `tenant:write` → same | M | – | – | – | M | – | – | – | – |
| `pilots` | `tenant:read` → `tenant:write` | M | – | – | – | M | – | – | – | – |
| `leads` | `platform:read` → same | M | – | – | – | M | – | – | – | – |
| `learners` | `learner:read` → `user:manage` | M | – | – | – | – | – | R | R | R |
| `support` | `support:read` → `support:manage` | M | – | – | – | – | – | – | M | M |

### Revenue

| Console key | Read → manage | Super Admin | DevOps | Engineering | Finance | Sales | Marketing | Security | Support | Customer Care |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `billing` | `billing:read` → `billing:manage` | M | – | – | M | R | – | – | – | – |
| `subscriptions` | `billing:read` → `billing:manage` | M | – | – | M | R | – | – | – | – |
| `seats` | `tenant:read` → `billing:manage` | M | – | – | M | R | – | – | – | – |
| `coupons` | `billing:read` → `billing:manage` | M | – | – | M | R | – | – | – | – |
| `campaigns` | `price_campaigns:read` → `price_campaigns:draft` | M | – | – | M | R | M | – | – | – |
| `padwaitlist` | `billing:read` → `billing:manage` | M | – | – | M | R | – | – | – | – |
| `collaboration-limits` | `billing:read` → `billing:manage` | M | – | – | M | R | – | – | – | – |

### Learning and content

| Console key | Read → manage | Super Admin | DevOps | Engineering | Finance | Sales | Marketing | Security | Support | Customer Care |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `learning-evidence` | `platform:read` | R | – | – | – | – | – | – | – | – |
| `content` | `content:manage` → same | M | – | – | – | – | R | – | – | – |
| `content-sufficiency` | `content:manage` → same | M | – | – | – | – | R | – | – | – |
| `item-bank` | `content:manage` → same | M | – | – | – | – | R | – | – | – |
| `corrections` | `content:manage` → same | M | – | – | – | – | R | – | – | – |
| `curriculum-mappings` | `content:manage` → same | M | – | – | – | – | R | – | – | – |
| `curriculum-ops` | `platform:read` → `*` | M | – | – | – | – | – | – | – | – |
| `generation-health` | `ai:read` → same | M | R | R | – | – | – | R | – | – |
| `continuity` | `*` → same | M | – | – | – | – | – | – | – | – |

### AI and models

| Console key | Read → manage | Super Admin | DevOps | Engineering | Finance | Sales | Marketing | Security | Support | Customer Care |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `tutor-ops` | `ai:read` → `*` | M | R | R | – | – | R | R | – | – |
| `model-readiness` | `ai:read` → same | M | R | R | – | – | R | R | – | – |
| `ai-governance` | `ai:read` → `security:write` | M | R | R | – | – | R | M | – | – |
| `intel-overview` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-sources` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-sync` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-review` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-licenses` | `platform:read` → `compliance:manage` | M | R | R | – | – | – | M | – | – |
| `intel-datasets` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-campaigns` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-evals` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-deployments` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-policy` | `platform:read` → same | M | R | R | – | – | – | R | – | – |
| `intel-alerts` | `platform:read` → `security:write` | M | R | R | – | – | – | M | – | – |

### Trust

| Console key | Read → manage | Super Admin | DevOps | Engineering | Finance | Sales | Marketing | Security | Support | Customer Care |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `security` | `security:read` → `security:write` | M | – | – | – | – | – | M | – | – |
| `compliance` | `compliance:read` → `compliance:manage` | M | – | – | R | – | – | M | – | – |
| `audit` | `audit:read` → `audit:write` | M | R | R | – | – | – | M | – | – |
| `impersonation` | `platform:read` → `impersonation:start` | M | – | – | – | – | – | M | M | – |
| `exports` | `platform:read` → same | M | – | – | R | – | – | M | R | – |
| `focus-ops` | `platform:read` → `device:manage` | M | R | R | – | – | – | R | R | R |

### Platform

| Console key | Read → manage | Super Admin | DevOps | Engineering | Finance | Sales | Marketing | Security | Support | Customer Care |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `feature-flags` | `feature_flags:read` → `feature_flags:write` | M | M | R | – | – | – | – | – | – |
| `platform-config` | `feature_flags:read` → `security:write` | M | R | R | – | – | – | R | – | – |
| `emails` | `platform:read` → `security:write` | M | – | – | – | – | – | – | – | – |
| `integrations` | `platform:read` | R | R | R | R | R | R | R | R | R |
| `access` | `user:read` → `role:grant` | M | – | – | – | – | – | – | – | – |

### Operator menu

All nine families have personal `settings` management in `accessLevel`, subject to `platform:read`. Scope actions to the current account. Webhooks additionally need `security:write` and the owner’s affirmative decision. Check API key authority independently. Language and sign out belong here. The nine-family map cannot promote a workforce credential.

## Where the owner narrows access

Use these checks when deciding which links, panels and commands to send. Page evidence is relative to `apps/platform-admin/src/app/platform`. For an authorized page with a refused read, use `permission_limited` with null data. An operator who lacks page authority receives no route entry.

| Area | Decision and evidence |
|---|---|
| Command | `system-health/page.tsx` is observational. DevOps can work in Jobs but cannot post to the public status page. The current notification source combines incident and audit data. Only admit evidence after B10a filters it. The proposed first projection has no eligible source for Sales, Marketing, Finance, Support or Care. Do not imply those operators have read all events. |
| Tenants and Learners | Sales and Super Admin can reach Provision. Finance, Marketing, Support and Care can inspect permitted tenant facts only. Sales holds the Pilots key (manage, D18 T3); Finance has none. A permission to see Learners cannot revive the retired list, detail or profile reads in `services/admin-svc/src/routes/platform.ts:1026–1080`. B4 needs an independent assigned-case decision. |
| Sales and Finance | `leads/[leadId]/deal/page.tsx` and `billing/page.tsx` keep quote issue and commercial authorization distinct. Sales can issue a quote with `sales:manage` and `quote:issue`. Finance uses the order queue under Billing with `sales:read`, `billing:manage` and `order:authorize`. No Leads link for Finance. The readiness child always passes false for management and creation. |
| Revenue exceptions | `lib/platform-api/service-cost-access.ts` admits only Super Admin and Finance. The seat-limit PATCH requires `tenant:write` in `services/admin-svc/src/lib/owner-route-policy.ts:473`. Finance lacks it. Sales can only read Seats. Marketing may draft price campaigns. Publishing or revoking requires billing management and `pricing:publish`. |
| Learning and content | The common entry permission for Content, Corrections, Sufficiency, Item bank and Curriculum mappings is `content:manage`. Removing it closes those consoles. Do not invent a reader role. `generation-health/page.tsx` currently derives rollback from Feature flags alone. Keep the DevOps read-only page free of change controls. Recheck both gates for a change in that context. |
| Tutor and model evidence | `services/tutor-svc/src/routes/agentOps.ts:213–259` checks human readers for `ai.read`. Human writes require Super Admin and operation-specific proof. Model readiness and AI governance currently present read-only evidence. Separate model-program grants to DevOps or Security do not override a read-only console. |
| Intelligence | `lib/rbac/intel.ts` maps Super Admin to all eight capabilities, Security to `license.decide` only, and DevOps and Engineering to read-only auditors. Unmapped families lack the relevant console. The four specialist personas have no authenticated assignments. Omit their controls. Identity checks `curriculumSources.manage` even on source reads in `services/identity-svc/src/routes/platform-curriculum-sources.ts:71–82`. `intel/deployments/page.tsx` keeps promote, rollback and kill on the service-only path. Never substitute a service credential for a person. |
| Trust and privacy | Finance can read Compliance but cannot obtain management evidence bundles. Privacy requests and jobs use the Compliance page key. The DSAR processor rule in `services/data-governance-svc/src/routes/context.ts:56–61` permits platform and district administrators. Only Super Admin can qualify through this platform app. `privacy/jobs/page.tsx` also tests the wire role for changes. No implicit child access for Security or Finance. A separate workforce privacy mandate stays separate. |
| Support and Customer Care | Both may handle scoped support tickets. Remove all impersonation labels, commands, counts, links and payloads for Care. Support, Security and Super Admin still need the verified case session, consent where required, purpose and current proof. A platform role alone fails `services/identity-svc/src/routes/impersonation.ts:203–246`. Security lacks Tenants. Never reproduce the unchecked Tenants shortcut in `impersonation/page.tsx`. Keep active sessions visibly marked until ended. |
| Exports and Focus | Finance and Support can inspect eligible export jobs without mutation controls. For Super Admin and Security, check each dataset, field policy, proof and download separately under `services/data-governance-svc/src/routes/export-jobs.ts`. Focus writes require both `device:manage` and `focus:release`. |
| Platform | The integration fleet is read only. Providers independently require `integrations:manage`, held by Super Admin by default. `services/admin-svc/src/routes/feature-flags.ts:89–96` serves audited workforce inventory and retires the old PATCH. Do not offer legacy edits or create a flag. Inviting an operator additionally requires `staff:provision` under `access/page.tsx`. Check B5 mandates separately for grants, sessions and audit events. |

## Verification and release checks

The comparison used `apps/platform-admin/src/lib/rbac/roles.ts` for the nine wire mappings, role access, visibility and management permissions. It checked `lib/rbac/nav.ts`, `lib/auth/console.ts`, the registered URLs, the page guards and `packages/security/src/permissions.ts` for the role defaults. All **468** role and navigation-key pairs were classified. Every listed read or management entry has its corresponding coarse baseline permission or wildcard. This does not prove service access or successful execution. Settings is the separately handled 53rd key.

For the implementation, test all nine roles with baseline grants, a narrowed bag, an explicit empty bag and an expired or revoked grant. Check the initial HTML and serialized properties as well as the palette, direct URL, BFF and owner route. Verify that a reader cannot submit by replaying a manager’s request. Check that test-only pages and synthetic specimens cannot leak into production. Re-run after any change to roles, wire permissions, page guards or source policy.
