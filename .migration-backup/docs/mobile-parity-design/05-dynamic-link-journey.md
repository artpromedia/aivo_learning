# 05 · Dynamic-link journey

Sources → parser → intent → shell:
1. push payload link / email URL / universal link / custom scheme / in-app nav → parseDeepLink (keeps fragment: today's split("#")[0] strips it — fix) → segments+query+fragment.
2. resolveDeepRoute(role, …) → RouteIntent (or WRONG_ROLE / UNKNOWN intent for recovery).
3. Shell: signed-out → stash intent (pendingDeepLink pattern) → auth → resume. Signed-in → navigate(screen, {detail: intent}) — navState re-roots the destination when learnerContext differs (existing behavior).
4. Destination fetches the record; on 403/404/410 renders the matching recovery card (board 1b) with focus on the heading.
Context survival: cold start (persisted nav v2 + pruneForRole), auth round-trip (stash), role switch (wrong-role card → switch keeps intent), backgrounding (state untouched), notification tap (same pipeline), Back (per-entry context restored).
Android app links (P-13): assetlinks patterns extend beyond /accept-invite to /parent/*, /teacher/*, /learner/*, /caregiver/*, /therapist/*, /quiz/*, /welcome/*; iOS AASA mirrors. App-not-installed → web renders the same canonical URL (universal-link fallback already works).
Staleness: intents older than 30 days (receivedAt) resolve normally but analytics-flag; expired tokens → expired card.
