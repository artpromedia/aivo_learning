# High school passage selection

The English stimulus comes from the fictional harbor story in `packages/lesson-shell/src/teaching/domains/sage-content-reading.ts`, lines 106–111 at integration commit `2623bffb11451e24d61ec6bf92041b974125c7c4`. The first name belongs to a fictional character. The exported fixture contains only a title and the original sentence array. Keep them together in a left-to-right English region even when the interface is Arabic.

The check inspects every grade 9–12 entry in the Sage topic map whose kind has a reading generator. Those entries include 27 for grade 9, three for grade 10, 29 for grade 11 and two for grade 12. Four selector values per topic cover each base pool, with a repeated choice when a mode excludes one entry. The 244 generator calls yielded 28 distinct unrevealed passage bodies, including variations on the 24 base passages. The longest body by Unicode character count also had the most whitespace-delimited words. Its six sentences total 468 characters and 77 words, excluding the title and joining sentences with one space.

This is the measured maximum for that generator and corpus at this revision. The Sage model permits up to 20 sentences of 280 characters each per passage in `sage-schema.ts` line 13. The general lesson visual in `packages/lesson-shell/src/types.ts` lines 221–222 permits eight sentences without a per-sentence character ceiling. Neither schema imposes a 468-character limit.

Run `node verify-passage.mjs` beside `passage.json` in the design sample folder with the existing lesson-shell build. Set `AIVO_REPO_ROOT` to the absolute root of the built checkout if running elsewhere. The check rejects a fixture that differs from the measured maximum.
