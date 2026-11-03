# Web subject-screen capture harness

Run from the repository root with Node 24 after starting the web app with the
design-system gate enabled:

```sh
source ~/.nvm/nvm.sh && nvm use 24
AIVO_SHOW_DESIGN_SYSTEM=1 pnpm --filter @aivo/web dev -- --port 3000
node docs/subject-screens/harness/capture-web.mjs \
  --base-url http://localhost:3000 \
  --out /home/ubuntu/p1a/out/shots-gallery \
  --patterns all --registers prek2,g35,g68,g912 \
  --widths 375,834,1440,320x568,820x1180 \
  --levels STANDARD --locales en --axe
```

`--patterns` accepts `all`, a comma-separated list of card IDs
(`kit-frame,band-fracline,stage-register`), or a group (`kit`, `band`, `stage`,
`domain`). The `domain` group expands to every schema-backed domain card.
Use `--registers`, `--widths`, `--levels`, and `--locales` to select capture
states. `--ls`, `--rm`, and `--axe` are optional switches. Widths accept either
a viewport width (for example `375`) or `widthxheight` (for example
`320x568`). PNG names use
`<card>__<register>__<level>__<width>[__ls][__rtl].png`; non-English locales
are placed in locale subdirectories. Axe runs at 320px, 375px, and 1440px with WCAG
2.0/2.1/2.2 A/AA tags and writes one JSON result per state plus
`summary.json`. Repeated runs into the same output directory merge their
state summaries, so a capture matrix can be assembled with several commands.
Pass `--overwrite` to recapture existing screenshots and axe results for the
selected states.
The script uses Playwright and axe-core already installed under
`e2e/node_modules`.

`--wait-until` selects the navigation readiness event (`load`,
`domcontentloaded`, or `networkidle`; default `networkidle`). For local
development-server matrices, `domcontentloaded` avoids waiting on background
development traffic; the harness still waits for the requested card to become
visible and for fonts/layout to settle before capture.

`--summary <filename>` chooses the summary JSON filename within the output
directory, allowing independent viewport batches to write summaries without
overwriting each other.

The capture harness injects `nextjs-portal{display:none!important}` before
capturing so local development chrome cannot appear in screenshots. Navigation
waits for the requested card to become visible, and fonts and layout are
settled before capture. It waits for the learner stage to enter its `working`
phase before capturing the stage-register card, advancing past the instruction
screen when needed.

For the `sci-scilab` gallery card, pass `--models all` to capture every
registered science model after selecting it in the model switch. A
comma-separated model list can be supplied instead. This requires completed
`packages/content-pack` and `packages/lesson-shell` builds.
