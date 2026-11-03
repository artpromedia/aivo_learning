import { apiUrl, authHeaders } from "@/lib/api/wire/base";

export type NativeEnvelope<T> =
  | { state: "live" | "not-enough-evidence" | "degraded"; data: T }
  | { state: "denied" | "unavailable" | "error"; data: null };

type WireResult<T> = {
  status?: "success" | "error";
  data?: T;
  error?: { code?: string; message?: string };
};

async function fetchEnvelope<T>(path: string): Promise<NativeEnvelope<T>> {
  try {
    const response = await fetch(apiUrl(path), {
      headers: { accept: "application/json", ...authHeaders() },
    });
    if (response.status === 401 || response.status === 403) {
      return { state: "denied", data: null };
    }
    if (response.status === 404 || response.status === 501) {
      return { state: "unavailable", data: null };
    }
    const wire = (await response.json().catch(() => null)) as WireResult<unknown> | null;
    const errorCode = wire?.error?.code;
    if (errorCode === "FORBIDDEN" || errorCode === "UNAUTHENTICATED") {
      return { state: "denied", data: null };
    }
    if (!response.ok || wire?.status !== "success" || wire.data == null) {
      return { state: "error", data: null };
    }
    const envelope = wire.data as { state?: string; data?: T | null };
    if (envelope.data == null) {
      return envelope.state === "unavailable"
        ? { state: "unavailable", data: null }
        : { state: "error", data: null };
    }
    return {
      state: envelope.state === "not-enough-evidence"
        ? "not-enough-evidence"
        : envelope.state === "degraded"
          ? "degraded"
          : "live",
      data: envelope.data,
    };
  } catch {
    return { state: "error", data: null };
  }
}

const learnerPath = (learnerId: string) => encodeURIComponent(learnerId);

type AdaptiveItem = Record<string, unknown> & { chosenTutor?: { name?: string } };
type AdaptiveSection = { state?: string; items?: AdaptiveItem[] };
type TranslationParams = Record<string, string | number | boolean | null | undefined>;
export interface NativeFamilyData {
  learnerFirstName?: string;
  activeDays?: number | { state?: string; count?: number };
  activityDays?: number | { state?: string; count?: number };
  completed?: AdaptiveSection;
  skillsTouched?: AdaptiveSection;
  remembered?: AdaptiveSection;
  broughtBack?: AdaptiveSection;
  upcomingReviews?: AdaptiveSection;
  choices?: AdaptiveSection;
  rows?: Array<{ id: string; kind: string; whyParams?: TranslationParams; atISO?: string }>;
  learningDays?: number | null;
  sections?: Array<{ key: string; state?: string; items?: Array<{ id: string; key: string; params?: TranslationParams }> }>;
  missing?: string[];
}

export interface NativeCareData {
  learnerFirstName?: string;
  review: { dueNow: number; nextReviewAt: string | null; scheduledAhead: number };
  outcomes: { windowDays: number; total: number; remembered: number; almost: number; restored: number };
  plan: { present: boolean; itemCount: number };
  practice: { windowDays: number; completedLessons: number; subjects: string[] };
}

export const fetchNativeFamilyOverview = (learnerId: string) =>
  fetchEnvelope<NativeFamilyData>(
    `/api/family/adaptive/learners/${learnerPath(learnerId)}/overview`,
  );

export const fetchNativePlanChanges = (learnerId: string) =>
  fetchEnvelope<NativeFamilyData>(
    `/api/family/adaptive/learners/${learnerPath(learnerId)}/plan-changes`,
  );

export const fetchNativeWeeklyDigest = (learnerId: string) =>
  fetchEnvelope<NativeFamilyData>(
    `/api/family/adaptive/learners/${learnerPath(learnerId)}/digest`,
  );

export const fetchNativeCareOverview = (learnerId: string) =>
  fetchEnvelope<NativeCareData>(
    `/api/care/adaptive/learners/${learnerPath(learnerId)}/overview`,
  );

export interface NativeTutorMemory {
  id: string;
  tutorKey: string;
  kind: string;
  content: string;
  createdAt: string;
  expiresAt: string;
}

