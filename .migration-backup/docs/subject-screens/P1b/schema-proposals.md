# P1b schema proposals

No schema proposal in this document is implemented. P1b keeps all
`domainResponse.value` shapes and version identifiers unchanged.

| Candidate additive field | Candidate schemas | Purpose | Decision |
| --- | --- | --- | --- |
| `band?: AgeBand` | Domain schemas | Explicit authored register hint for content pacing | Defer until backend authorship and precedence rules are agreed. |
| `audioFirst?: boolean` | Selected spoken prompt schemas | Content-level read-aloud preference | Defer; presentation allowlist plus available `readAloud` is the current safe gate. |
| `chunking?: { maxUnits?: number }` | Long passages and sequences | Authored chunk boundaries | Defer; no new client chunking semantics without scorer/runtime agreement. |

Any future addition must be optional, additive, validated server-side, and
must not place a correct answer or scoring rule in the learner client.
