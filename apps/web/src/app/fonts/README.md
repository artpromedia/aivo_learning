# Vendored fonts (build hermeticity)

Latin-subset variable-font WOFF2 files, self-hosted via `next/font/local` so
`next build` never fetches from fonts.gstatic.com — a build-time network
dependency that intermittently failed Docker image builds in CI.

| File | Family | wght axis | Source |
| --- | --- | --- | --- |
| fredoka.woff2 | Fredoka v17 | 300–700 | fonts.gstatic.com/s/fredoka/v17/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWu89U.woff2 |
| nunito.woff2 | Nunito v32 | 200–1000 | fonts.gstatic.com/s/nunito/v32/XRXV3I6Li01BKofINeaB.woff2 |
| quicksand.woff2 | Quicksand v37 | 300–700 | fonts.gstatic.com/s/quicksand/v37/6xKtdSZaM9iE8KbpRA_hK1QN.woff2 |
| jetbrains-mono.woff2 | JetBrains Mono v24 | 100–800 | fonts.gstatic.com/s/jetbrainsmono/v24/tDbV2o-flEEny0FZhsfKu5WU4xD7OwE.woff2 |
| manrope.woff2 | Manrope | 200–800 | Fontsource npm `@fontsource-variable/manrope`, latin variable subset |
| dm-sans.woff2 | DM Sans | 100–1000 | Fontsource npm `@fontsource-variable/dm-sans`, latin variable subset |
| atkinson-hyperlegible-400.woff2 | Atkinson Hyperlegible | 400 | Fontsource npm `@fontsource/atkinson-hyperlegible` v5.3.0, latin 400 normal (SIL OFL 1.1 in `ATKINSON-HYPERLEGIBLE-OFL.txt`) |
| atkinson-hyperlegible-700.woff2 | Atkinson Hyperlegible | 700 | Fontsource npm `@fontsource/atkinson-hyperlegible` v5.3.0, latin 700 normal (SIL OFL 1.1 in `ATKINSON-HYPERLEGIBLE-OFL.txt`) |

All families are licensed under the SIL Open Font License 1.1
(https://openfontlicense.org; full Atkinson Hyperlegible license in
`ATKINSON-HYPERLEGIBLE-OFL.txt`). Fredoka, Nunito, Quicksand and JetBrains Mono
were retrieved from Google Fonts; Manrope, DM Sans and Atkinson Hyperlegible
are from Fontsource packages v5.3.0.
