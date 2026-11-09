# AIVO — Enterprise State Coverage Matrix

The five core states (+ billing/session/confirm edges) every data surface needs to be
go-to-market ready. **`StateKit.dc.html`** holds the canonical visual pattern for each — the
backend renders the matching state per fetch outcome.

States: **L** Loading/skeleton · **E** Empty · **R** Error/retry · **P** Permission-denied · **V** Validation · **B** Billing edge · **S** Session/auth edge · **C** Destructive confirm

| Surface (file) | L | E | R | P | V | B | S | C | Notes |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| Parent Home (`ParentApp`) | ✓ | ✓ | ✓ | – | – | – | ✓ | – | Empty when learner has no activity; live-feed error |
| Parent Messages | ✓ | ✓* | ✓ | – | ✓ | – | – | – | *empty implemented; send-fail = R+V |
| Parent Reports | ✓ | ✓ | ✓ | – | – | – | – | – | Empty until first report generated |
| Parent Learners | ✓ | ✓ | ✓ | – | ✓ | – | – | ✓ | Empty = "No learners yet" (in StateKit); remove learner = C |
| Parent Sessions / Calendar | ✓ | ✓ | ✓ | – | – | – | – | – | Empty when none scheduled |
| Parent Settings · Billing | ✓ | – | ✓ | – | ✓ | ✓ | – | ✓ | Payment-failed (B), cancel (C), update card (V) |
| Parent Settings · Account/Privacy | ✓ | – | ✓ | – | ✓ | – | – | ✓ | Delete account = C; form saves = V |
| Notifications / Recommendations | ✓ | ✓ | ✓ | – | – | – | – | ✓ | Empty = "all caught up"; deny = C |
| Onboarding (Assessment→PIN) | ✓ | – | ✓ | – | ✓ | – | ✓ | – | Field validation each step; expired session = S |
| AcceptInvite | ✓ | – | ✓ | ✓ | – | – | ✓ | – | Expired/used invite = R; wrong account = P |
| Learner app / tutor surface | ✓ | ✓ | ✓ | ✓ | – | – | ✓ | – | Locked expansion tutor = P; no entitlement = E |
| LearnerProfile (IEP etc.) | ✓ | ✓ | ✓ | ✓ | – | – | – | – | Empty per tab until data exists |
| Teacher / Therapist / Caregiver | ✓ | ✓ | ✓ | ✓ | ✓ | – | ✓ | ✓ | Caregiver billing/privacy = P (parent-only, in StateKit) |
| Admin (Platform/District/School) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Tables empty/loading; RBAC = P; bulk actions = C |
| Auth | ✓ | – | ✓ | – | ✓ | – | ✓ | – | Wrong password (V/R); locked account; timeout (S) |
| Marketing / Footer | – | – | ✓ | – | ✓ | – | – | – | 404 (in StateKit); newsletter/contact form = V |

## Implementation note
- The pattern is proven live in **ParentApp → Messages** (empty branch per tab). Replicate that
  shape — a sibling `<sc-if value="{{ xEmpty }}">` before each `<sc-for>` list, plus loading/error
  branches driven by fetch status — on every surface above.
- In production: each data hook returns `{ status: 'loading'|'error'|'success', data }`; render
  Loading → (error? Error : data.length ? List : Empty). Permission is a route-guard outcome.
- All copy is in `StateKit.dc.html`; lift to `next-intl` keys alongside the rest.
