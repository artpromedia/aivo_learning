# Frontend Starter — Phase 1 foundation (drop-in code)

Real TypeScript you copy into the new Next.js app. This is **section 1 of `PHASE-1-PLAN.md`
already implemented** — the contract + mock layer everything else builds on.

```
frontend-starter/
└── lib/
    ├── contracts/
    │   └── types.ts        ← the domain contract (the future API surface)
    └── api/
        ├── index.ts        ← one typed fn per data need, named per BACKEND-WIRING.md
        ├── fixtures.ts     ← sample data (populated / empty / error variants)
        └── useResult.ts    ← hook giving every screen loading/error/empty/success
```

## How to use it
1. Copy `lib/` into the new app.
2. In any screen/component, import from the api layer only:
   ```ts
   import * as api from "@/lib/api";
   import { useResult } from "@/lib/api/useResult";
   const learners = useResult(() => api.listLearnersForParent(userId), [userId]);
   ```
3. Render the four states (pair with the StateKit primitives). Done.

## Exercise every state
Set `NEXT_PUBLIC_MOCK_SCENARIO` to flip what the mocks return app-wide:
- `populated` (default) — full fixtures
- `empty` — every list comes back empty → see all EmptyStates
- `error` — every call fails → see all ErrorStates
This is how you QA `STATE-COVERAGE.md` before any backend exists.

## The contract = the backend spec
`contracts/types.ts` + the function signatures in `api/index.ts` ARE the API. In **Phase 2**,
freeze them (generate OpenAPI/tRPC/Zod from these types). In **Phase 3**, reimplement each
`api/*` body as a real fetch against the new backend — **signatures never change**, so the
frontend doesn't move. Functions are deliberately named after the real repo calls in
`BACKEND-WIRING.md` so the mapping is 1:1.

## Notes
- `// PHASE-3:` tags mark net-new endpoints (e.g. live feed → SSE).
- Replace sample avatars/names in `fixtures.ts` with real records.
- Add `MSW` handlers wrapping these same functions if you want network-level mocking.
