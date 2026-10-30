import { z } from "zod";
import type { D05Read } from "./d05-read-state";

const at = z.string().datetime({ offset: true });
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const version = z.string().min(1);
const cell = z.object({
  skillId: z.string().trim().min(1),
  gradeBand: z.string().trim().min(1),
  language: z.string().trim().min(1),
  responseMode: z.string().trim().min(1),
});
const action = z.enum(["create_task", "review", "publish", "withdraw"]);
export type ContentAction = z.infer<typeof action>;
export interface ContentActionValues {
  kind: "author" | "review";
  skillId: string;
  gradeBand: string;
  language: string;
  responseMode: string;
  decision: "approved" | "changes_requested";
  note: string;
  mode: "withdraw" | "quarantine";
  reason: string;
}
export const initialContentActionValues: ContentActionValues = {
  kind: "author",
  skillId: "",
  gradeBand: "",
  language: "",
  responseMode: "",
  decision: "changes_requested",
  note: "",
  mode: "withdraw",
  reason: "",
};
export const CONTENT_WITHDRAWAL_REASON_MIN = 10;
export function contentActionParameters(
  op: ContentAction,
  values: ContentActionValues,
) {
  const { skillId, gradeBand, language, responseMode } = values;
  const target = { skillId, gradeBand, language, responseMode };
  const input =
    op === "create_task"
      ? {
          kind: values.kind,
          cell: Object.values(target).some((value) => value.trim())
            ? target
            : null,
        }
      : op === "review"
        ? { decision: values.decision, note: values.note }
        : op === "withdraw"
          ? { mode: values.mode, reason: values.reason }
          : {};
  return parameters[op].parse(input);
}
export const workflowSchema = z.object({
  contract: z.literal("content-workflow/v1"),
  packId: z.string().min(1),
  version,
  contentDigest: digest,
  tasks: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["author", "review"]),
      cell: cell.nullable(),
      assigneeId: z.string().nullable(),
      status: z.enum(["open", "in_progress", "done", "cancelled"]),
      createdAt: at,
    }),
  ),
  reviews: z.array(
    z.object({
      id: z.string(),
      reviewerId: z.string(),
      contentDigest: digest,
      version,
      decision: z.enum(["approved", "changes_requested"]),
      decidedAt: at,
    }),
  ),
  publication: z
    .object({
      id: z.string(),
      publisherId: z.string(),
      reviewerId: z.string(),
      reviewId: z.string(),
      contentDigest: digest,
      version,
      publishedAt: at,
    })
    .nullable(),
  serving: z
    .object({
      resolver: z.literal("tutor-svc/publishedPackCatalog@v1"),
      eligibility: z.enum([
        "servable",
        "not_published",
        "review_missing",
        "digest_mismatch",
        "snapshot_missing",
        "future_published_at",
        "quarantined",
        "unknown",
      ]),
      quarantine: z
        .object({ id: z.string(), status: z.string(), scopeValue: z.string() })
        .nullable(),
      evaluatedAt: at,
    })
    .nullable(),
  caller: z.object({
    id: z.string().min(1),
    capabilities: z.array(
      z.enum([
        "content.author",
        "content.review",
        "content.publish",
        "content.withdraw",
      ]),
    ),
  }),
  allowedActions: z.array(action),
  asOf: at,
});
export type ContentWorkflow = z.infer<typeof workflowSchema>;
const reviewSchema = z.object({
  reviewerId: z.string().min(1),
  contentDigest: digest,
  packVersion: version,
});
const packSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  version,
  status: z.enum(["draft", "published"]),
  pack: z
    .object({ id: z.string().min(1), version, review: reviewSchema.optional() })
    .passthrough(),
});
export interface ContentDetail {
  id: string;
  title: string;
  version: string;
  status: "draft" | "published";
  contentDigest: string;
  review: z.infer<typeof reviewSchema> | null;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
export async function adaptContentDetail(
  wire: unknown,
): Promise<ContentDetail> {
  const row = packSchema.parse(wire);
  if (row.id !== row.pack.id || row.version !== row.pack.version)
    throw new Error("pack_identity_mismatch");
  const { review, ...content } = row.pack;
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical(content)),
  );
  const contentDigest = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return {
    id: row.id,
    title: row.title,
    version: row.version,
    status: row.status,
    contentDigest,
    review: review ?? null,
  };
}
export function adaptContentWorkflow(wire: unknown, packId: string) {
  const data = workflowSchema.parse(wire);
  if (data.packId !== packId) throw new Error("workflow_pack_mismatch");
  return data;
}
export const matchingWorkflow = (
  pack: ContentDetail,
  workflow: ContentWorkflow,
) =>
  pack.id === workflow.packId &&
  pack.version === workflow.version &&
  pack.contentDigest === workflow.contentDigest;
