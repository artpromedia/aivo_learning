# Extending teaching domains

Add a model kind in the tutor-owned package domain schema, engine, generator/attach implementation, web Studio, native Studio, locale block, tests, and topic map; do not edit shared registries. Teaching is unscored participation: demos never use scored-answer values, choice states never leak, captions accompany static views, reduced motion and keyboard/tap input are supported, unsupported kinds fall back to authored chunks, and segments contain no executable content.

A tutor session may edit only:

- `packages/lesson-shell/src/teaching/domains/<tutor>.ts` and new engine/generator files beside it named `packages/lesson-shell/src/teaching/domains/<tutor>-*.ts`
- `apps/web/src/components/learner/lesson-shell/teaching/domains/<tutor>/**`
- `apps/mobile/src/components/teaching/domains/<tutor>/**`
- that tutor's `learner.lesson.teaching.domains.<tutor>` block in `apps/web/messages/*.json` and `apps/mobile/src/messages/*.json`
- `packages/lesson-shell/tests/domains/<tutor>.test.ts`
- `docs/teaching-first/<tutor>.md`
- only that tutor's rows in `packages/lesson-shell/src/math-topic-map.ts`

Shared registries, schema assembly, lesson-shell routing, and other tutors' files are bootstrap-owned.
