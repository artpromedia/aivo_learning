# Legal document → surface map

Produced by the 2026-09-18 legal-alignment implementation (pack C1). Each
canonical document, every surface that renders or summarizes it, and the
metadata that binds them. The canonical content is the English markdown under
`apps/web/src/content/legal/`; everything else derives from it or from the
publication registry beside it.

Binding rule: `apps/web/src/content/legal/publication.ts` records each
document's `status`, `version`, `lastUpdated`, `contentSha256`, change
summary, and governed claim ids. `apps/web/src/lib/__tests__/legal-publication-metadata.test.ts`
fails if a document changes without its record (hash, version, date) changing,
so rendered chips/change boxes can never drift from the documents.

| Canonical document | Route | Renderer | Other surfaces that must stay in step |
|---|---|---|---|
| `privacy.md` (v2.2) | `/privacy` (legacy `/privacy-policy` normalized by `legal-markdown.tsx`) | `LegalPage` (dark confidentiality lead + summary card + question cards) | Parent privacy hub (`/parent/privacy/*`), mobile `Privacy.tsx` policy row, help-center links, app-store privacy links, claims: `no-third-party-model-training`, `virtual-brain-governance`, `encryption`, `subprocessors` |
| `terms.md` (v2.2) | `/terms` (`/terms-of-service` normalized) | `LegalPage` | Checkout/plan-selection consent line, mobile policy row, claim `pricing-trial` |
| `cookie.md` (v3.0 → C4 revises) | `/cookie` (`/cookie-policy` normalized) | `LegalPage` | `ConsentBanner.tsx` behavior + `lib/marketing/analytics.ts` inventory (must agree — pack C4) |
| `coppa.md` (v2.2) | `/coppa` (`/coppa-compliance` normalized) | `LegalPage` | Consent gates (web onboarding, BFF child-data gate, mobile onboarding), consent records (`in_app_attestation` evidence), claim `coppa-practices` |
| `ferpa.md` (v2.2) | `/ferpa` (`/ferpa-compliance` normalized) | `LegalPage` | District/DPA flows, claim `ferpa-practices` |
| `accessibility.md` (v3.0) | `/accessibility` | `LegalPage` | Claims `wcag-target`, `acr-vpat`, `accessibility-at-support` |
| `security.md` (v3.0) | `/security` | `LegalPage` | Claims `soc2-status`, `penetration-testing`, `encryption`, `mfa`, `rbac`, `backups`, `restore-testing`, `model-disclosure` |
| `trust.md` (v3.1) | `/trust` (`/trust-center` normalized) | `LegalPage` | Subprocessor table is drift-checked against `packages/subprocessor-registry` by `check-public-claims.mjs`; claim statuses from `packages/public-claims-registry`; DPA download entry (C4) |
| `delete-account.md` (v1.1) | `/delete-account` | `LegalPage` | Deletion truth UI (dataRights states), store listing pages |

Cross-cutting registries and guards:

- `packages/public-terminology` — the public engine term is
  **Aivo Adaptive Learning Engine** (renamed 2026-09-18 by owner direction;
  the prior name is deprecated and prohibited by the claims gate).
- `packages/public-claims-registry/src/records.json` — approved renderings +
  prohibited wordings; `scripts/check-public-claims.mjs` is the build gate.
- `apps/web/src/lib/legal-publication-guard.ts` — request-time draft-marker
  guard (subset of the gate); fixtures in
  `apps/web/src/lib/__tests__/legal-publication-guard.test.ts`.
- Neutral unavailable state: `LegalPage`'s `UnavailableDocument`
  (`legalX.unavailable.*` strings, 10 locales) — replaces the former
  "withheld for revision" message; the guard behavior is unchanged.
- Translations: binding documents are English-canonical; the UI shell
  (`legalX.*`) ships in all 10 locales from the design handoff.

Unresolved operational dependencies identified by C1 (no value invented):

1. **Email provider register vs implementation** — the subprocessor register
   lists Twilio (SendGrid) pending activation while `services/comms-svc`
   integrates Postmark. Owned by C4; the ledger row 6 documents it and the
   Trust Center must show the honest reconciling state until resolved.
2. **Trademark clearance of the renamed engine term** — the 2026-08-15
   terminology clearance covered the prior name; clearance of
   "Aivo Adaptive Learning Engine" is an operator action recorded in
   `docs/compliance/external-blockers.md` row 8 when it exists.
3. **Backup purge window** — `delete-account.md` publishes 90 days for
   encrypted-backup purge after primary deletion. The D3 design mock shows a
   tighter 35-day figure; the published 90-day commitment stands until the
   actual backup rotation is verified against configuration (C3/C4 retention
   reconciliation) — the conservative published value was not changed.
