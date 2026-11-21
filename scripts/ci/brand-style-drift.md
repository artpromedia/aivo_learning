# Brand styling ratchet

Run `node scripts/ci/check-brand-style-drift.mjs`. The existing PR
`ci:design-system` command runs this alongside the design-system gate.

Use semantic color/type tokens and locally bundled fonts for new styling.
This intentionally small lexical guard scans TS/TSX/JS/JSX/MJS/CSS/SCSS in
web, shop, help-center, platform-admin, and mobile/src. It ignores block
comments and standalone JS comments, not string literals (CSS-in-JS and
font import strings must remain visible). It is not a CSS parser.

Rules:

- **raw-hex**: three-, six-, or eight-digit hex literals, case-insensitive.
  CSS ID selectors immediately followed by a block are not colors.
- **remote-font**: Google Fonts hosts, next/font/google, Typekit, fonts.net/
  fonts.com, and remote CSS imports whose URL contains font/typekit.
- **global-reset**: universal margin-and-padding zero resets, html/body/\*
  system-font stacks without a token variable, and normalize/reset.css imports.
  Scoped component resets, box-sizing, local font imports and tokenized font
  stacks are intentionally allowed.

Path/rule exceptions live in `allowed()`: test/spec files and
`__tests__`/`__snapshots__` paths may assert raw hex, but remote fonts and
resets there are still checked. All rules skip node_modules, .next\*, dist,
build, generated, and coverage directories; symlinks are not followed.
The Platform Admin internal-use banner already uses semantic tokens, so no
blanket banner exception is needed.

The committed baseline is keyed by file, rule, normalized match and count.
Whitespace/case and line movement do not change the allowance. An additional
copy fails, including in an already-baselined file; moving to a new file also
fails. Deletions need not update the baseline to pass (prune it when practical).
Existing counts are technical debt, not recommended styling.

For an explicitly approved baseline refresh:

```sh
node scripts/ci/check-brand-style-drift.mjs --write-baseline
git diff -- scripts/ci/brand-style-drift-baseline.json
```

Review additions rather than automatically regenerating the baseline in CI.
Fixture tests run via `node --test scripts/ci/__tests__/check-brand-style-drift.test.mjs`
and the existing ci-selftests glob.
