# Supply-chain & repo hygiene (P2)

Hardens the repo's supply chain and developer workflow on top of the existing green-gate CI
(`ci.yml`: typecheck · lint · test · build). Ported/adapted from `aivo-virtual-brain`.

## CI workflows (`.github/workflows/`)
| Workflow | Gate | Notes |
|---|---|---|
| `sbom-sign.yml` | SBOM + signing | Syft generates **SPDX + CycloneDX** SBOMs (`.syft.yaml`), Cosign **keyless-signs** them (Sigstore OIDC — `id-token: write`, no stored keys). Artifacts uploaded 90 days. |
| `gitleaks.yml` | Secret scan | Fails on any detected credential (`.gitleaks.toml`; demo creds allowlisted). |
| `security.yml` → `dependency-review` job | Dep risk | Fails a PR adding a **high**-severity vuln or denied license (feeds `security-gate`; the standalone `dependency-review.yml` duplicate was removed 2026-11-04). |
| `commitlint.yml` | Conventional Commits | Lints PR commits (same rule as the local `commit-msg` hook). |

## Dependency automation
`renovate.json` — OSV-prioritized security PRs (any-time), grouped Node/Python ecosystems, weekly
lockfile maintenance, majors gated behind the dependency dashboard; toolchain majors (turbo/next/
drizzle/vitest/commitlint) blocked. Enable by installing the Renovate GitHub app.

## Local commit hooks (no new dependencies)
To keep the existing `pnpm install --frozen-lockfile` CI untouched, hooks are **not** wired via a
`husky` dependency. Instead the committed `.husky/` hooks run their tools through `npx`, and you opt in
once per clone:

```
pnpm run setup:hooks   # sets git core.hooksPath=.husky
```

- `commit-msg` → `commitlint` (Conventional Commits) via `@commitlint/config-conventional`.
- `pre-commit` → `lint-staged` (`.lintstagedrc.json`) — formats staged `*.md/*.yml/*.yaml` with
  Prettier only (no TS reflow, so it won't fight the codebase's hand-formatting).

CI enforces the commit convention regardless of local setup (`commitlint.yml`), so the gate holds
even if a contributor skips `setup:hooks`.

## Follow-ups
- Add image-signing to a future `release.yml` once services publish container images (the Cosign
  keyless pattern in `sbom-sign.yml` extends directly to `cosign sign <image>`).
- When the team adopts a workspace-wide formatter, move `husky`/`commitlint`/`lint-staged` into
  `devDependencies` + a `prepare` script and refresh the lockfile (replacing the `npx`/`setup:hooks` path).
