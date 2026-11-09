# GitHub association

repo: artpromedia/AIVO-LEARNING-ENTERPRISE-READY
branch: main

## Last sync
date: 2026-08-31T20:01:11Z

### Updated in this project
- Read design-token source (packages/design-tokens/tokens.json) and apps/web tailwind mapping
- Read adaptive-profile schema, brain provenance rules, ADR-0014 baseline readiness
- Read family-svc invitation/relationship status contracts
- Added 09 Code Alignment canvas mapping designs → tokens & API fields

## Screen map
| Project screen | Repo files it was built from / maps to |
|---|---|
| 00 Journey Hub.dc.html | docs/adr/0014-baseline-readiness-and-ai-content-delivery.md (status grammar, provenance labels) |
| 01 Family Setup.dc.html | services/assessment-svc readiness resolver (ADR-0014), packages/design-tokens/tokens.json (status.*, session.*) |
| 02 Assessment and Care Team.dc.html | services/family-svc/src/lib/contribution-status.ts, src/routes/access-grants.ts, src/routes/collaboration.ts, src/lib/relationship-outbox.ts |
| 03 Records Import.dc.html | docs/adr/0007-canonical-iep-and-therapist-data.md (not yet read), services/iep-svc (claims pipeline), docs/brain-profile-provenance.md (iep_document source chip) |
| 09 Code Alignment.dc.html | packages/design-tokens/tokens.json, apps/web/tailwind.config.ts, docs/adaptive-learning/adaptive-profile-schema.md, docs/brain-profile-provenance.md, docs/adr/0014 |
