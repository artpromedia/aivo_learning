/**
 * @aivo/subprocessor-registry — typed access to the governed subprocessor register.
 *
 * registry.json is the single source of truth, entered and approved by
 * authorized operators through code review — never inferred from environment
 * variables. Public surfaces render only records with an approved approval
 * status; the public Trust Center table is verified against `publicRows()` by
 * the public-claims gate, so a drifted table fails the build. History is
 * append-only; every material change adds a history entry and bumps
 * registerVersion, and schools receive `changeNoticeDays` notice before a new
 * or materially changed subprocessor activates.
 */
import raw from "./registry.json" with { type: "json" };

export type SubprocessorContractStatus = "verified" | "verification_pending" | "pending" | "terminated";

export interface SubprocessorRecord {
  id: string;
  legalName: string;
  service: string;
  dataCategories: string[];
  dataSubjects: string[];
  regions: string[];
  transferMechanism: string;
  retention: string;
  learnerContent: boolean;
  promptContent: boolean;
  modelTrainingAllowed: boolean;
  contractStatus: SubprocessorContractStatus;
  securityReviewDate: string | null;
  attestations: string[];
  effectiveDate: string;
  notificationDate: string;
  active: boolean;
  approval: { status: "approved" | "proposed"; via: string; approvedAt: string };
  note?: string;
}

export interface SubprocessorHistoryEntry {
  date: string;
  registerVersion: string;
  change: string;
  approvedVia: string;
}

export interface SubprocessorRegister {
  registerVersion: string;
  changeNoticeDays: number;
  sourceSha: string;
  records: SubprocessorRecord[];
  history: SubprocessorHistoryEntry[];
}

export const SUBPROCESSOR_REGISTER = raw as unknown as SubprocessorRegister;

/** Records approved for public display (active vendors plus announced pending ones). */
export function publicRows(): SubprocessorRecord[] {
  return SUBPROCESSOR_REGISTER.records.filter((r) => r.approval.status === "approved");
}

/** The AI-training column value for the public table — never softer than the record. */
export function aiTrainingLabel(r: SubprocessorRecord): string {
  if (r.modelTrainingAllowed) return "Model training permitted";
  return r.promptContent ? "Training prohibited by contract" : "Not used for AI";
}

export function registerProblems(): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const r of SUBPROCESSOR_REGISTER.records) {
    if (seen.has(r.id)) problems.push(`duplicate id ${r.id}`);
    seen.add(r.id);
    if (r.active && r.approval.status !== "approved") problems.push(`${r.id}: active without approval`);
    if (r.modelTrainingAllowed) problems.push(`${r.id}: modelTrainingAllowed=true contradicts the no-third-party-model-training claim; remove the claim before activating such a vendor`);
    if (!r.legalName || !r.service || !r.retention) problems.push(`${r.id}: missing required field`);
    if (r.dataCategories.length === 0 || r.regions.length === 0) problems.push(`${r.id}: empty data categories or regions`);
  }
  if (SUBPROCESSOR_REGISTER.history.length === 0) problems.push("history must not be empty");
  return problems;
}
