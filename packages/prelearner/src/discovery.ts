import type {
  Board,
  ReceiptRef,
  RequestRow,
  RequestScope,
  Scope,
} from "./types.js";

export function sameScope(a: Scope, b: Scope): boolean {
  return (
    !!a.tenantId &&
    !!a.learnerId &&
    !!a.cycleId &&
    (a.source === "family" || a.source === "district") &&
    a.tenantId === b.tenantId &&
    a.learnerId === b.learnerId &&
    a.source === b.source &&
    a.cycleId === b.cycleId
  );
}
export function sameRequest(a: RequestScope, b: RequestScope): boolean {
  return (
    sameScope(a, b) &&
    !!a.requestId &&
    !!a.respondentId &&
    a.requestId === b.requestId &&
    a.respondentId === b.respondentId &&
    a.role === b.role &&
    Number.isSafeInteger(a.revision) &&
    a.revision > 0 &&
    a.revision === b.revision
  );
}
export function receiptMatches(
  request: RequestScope,
  receipt: ReceiptRef | null,
): boolean {
  return (
    !!receipt &&
    sameRequest(request, receipt) &&
    receipt.canonical === "committed" &&
    !!receipt.submissionId &&
    !!receipt.instrumentVersion &&
    Number.isFinite(Date.parse(receipt.submittedAt)) &&
    Number.isFinite(Date.parse(receipt.consentedAt)) &&
    Date.parse(receipt.consentedAt) <= Date.parse(receipt.submittedAt)
  );
}
function active(board: Board): RequestRow[] {
  return board.requests.filter((r) => r.status !== "revoked");
}
function belongsToBoard(board: Board, r: RequestRow): boolean {
  if (
    !sameScope(board, r) ||
    r.person.id !== r.respondentId ||
    r.person.role !== r.role
  )
    return false;
  const coordinatorRole = board.source === "family" ? "primary" : "teacher";
  if (r.self)
    return r.respondentId === board.coordinatorId && r.role === coordinatorRole;
  return (
    r.respondentId !== board.coordinatorId &&
    (board.source === "family"
      ? r.role === "second" || r.role === "caregiver"
      : r.role === "therapist" || r.role === "support")
  );
}
export function countCompleted(board: Board): number {
  return active(board).filter(
    (r) =>
      belongsToBoard(board, r) &&
      r.status === "submitted" &&
      receiptMatches(r, r.receipt),
  ).length;
}
/** Evaluate freshly locked server rows to authorize start; client use is only presentation. */
export function canStart(board: Board): boolean {
  if (!board.collectionAuthorized || board.started || !board.coordinatorId)
    return false;
  const rows = active(board);
  return (
    rows.filter((r) => r.self).length === 1 &&
    new Set(rows.map((r) => r.requestId)).size === rows.length &&
    new Set(rows.map((r) => r.respondentId)).size === rows.length &&
    new Set(rows.map((r) => r.receipt?.submissionId)).size === rows.length &&
    countCompleted(board) === rows.length
  );
}
