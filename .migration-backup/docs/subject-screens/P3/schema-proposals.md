# P3 schema changes

Implemented additively: mathlab has a strict discriminated model (ratio, rational,
equation, function, geometry, statistics, probability, trigonometry, proof),
calculator policy and decimal precision. Numeric ranges/collections are bounded;
impossible favourable counts and equal-coefficient equations fail validation.

funcgraph.family optionally supports linear/quadratic. Omission preserves the
legacy linear renderer. Quadratic requires three points and expands transformed
coefficients to server values.a/b/c. Existing served shapes remain valid.

values.proofGraph is private optional metadata: unique nodes, known prerequisites
and goals, no cycles. SceneResponse.proofSteps carries IDs. Any topological order
that reaches goals is accepted; duplicates, missing goals, unknown IDs and broken
prerequisites fail. An empty numeric expected map is accepted only for valid
proof answers. Ordinary values still need at least one expected numeric key.

Client projection strips proofGraph/expected; canonical answer generation is
server-owned. An unowned E2E manifest copy needs integration (proposed-diffs.md).
Function answers currently compare authored parameter keys, not arbitrary
algebraic equivalence. No new dependency, skill or generator prompt was added.