export async function listNativeTutorMemories(learnerId: string) {
  try {
    const response = await fetch(
      apiUrl(`/api/bff/tutor/api/tutor/agent/memories/${learnerPath(learnerId)}`),
      { headers: { accept: "application/json", ...authHeaders() } },
    );
    if (response.status === 401 || response.status === 403) return { state: "denied" as const };
    if (response.status === 404 || response.status === 501) return { state: "unavailable" as const };
    const wire = (await response.json().catch(() => null)) as (WireResult<{ memories?: NativeTutorMemory[] }> & { memories?: NativeTutorMemory[] }) | null;
    if (wire?.error?.code === "FORBIDDEN" || wire?.error?.code === "UNAUTHENTICATED" || response.status === 403) {
      return { state: "denied" as const };
    }
    if (wire?.error?.code === "SERVICE_UNCONFIGURED" || wire?.error?.code === "SERVICE_UNREACHABLE" || response.status === 501 || response.status === 503) {
      return { state: "unavailable" as const };
    }
    if (!response.ok || wire?.status === "error") return { state: "error" as const };
    const data = wire && "status" in wire && wire.status === "success" ? wire.data : wire;
    if (!Array.isArray(data?.memories)) return { state: "error" as const };
    return { state: "success" as const, memories: data.memories };
  } catch {
    return { state: "error" as const };
  }
}

export async function deleteNativeTutorMemory(learnerId: string, memoryId: string) {
  try {
    const response = await fetch(
      apiUrl(`/api/bff/tutor/api/tutor/agent/memories/${learnerPath(learnerId)}/${encodeURIComponent(memoryId)}`),
      { method: "DELETE", headers: { accept: "application/json", ...authHeaders() } },
    );
    if (response.status === 401 || response.status === 403) return { state: "denied" as const };
    const wire = (await response.json().catch(() => null)) as (WireResult<{ deleted?: boolean; id?: string }> & { deleted?: boolean; id?: string }) | null;
    const result = wire && "status" in wire && wire.status === "success" ? wire.data : wire;
    return response.ok && result?.deleted === true && result.id === memoryId
      ? { state: "success" as const }
      : { state: "error" as const };
  } catch {
    return { state: "error" as const };
  }
}

export type CareEvidenceDraft = {
  setting: "home" | "school" | "clinic" | "community";
  observed: string;
  supportUsed: string;
  outcome: "worked-well" | "mixed" | "did-not-help" | "not-sure";
  confidence: "high" | "medium" | "low";
};

export type CareEvidenceResult =
  | { state: "success"; receiptId: string }
  | { state: "denied" | "invalid" | "conflict" | "unavailable" | "error" };

export async function submitNativeCareEvidence(
  learnerId: string,
  draft: CareEvidenceDraft,
  clientRequestId: string,
): Promise<CareEvidenceResult> {
  try {
    const response = await fetch(
      apiUrl(`/api/care/adaptive/learners/${learnerPath(learnerId)}/evidence`),
      {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders() },
        body: JSON.stringify({ ...draft, clientRequestId }),
      },
    );
    if (response.status === 401 || response.status === 403) return { state: "denied" };
    if (response.status === 400) return { state: "invalid" };
    if (response.status === 409) return { state: "conflict" };
    if (response.status === 404 || response.status === 501) return { state: "unavailable" };
    const wire = (await response.json().catch(() => null)) as WireResult<{
      receipt?: { id?: string; kind?: string; actor?: string; at?: string };
    }> | null;
    const receipt = wire?.data?.receipt;
    const validReceipt =
      response.ok &&
      wire?.status === "success" &&
      typeof receipt?.id === "string" &&
      receipt.id.trim().length > 0 &&
      receipt.kind === "care_evidence_recorded" &&
      typeof receipt.actor === "string" &&
      receipt.actor.trim().length > 0 &&
      typeof receipt.at === "string" &&
      Number.isFinite(Date.parse(receipt.at));
    return validReceipt ? { state: "success", receiptId: receipt!.id! } : { state: "error" };
  } catch {
    return { state: "error" };
  }
}
