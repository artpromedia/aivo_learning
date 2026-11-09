/**
 * F4 — measurement conflicts (docs/product-success/feature-contracts.md#f4).
 *
 * Every refusal the measurement services raise is one of these codes; the
 * routes translate them into the shared `{ error: { code, message,
 * retryable, fields? } }` envelope. Validation problems list their fields.
 */
export type MeasurementErrorCode =
  | "STALE_VERSION"
  | "ILLEGAL_TRANSITION"
  | "GOVERNANCE_REFS_REQUIRED"
  | "NOT_A_HUMAN_REVIEWER"
  | "AMENDMENT_REQUIRED"
  | "PROTOCOL_NOT_FOUND"
  | "PROTOCOL_NOT_ACTIVE"
  | "PARTICIPANT_NOT_FOUND"
  | "OBSERVATION_NOT_FOUND"
  | "OBSERVATION_SUPERSEDED"
  | "ASSIGNMENT_NOT_FOUND"
  | "ALREADY_REVIEWED"
  | "EXPORT_NOT_FOUND"
  | "VALIDATION"
  | "TENANT_SCOPE";

export class MeasurementConflict extends Error {
  constructor(
    public readonly code: MeasurementErrorCode,
    message: string,
    public readonly httpStatus = 409,
    public readonly fields: string[] = [],
  ) {
    super(message);
  }
}

export function notFound(code: MeasurementErrorCode, message: string): MeasurementConflict {
  return new MeasurementConflict(code, message, 404);
}

export function invalid(message: string, fields: string[] = []): MeasurementConflict {
  return new MeasurementConflict("VALIDATION", message, 400, fields);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
/** Measure ids are short, stable identifiers declared in the protocol (e.g. "m1"). */
export const MEASURE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;
