---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Four-area Discovery: codebase map (re-verified at main@d5540df30)

Produced by eight independent read-only slice mappers plus a completeness critic
(2026-09-25). Each file re-verifies the review findings for its slice against
current source (file:line), maps the files/types/tables/tests involved, and
proposes an approach. **Where a map conflicts with
[`IMPLEMENTATION-CONTRACT.md`](./IMPLEMENTATION-CONTRACT.md), the contract
wins** — the critic (`maps/critique.md`) lists the 22 cross-slice conflicts
the contract resolves and 3 defects no slice owned (N-A care-team brain
summary reads an arbitrary row; N-B lesson-shell ELA θ key/scale mismatch; N-C
legacy SEL/Speech academic delivery bands survive).

| Slice | Map |
|---|---|
| P01 four-area coverage (B1, B2, v2 bank inventory) | [maps/P01.md](./maps/P01.md) |
| P02 estimation + grade precision (B3, B4, B5) | [maps/P02.md](./maps/P02.md) |
| P03 canonical profile truth (B8 truth) | [maps/P03.md](./maps/P03.md) |
| P04 lessons / chat / homework consumers (B6) | [maps/P04.md](./maps/P04.md) |
| P05 care-team read authorization (B8 auth) | [maps/P05.md](./maps/P05.md) |
| P06 web (D01) | [maps/P06web.md](./maps/P06web.md) |
| P06 native (D01) | [maps/P06native.md](./maps/P06native.md) |
| P07 certification infrastructure | [maps/P07.md](./maps/P07.md) |
| Completeness critic | [maps/critique.md](./maps/critique.md) |
