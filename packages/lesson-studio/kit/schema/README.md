# Generated lesson JSON, version 1

Use [lesson-v1.json](lesson-v1.json) for the model's structured content response. A single activity can be a complete micro-lesson. A sequence can contain up to eight editable work steps. Supply the objective, reading level, and approved supports through the host's bounded instructional context. The host stamps the actual assignment, skill, grade, scoring rubric, and learner permissions after validation.

`validateLesson(json)` accepts a decoded response and returns a detached content object or path-level validation errors. Call it on the server for every provider response, including repaired output. Errors contain schema paths and omit submitted text and arbitrary property names. Enforce the provider request time limit and maximum response size before JSON parsing.

The document uses JSON Schema Draft 7 with local references, conditional per-tool option counts, and a fixed-width row rule for tables. Where a provider only implements a subset, request structured JSON using its supported keywords or documented JSON mode and always run the full local validator. A structural pass checks the data shape. Objective alignment, accessible alternatives, suitability, and answer withholding require host review or evaluation.

The four optional fields support validated assets and data. `imageAsset`, `audioAsset`, and `instrumentRef` are opaque tokens. Bind them only through the assignment's authorized resource map. A missing reference or missing accessible equivalent should fail compilation. An inline `table` has a caption, a header row, and one or more data rows of the same width. Learner copy uses plain text. Asset URLs, executable UI, and scoring keys have no field in this contract.

Reference legal JSON step tools and minimum numbers of distinct labels:

| Tool    | Minimum labels | Learner artifact                    |
| ------- | -------------: | ----------------------------------- |
| mark    |              2 | Marked choices                      |
| order   |              2 | Learner-built sequence              |
| model   |              1 | Recorded quantities                 |
| compose |              1 | Learner entries by named field      |
| sketch  |              0 | Drawing or an approved equivalent   |
| board   |              1 | Pieces placed by the learner        |
| observe |              1 | Observed action or a learner report |
