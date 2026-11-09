# [B13] SSRF and token exfiltration, 5xx error masking, curriculum authoring scope

## Gaps closed
- G-017 LTI AGS `lineitem_url` receives a minted bearer; homework OCR `fileUrl` fetched unchecked (P1)
- G-016 5xx bodies leak raw error messages incl. SQL parameters (P1)
- G-018 curriculum-svc authoring lets tenant admins mutate the global catalogue (P1)
- G-074 homework-svc and problem-session-svc have no schema validation (P2, same services)

## Prerequisites
None.

## Context
integration-svc `POST /api/lti/ags/score` (`services/integration-svc/src/routes/lti.ts:1282-1415`) accepts `lineitem_url` in the body; when no `access_token` is supplied it mints a client-credentials AGS token for the registered platform and POSTs it to `${lineitem_url}/scores` (`:1408-1415`) with no origin or https check. Callers: internal token or any TEACHER/ADMIN JWT (`requireAgsScoreAccess`, `:170-215`). The Canvas connector already enforces same-origin (`src/instructional/canvas.ts:59`, test `src/__tests__/canvas-http-safety.test.ts`). Connector base URLs (`src/routes/connectors.ts:816-838`) are https-only but any host.
homework-svc OCR: `services/homework-svc/src/services/ocr/engines/textract.ts:85-90` `fetch(input.fileUrl)` with no allowlist, private-IP block, size cap or timeout; tesseract passes URLs to the library (`tesseract.ts:81`).
Error handlers: `services/iep-svc/src/index.ts:57-66` returns `err.message` for 5xx. learning-svc (`src/index.ts:77`), homework-svc (`src/server.ts:29`), problem-session-svc (`src/server.ts:38`) register none, so Fastify's default returns `message`. assessment-svc (`src/index.ts:93-99`) shows the correct masking and explains why.
curriculum-svc `src/curriculum_svc/routes/authoring.py:36-46` `ADMIN_ROLES = {"admin","district_admin","school_admin","superadmin","engineering"}` gates global catalogue writes (`:342-600`).

## Files to read first
1. `services/integration-svc/src/routes/lti.ts`, `src/instructional/canvas.ts`, `src/routes/connectors.ts`
2. `services/integration-svc/src/__tests__/canvas-http-safety.test.ts`
3. `services/homework-svc/src/services/ocr/engines/textract.ts`, `tesseract.ts`, `index.ts`, `src/services/homework-ocr.ts`
4. `services/assessment-svc/src/index.ts:85-110` (masking pattern)
5. `services/iep-svc/src/index.ts`, `services/learning-svc/src/index.ts`, `services/homework-svc/src/server.ts`, `services/problem-session-svc/src/server.ts`
6. `services/curriculum-svc/src/curriculum_svc/routes/authoring.py`, `auth.py`

## Required changes
1. LTI AGS: resolve the platform registration for the caller's tenant first; require `new URL(lineitem_url)` to be `https:` and its origin to equal the registration's platform origin (or an origin listed in the registration's `ags_endpoints`). Otherwise 422 `{ code: "lti.lineitem_origin_mismatch" }` and never mint. Never accept `access_token` from a JWT caller (internal token only).
2. Create `packages/security/src/outbound-url.ts`: `assertSafeOutboundUrl(url, { allowHosts?, requireHttps })` that resolves DNS and rejects loopback, RFC 1918, link-local (incl. 169.254.169.254), CGNAT, IPv6 ULA and cluster DNS suffixes (`.svc`, `.cluster.local`). Use it in integration-svc connector base URL validation and anywhere the connectors fetch.
3. homework-svc OCR: remove `fileUrl` input entirely; accept only base64 bytes uploaded through the service, with a 10 MiB cap and magic-byte check for image/PDF types. If a URL path is required by a caller, accept only object-storage keys the service itself issued.
4. Error masking: add a shared `registerSafeErrorHandler(app, logger)` in `packages/observability` (or copy the assessment-svc handler) that returns `{ error: "internal_error", ref: <request id> }` for status ≥ 500 and logs the full error server-side via the safe logger. Apply to iep-svc, learning-svc, homework-svc, problem-session-svc. Keep 4xx validation messages.
5. curriculum-svc: authoring requires platform roles only (`superadmin`, `engineering`, or the platform role names identity-svc mints for platform staff; confirm in `packages/security`), or the service token. Remove `district_admin`, `school_admin`, `admin` from `ADMIN_ROLES`. If tenants need overlays, they use the existing pack-overlay routes, which must be tenant-scoped (verify; fix if not).
6. homework-svc and problem-session-svc: add Fastify JSON schemas for every route body and querystring (bounded strings, `limit` integer 1-100 default 20, `response` object with `maxProperties`).

API contract changes: `POST /api/homework-sessions/:id/upload|extract` no longer accepts `fileUrl` (verify `grep -rn fileUrl apps services` and update any caller); LTI score 422 on origin mismatch.

## Constraints
- Do not change successful LTI launch or deep-linking flows.
- Do not change success shapes.
- No new dependencies (Node `dns/promises`, `net` suffice).

## Tests to write
`services/integration-svc/src/__tests__/lti-ags-origin.test.ts`: foreign origin → 422, mint function not called; http scheme → 422; matching origin → 200.
`packages/security/src/__tests__/outbound-url.test.ts`: 127.0.0.1, 10.0.0.1, 169.254.169.254, `[::1]`, `foo.svc.cluster.local`, DNS name resolving to private IP → rejected.
`services/homework-svc/src/__tests__/ocr-input.test.ts`: `fileUrl` → 400; 11 MiB base64 → 413; text/html bytes → 415.
Error masking tests in each of the four services: forced DB error → body has no SQL, has `ref`.
`services/curriculum-svc/tests/test_authoring_roles.py`: district_admin and school_admin JWT → 403 on skill delete; service token → 200.

## Verification commands
```
pnpm --filter @aivo/integration-svc test
pnpm --filter @aivo/homework-svc test && pnpm --filter @aivo/problem-session-svc test
pnpm --filter @aivo/iep-svc test && pnpm --filter @aivo/learning-svc test
pnpm --filter @aivo/security test
cd services/curriculum-svc && python -m pytest -q
pnpm e2e:iep-canonical
```

## Definition of done
- All verification commands pass.
- No user-supplied URL can direct an authenticated outbound request to a host outside its registered origin or to a private address; no 5xx body contains a driver message.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B13`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
