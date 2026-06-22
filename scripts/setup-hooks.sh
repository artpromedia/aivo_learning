#!/usr/bin/env bash
# One-time: point git at the committed .husky/ hooks. Avoids a husky dependency (so the
# --frozen-lockfile CI install stays untouched). Run: bash scripts/setup-hooks.sh
set -euo pipefail
cd "$(dirname "$0")/.."
git config core.hooksPath .husky
chmod +x .husky/* 2>/dev/null || true
echo "Git hooks enabled (core.hooksPath=.husky): commit-msg → commitlint, pre-commit → lint-staged."
