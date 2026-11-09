# 04 — Admin Design System: two contexts, one token source

Tokens join `packages/design-tokens` (unified handoff W1) under an `admin` namespace; compiled to both apps' Tailwind configs. Map below = token → current implementation value (preserve).

## Shared semantic tokens

- **brand**: primary `#7C3AED`, primary-dark `#5B21B6` (both apps today)
- **fg**: ink `#0F172A`, body `#334155`, muted `#64748B`, faint `#94A3B8`
- **canvas/surface/border (internal)**: `plane-50 #F8FAFC` · `plane-100 #F1F5F9` · `plane-200 #E2E8F0` · `plane-300 #CBD5E1` (platform-admin tailwind scale — keep name)
- **canvas/surface/border (customer)**: warm set from unified 03 (`#FBF8F2` canvas, `#EBE4D8` border, white cards)
- **status**: success `#10B981`/`#047857` · warning `#F59E0B`/`#B45309` · danger `#EF4444`/`#B91C1C` · info `#0EA5E9`/`#1D4ED8`
- **internal-only**: `--internal #B91C1C` band (`bg-internal`), text always white, never used in customer app
- **environment**: production dot `#10B981` · staging `#F59E0B` · sandbox `#0EA5E9` (matches PlatformTopbar) + env chip border colors
- **permission**: read-only `#B45309`/`#FEF7E6` · narrowed `#6D28D9`/`#F3EEFE` · denied `#8A8378`/`#F1ECE2` · step-up-active `#047857`/`#ECFDF5` (matches step-up chip) · impersonation `#B91C1C`/`#FEF2F2`
- **audit**: pending `#B45309` · confirmed `#047857` · delayed `#D97706` · failed `#B91C1C`
- **danger-zone**: card border `#FCA5A5`, wash `#FEF2F2`, confirm buttons `#DC2626`
- **freshness/data-quality**: live `#047857` · stale `#B45309` · partial `#D97706` · estimated `#6D28D9` · unavailable `#64748B`
- **typography**: Fredoka headings (both, self-hosted for CSP) · Nunito body (customer) · system-ui/Nunito body (platform, dense 13–13.5px base; nav labels ≥12px)
- **spacing/radius/elevation/motion**: unified 03 scales; platform density tighter (row 44px comfortable / 36px dense)
- **breakpoints**: 320 375 390 768 820 1024 1280 1440 + 200%-zoom equivalence (design at 640–720 effective width)
- **table layout**: header 10.5px/800/upper 0.07em (existing) · row hover `primary/[0.03]` · sticky header shadow
- **chart palette**: `#7C3AED #0EA5E9 #10B981 #F59E0B #EC4899 #64748B` + non-color pattern set (solid/dashed/dotted, shape markers ●▲■◆)

## Internal control-plane context ("Plane")

Clearly internal, security-conscious, dense: mandatory red internal-use band (exists) · env + region chip always visible · step-up + impersonation chips in topbar · slate/plane neutrals, white cards, purple reserved for active nav + primary actions · danger-zone cards for destructive ops · operator role badge w/ team color (ROLES meta — keep) · **must not resemble the customer surface**: customer app never shows plane neutrals, red band, env chips; platform never shows warm canvas or org branding.

## Customer enterprise-admin context

AIVO-brand warm professional (matches existing web admin): warm canvas, white cards, calm shadows, role area label in topbar, org name + orgKind chip, school switcher where relevant. Lower density (row 52px), full localization, RTL-safe. Sponsor terminology via `org.term.*` (02).

## Decision records

1. Keep the `plane-*` scale name — it already encodes "control plane" and is deployed.
2. Fredoka stays the shared display face (already self-hosted in platform-admin for CSP); customer admin follows unified W2 (Nunito body).
3. Platform Admin remains **English-only by documented policy** (this doc is that record) — copy still centralizes into `apps/platform-admin/src/copy.ts` (A1) so the policy is reversible; customer admin uses next-intl keys (11).
4. One `AdminDataGrid` implementation per app compiled from one contract (14) — no divergence in semantics, allowed divergence in density defaults.
