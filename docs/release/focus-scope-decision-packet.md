# Focus Scope Decision — Approval Packet

This packet is for **product**, **legal**, and **accessibility** owners reviewing whether AIVO Focus is out of scope for this release. It summarizes what an out-of-scope decision means on web and mobile, what it does and does not change for accessibility, how it affects the production release certificate, and how to reverse it in a later release.

No tool generates the decision record (`docs/release/focus-scope-decision.json`). The release owner supplies the three approver names, the approval link and the date; the lead then writes the record exactly as supplied and commits it to the frozen candidate. Until that commit exists, the release remains Focus-inclusive and requires full Focus physical certification (`docs/focus/rollout.md`, §6).

---

## 1. What "Focus out of scope" means on web

- `AIVO_FEATURE_FOCUS_SESSIONS` remains **off** (`false`) in production configuration (`docs/focus/rollout.md`, §3 flag table and "Kill-switch semantics"; `packages/feature-flags/src/enterprise-flags.ts`).
- Web pods read flags from `aivo-web-flags` (`infra/k8s/web/base/feature-flags-configmap.yaml`) and backend services from `infra/k8s/base/enterprise/feature-flags-configmap.yaml` (with `billing-svc` pinning `AIVO_FEATURE_FOCUS_SESSIONS: "false"` in `infra/helm/aivo-service/values-production-billing-svc.yaml`).
- With `AIVO_FEATURE_FOCUS_SESSIONS` off, the server refuses new Focus session starts; any already-active session settles safely through its idempotent terminal path (completion, verified adult release, or lazy deadline/offline expiry). `AIVO_KILL_FOCUS` remains available as the family-wide kill switch (`docs/focus/rollout.md`, "Kill-switch semantics" and §3).
- **The decision record does not flip any flag or carry a platform-scope field.** The approval document referenced by `approvalRef` must state that web Focus remains off and native mobile Focus is excluded, and the deployed production flags and tenant overrides must be confirmed separately via the read-only read-back (`scripts/ops/focus-production-readback.mjs`; see `docs/focus/production-readback-runbook.md`).

## 2. What "Focus out of scope" means on mobile

See `docs/focus/rollout.md` (lines 42–60, "P08 scoped-release proposal") and `apps/mobile/plugins/withAivoFocus.js`:

- **Mobile store profile:** Builds use the mobile-store-contract `initial` profile (`packages/mobile-store-contract`, `MOBILE_RELEASE_PROFILES`) — Core AIVO Learning without AIVO Focus.
- **Build flags:** `AIVO_FOCUS_IOS` is off and JS Focus enablement is off. The plugin's `assertScopeFlags` check (`apps/mobile/plugins/withAivoFocus.js`, mirroring `assertReleaseScopeEnv` in `packages/mobile-store-contract/src/index.ts`) refuses half-configured builds where native and JS flags disagree.
- **Native exclusion:** `apps/mobile/plugins/withAivoFocus.js` excludes the native Focus module, its three iOS extension targets (`AivoFocusDeviceActivityMonitor`, `AivoFocusShieldConfiguration`, `AivoFocusShieldAction`), and the Family Controls / App Group entitlements from the build archive. Because the module ships `expo-module.config.future.json` instead of `expo-module.config.json`, Expo autolinking does not compile `modules/aivo-focus/ios/*.swift` into the archive when `AIVO_FOCUS_IOS` is off — leaving no dormant Family Controls code in the signed binary.

## 3. Accessibility impact

Leaving Focus out of scope **removes no accessibility requirement** for any learner, device, or profile still offered in the release (`docs/focus/rollout.md`, lines 50–51 and §6).

- Emergency exit, breaks, read-aloud, AAC, and switch-scanning are never flag-gated (`docs/focus/rollout.md`, "Kill-switch semantics").
- All existing accessibility and learner-profile release requirements for the in-scope surfaces remain unchanged.

## 4. Effect on the launch ledger and production certificate

- **Launch ledger (`scripts/release/produce-launch-ledger-block.mjs --block focus`):** Reads `docs/release/focus-scope-decision.json` directly from the frozen candidate commit via `git show` (an uncommitted working-tree file is ignored). A complete record writes the `focus` ledger block with `inclusive: false` and records `scopeDecision` (`path`, `sha256`, `approvers`, `approvalRef`, `approvedAt`). An incomplete record, invalid JSON, or a record supplied alongside `AIVO_FOCUS_EVIDENCE_JSON` fails the producer and writes nothing (`docs/focus/rollout.md`, §6).
- **Production certificate (`scripts/release/production-certificate-core.mjs`):**
  - `scopeDecisionNotApplicable` marks `focus.candidate-certification` as `NOT_APPLICABLE` (with a `scope-decision` reason) **only** when the ledger's `focus` block is bound to the candidate SHA, has `inclusive: false`, and carries a complete decision passing `focusScopeDecisionProblems`.
  - Under the certificate `OUTCOME` mapping (`scripts/release/production-certificate-core.mjs`, lines 41–60 and `OUTCOME`), a release with any `NOT_APPLICABLE` scoped condition can reach at most **`PARTIAL_SCOPED`**, never **`FULL_GO`**.
  - Without a complete, candidate-bound decision record, `focus.candidate-certification` remains required and the release cannot pass without full Focus certification evidence.

## 5. Undoing the decision (bringing Focus back)

To bring Focus back in a later release (`docs/focus/rollout.md`, §6):

1. Delete `docs/release/focus-scope-decision.json` in the new candidate commit.
2. Supply full Focus evidence (physical certification targets, external requirements such as Apple Family Controls distribution approval where applicable, and the candidate-bound `focus` ledger block).
3. Follow the staged rollout order and flag gates in `docs/focus/rollout.md` (§1–§3).

---

## 6. Empty decision record template

When all three owners have approved, commit the completed JSON as `docs/release/focus-scope-decision.json` on the frozen candidate commit and verify it locally with `pnpm focus:scope-decision:check` (`scripts/release/check-focus-scope-decision.mjs`). Every value below is a placeholder — do not commit placeholders.

```json
{
  "schema": "aivo.focus-scope-decision/v1",
  "decision": "focus-out-of-scope",
  "approvers": {
    "product": "<name>",
    "legal": "<name>",
    "accessibility": "<name>"
  },
  "approvalRef": "<link to the recorded approval>",
  "approvedAt": "YYYY-MM-DD"
}
```

### Field ownership

| Field | Value / format | Supplied by |
|---|---|---|
| `schema` | Exact string `"aivo.focus-scope-decision/v1"` | Fixed contract (`scripts/release/production-certificate-core.mjs`) |
| `decision` | Exact string `"focus-out-of-scope"` | Fixed contract (`scripts/release/production-certificate-core.mjs`) |
| `approvers.product` | Non-blank string naming the approving product owner | Product owner |
| `approvers.legal` | Non-blank string naming the approving legal owner | Legal owner |
| `approvers.accessibility` | Non-blank string naming the approving accessibility owner | Accessibility owner |
| `approvalRef` | Non-blank link or reference to the recorded approval document (stating web Focus off and native mobile Focus excluded) | Release owner (the lead writes it into the record as supplied) |
| `approvedAt` | ISO date (`YYYY-MM-DD`, not in the future) when all three approvals were recorded | Release owner (the lead writes it into the record as supplied) |
