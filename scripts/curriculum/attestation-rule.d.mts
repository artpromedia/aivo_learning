// Types for attestation-rule.mjs (O9), so the TypeScript checklist tests can
// import the one shared rule.
export declare const ATTESTATION_FORMS: string;
export type ParsedAttestation =
  | { form: "owner"; date: string }
  | { form: "named-reviewer"; name: string; role: string; date: string };
export declare function parseAttestation(value: unknown): ParsedAttestation | null;
export declare function attestationProblem(value: unknown): string | null;
export declare function isAcceptedAttestation(value: unknown): boolean;
