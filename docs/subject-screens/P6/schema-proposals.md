# P6 schema proposals

These are the strict `sceneBandActivitySchema` members in
`packages/content-pack/src/scene-spec.ts`. All have optional `lang` and
`describe`; none stores answer keys in `bandActivity`.

| Kind | Shape and modes | Response |
| --- | --- | --- |
| `compose` | `mode: sentence|expand|revise|dictate`; optional tokens, base, draft, revision dimensions/options, or AAC board. | Sentence/expand: `sequence`; revise: `assignments`; dictate: ungraded `drafts`/participation. |
| `organizer` | Template and layout; optional passages; slots with card/text kind and capacity; cards. | Card-to-slot `assignments`; text slot strings in `drafts`, never scored. |
| `trace` | Glyph, `latin|cjk|arabic` script, `ltr|rtl` direction, normalized stroke paths and optional `showOrder`. | Order quiz: `sequence`; trace ink/watch: ungraded. |
| `soundbox` | `segment|blend|syllables|onset-rime|chain`; optional word/picture/chain; 1–8 boxes; tiles. | Sequence for tile placement; choice/count as `value`. |
| `reader` | `print|decodable|hfw|fluency|pacing|culture`; optional title, word lines, notes, reread count. | Print/HFW: `value`; other modes: `none` and ungraded snapshots. |
| `annotate` | `main-idea|context-clue|text-features|theme|figurative|claim|rhetoric|literary|evidence`; 1–3 passages, 1–6 tags, optional layers. | Sentence-to-tag `assignments`. |
| `listen` | `pick|minimal-pair|directions|match`; spoken prompt, options, optional speeds and left-side match options. | Choice `value`, direction `sequence`, or match `assignments`. |
| `rehearse` | `mirror|retell|present|interview`; optional model, pictures/cards, required checklist. | Retell `sequence`; otherwise ungraded `drafts` and participation `values`. No recording field. |
| `converse` | `conversation|turns`; partner, optional goal, turns with text and options. | Turn-ID-to-option-ID `assignments`. |

Answer kinds are additive:

- `{ kind: "sequence", accept: string[][] }`: at least one non-empty accepted
  order; equality requires exact length and exact position.
- `{ kind: "assignments", accept: Record<string, string[]>,
  allowExtra?: boolean }`: non-empty accepted keys and values; every accepted
  key is required and own-property checked; extra keys fail unless allowed.
- `SceneResponse.drafts?: Record<string, string>` remains an ungraded snapshot.

Existing `evidence` answers and prior scene payloads are backward-compatible.
Projection sends only `{ kind }` for server-held answer data; the new activity
schemas do not embed answer keys. `evaluateSceneAnswer` remains the sole
verdict authority.
