# State vocabulary & state matrix

## Per-area coverage states (P01 canonical vocabulary → chip)
| Server state | Chip label | Tokens (bg / fg) | Where shown |
|---|---|---|---|
| `not_started` | Not started | slate-100 / slate-600 | bundle section, card header |
| `assessing` | Assessing | violet-50 `#F5F3FF` / `#6D28D9` | 1b SEL |
| `sufficient` | Sufficient evidence | emerald-50 `#ECFDF5` / `#047857` | 1a |
| `provisional` | Provisional | amber-50 `#FFFBEB` / `#B45309` | 1b Math |
| `insufficient` | Not enough evidence | amber-50 / `#B45309` | 1b Writing |
| `inaccessible` | Inaccessible on device | orange-50 `#FFF7ED` / `#C2410C` | — |
| `unsupported` | Unsupported | orange-50 / `#C2410C` | — |
| `deferred` | Deferred | orange-50 / `#C2410C` | 1b Speech |
| derived: evidence older than policy window | Stale evidence | amber-50 / `#B45309` | 1c Math |
| derived: `contradictions[]` touches the field | Sources differ (per skill, not per area) | orange-50 / `#C2410C` | 1c SEL |

Rules: unknown never renders as 0%, red, or blank. Red (`#FEF2F2`/`#B91C1C`) is reserved for service failure, never learner performance. Subdomain states (reading, writing) roll up to a two-part area label ("Reading sufficient · writing provisional"), never to a single averaged word.

## Precision states (`PlacementPrecisionLabel`)
| Condition | Label | Tokens |
|---|---|---|
| `calibration === "point"` AND `uncertainty` finite AND pinned artifact | Point · calibrated scale (test-only contract until a production artifact is approved) | indigo `#EEF2FF` / `#4338CA` |
| `calibration === "band"` with `bandLabel` | Range · provisional band | `rgba(124,58,237,.10)` / `#5B21B6` (existing bandChip) |
| otherwise | Not yet measured | slate-100 / slate-600 |

## Governance / revision states (`ProfileRevisionBanner` + chips)
approved-governing (green chip in header) · newer-pending (amber banner, governing stays) · changes-requested (amber chip + mono receipt) · acknowledged (green chip + receipt) · superseded-on-acknowledge (409 → refetch + amber line) · professional-review pending/approved/rejected/not-required (existing keys).

## Screen-level states (all rendered on 1k / 1f / 1g)
| State | Rendering | Notes |
|---|---|---|
| Initial loading | spinner `role=status aria-live=polite` + skeleton rows | no layout shift on resolve |
| No baseline | empty card "No learning profile yet" + Start Discovery Adventure | Free plan; success(null) from SVC_404 |
| Partial subject coverage | 1b — pending/deferred bodies inside the affected cards | never fabricate |
| Band precision only | 1b | |
| Point precision supported | 1a (fixture marked test-only) | |
| Access barrier / incomplete | Speech deferred body, "not counted as wrong" | |
| Stale evidence | amber clock note + Refresh CTA | policy window is server-supplied |
| Service unavailable + retry | cloud-off card, Try again, `Ref AIVO-FLP-503` | lessons keep last approved revision server-side |
| Pending newer revision | banner | governing resolved directly, not via last-10 rows |
| Approved governing revision | header chip | |
| Changes requested | chip + receipt; actions hidden | |
| Access revoked / narrowed | lock card; cached data cleared | field-tier projection changes API response |
| Wrong learner (deep link) | user-x card; no silent learner swap | |
| Offline last-synced | amber wifi-off banner with sync time; ack queued pinned to revision | |
| Conflicting evidence | two source tiles side by side; "never averaged" | |

## Learner-state language (learner surfaces only)
Done · Paused — pick up anytime · Not started yet. Never "behind", "low", "gap".