export function approvingReview(
  pack: ContentDetail,
  workflow: ContentWorkflow,
) {
  if (!matchingWorkflow(pack, workflow)) return undefined;
  return [...workflow.reviews]
    .sort((a, b) => Date.parse(b.decidedAt) - Date.parse(a.decidedAt))
    .find(
      (review) =>
        review.version === pack.version &&
        review.contentDigest === pack.contentDigest,
    );
}
export function allowedContentActions(
  pack: ContentDetail,
  workflow: ContentWorkflow,
): ContentAction[] {
  if (!matchingWorkflow(pack, workflow)) return [];
  const review = approvingReview(pack, workflow);
  const capabilities = {
    create_task: "content.author",
    review: "content.review",
    publish: "content.publish",
    withdraw: "content.withdraw",
  } as const;
  return workflow.allowedActions.filter(
    (op) =>
      workflow.caller.capabilities.includes(capabilities[op]) &&
      (op !== "publish" ||
        (review?.decision === "approved" &&
          workflow.caller.id !== review.reviewerId)),
  );
}
const parameters = {
  create_task: z
    .object({ kind: z.enum(["author", "review"]), cell: cell.nullable() })
    .strict(),
  review: z
    .object({
      decision: z.enum(["approved", "changes_requested"]),
      note: z.string().max(4000),
    })
    .strict(),
  publish: z.object({}).strict(),
  withdraw: z
    .object({
      reason: z.string().trim().min(CONTENT_WITHDRAWAL_REASON_MIN).max(4000),
      mode: z.enum(["withdraw", "quarantine"]),
    })
    .strict(),
};
export function contentWritePlan(
  pack: ContentDetail,
  workflow: ContentWorkflow,
  op: ContentAction,
  input: unknown,
) {
  if (!allowedContentActions(pack, workflow).includes(op))
    throw new Error("content_action_not_allowed");
  const body = {
    ...parameters[op].parse(input),
    expectedVersion: workflow.version,
    contentDigest: workflow.contentDigest,
    ...(op === "publish"
      ? { reviewId: approvingReview(pack, workflow)!.id }
      : {}),
  };
  const endpoint = {
    create_task: "tasks",
    review: "reviews",
    publish: "publications",
    withdraw: "withdrawals",
  }[op];
  return {
    path: `admin/api/admin/content-cms/packs/${encodeURIComponent(pack.id)}/${endpoint}`,
    body,
  };
}
export async function readContentWorkflowBrowser(
  packId: string,
): Promise<D05Read<ContentWorkflow>> {
  const readAt = new Date().toISOString();
  try {
    const response = await fetch(
      `/api/bff/admin/api/admin/content-cms/packs/${encodeURIComponent(packId)}/workflow`,
      { cache: "no-store" },
    );
    if (!response.ok)
      return {
        state: response.status === 403 ? "permission_limited" : "unavailable",
        data: null,
        readAt,
      };
    return {
      state: "ok",
      data: adaptContentWorkflow(await response.json(), packId),
      readAt,
    };
  } catch {
    return { state: "unavailable", data: null, readAt };
  }
}
export async function readContentDetailBrowser(
  packId: string,
): Promise<D05Read<ContentDetail>> {
  const readAt = new Date().toISOString();
  try {
    const response = await fetch(
      `/api/bff/admin/api/admin/content-cms/packs/${encodeURIComponent(packId)}`,
      { cache: "no-store" },
    );
    if (!response.ok)
      return {
        state: response.status === 403 ? "permission_limited" : "unavailable",
        data: null,
        readAt,
      };
    const data = await adaptContentDetail(await response.json());
    if (data.id !== packId) throw new Error("pack_scope_mismatch");
    return { state: "ok", data, readAt };
  } catch {
    return { state: "unavailable", data: null, readAt };
  }
}
export function contentWriteMessage(code: string, status?: number) {
  if (status === 401 && code.toLowerCase() === "step_up_required")
    return "stepUpUnavailable";
  if (
    [
      "reviewer_is_author",
      "publisher_is_reviewer",
      "capability_required",
    ].includes(code) ||
    status === 403
  )
    return "permission";
  if (
    ["stale_version", "digest_mismatch", "review_not_approved"].includes(code)
  )
    return "contentConflict";
  return status === 428 ? "keyRequired" : "failed";
}
