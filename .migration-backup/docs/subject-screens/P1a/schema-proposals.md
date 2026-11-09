# P1a additive schema proposals

These are proposals for later sessions only. No SceneSpec, band-activity, or
kit response contract is changed by P1a.

## SceneSpec additions

Add optional metadata next to the existing authored prompt/answer fields:

```ts
type SceneAccessibilityProposal = {
  describeState?: string;
  responseAlternatives?: Array<
    "keyboard" | "screen-reader" | "switch" | "aac" | "partner"
  >;
};

type SceneRegisterProposal = {
  minimumTarget?: "standard" | "large";
  density?: "compact" | "comfortable" | "spacious";
};
```

Both fields are presentation hints, not answer keys. Existing scenes remain
valid when omitted; server grading continues to use the current answer union.

## bandActivity additions

An additive wrapper could make the dispatcher inputs explicit without changing
the six existing activity payloads:

```ts
type BandActivityPresentationProposal = {
  register?: "prek2" | "g35" | "g68" | "g912";
  functioningLevel?: "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
  prefersReducedMotion?: boolean;
  describeState?: (state: unknown) => string;
};
```

The dispatcher may consume optional presentation data while leaving the
existing `scene`, host verdict, support ladder, and submission contract intact.

## Kit response additions

Use an additive discriminated envelope for prospective saved responses:

```ts
type KitResponseProposal =
  | { kind: "number"; value: number; locale: string }
  | { kind: "grid-selection"; row: number; column: number }
  | { kind: "assignments"; assignments: Record<string, string> }
  | { kind: "sequence"; order: string[] }
  | { kind: "measurement"; value: number; unit?: string }
  | { kind: "simulation"; step: number; variables?: Record<string, number> };
```

The envelope does not grade itself. An owning content contract remains
authoritative for accepted answers; exploratory canvas/data/simulation actions
can remain unscored.
