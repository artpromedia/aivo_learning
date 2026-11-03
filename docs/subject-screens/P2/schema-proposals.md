# P2 additive schemas and integration dependencies

Implemented novaMath band activity with density prek2/g35 and strict discriminated tool model. Existing SceneSpec call shapes stay unchanged. The optional values.equivalence=fraction is server-held and stripped with expected. The model contains visible mathematical stimuli only. SceneSpec and client projection tests cover every exemplar.

Shared pure contracts: createNovaDraft, novaReduce, novaResponse, novaBoard and novaDiagram; web and native consume the same geometry/state/response rules. Place-value and part-whole scoring validate raw columns/parts on the server, never client-computed totals. All scored answer evaluation remains evaluateSceneAnswer.

No runtime dependency was added, generation prompt or model configuration changed, or shared account/environment accessed.

## Integration (not silently implemented outside ownership)

1. P9/lead merges the separately delivered learningPatterns.nova fragments into all ten catalogs. Mobile already imports those catalogs; separate duplicated mobile dictionaries are unnecessary. Catalog edits are intentionally absent from this patch.
2. Backend authoring/serving must opt in to vetted novaMath SceneSpecs. novaExemplarScene requires localized prompt/recovery/completion copy; synthetic exemplars are exported but not inserted into the global fallback registry.
3. Curriculum owner resolves missing skill catalogue mappings and the deliberate pedagogical limits in patterns.md. This patch adds no skills.
4. Host supplies initialDraft/onDraftChange snapshots to durably restore exploratory work. Mounted work survives break/recovery and unverified checks, but this does not claim browser-reload persistence. Do not label a local draft saved before a host write acknowledgment.
5. Native hardware Switch Control/TalkBack/VoiceOver qualification and a language-specialist review of all translations remain release tasks.

No dependency proposal: existing zod, next-intl, React Native SVG and Expo Speech suffice. No non-owned production source diff is proposed.
