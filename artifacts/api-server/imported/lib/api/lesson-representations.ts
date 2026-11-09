import { RESPONSE_METHODS, type ClientStep } from "@aivo/lesson-shell/client";
import { z } from "zod";
import { clientStepSchema } from "@/lib/lesson-shell/clientStepSchema";
import { dual } from "./lesson-shell";

export const REPRESENTATION_KINDS = ["nature_example", "plain_example", "another_example", "simplify_words", "show_me", "read_aloud", "break"] as const;
export type RepresentationKind = (typeof REPRESENTATION_KINDS)[number];
export function isV1RepresentationKind(value: RepresentationKind): boolean { return value !== "simplify_words" && (REPRESENTATION_KINDS as readonly string[]).includes(value); }
const nonempty = z.string().trim().min(1);
const version = z.number().int().nonnegative();
const kind = z.enum(REPRESENTATION_KINDS);
const binding = z.object({ stepId: nonempty, stepIndex: version, objectiveRole: z.enum(["target", "prerequisite_bridge"]).nullable(), objectiveDigest: nonempty });
const method = z.enum(RESPONSE_METHODS);
const requestSchema = z.object({ requestId: nonempty, stepId: nonempty, planVersion: version, contentVersion: nonempty, kind });
const offer = z.object({ kind: z.string(), available: z.boolean(), unavailableReason: z.enum(["content_unavailable", "theme_stopped", "theme_paused", "quota_exhausted", "profile_withdrawn", "not_supported_for_step"]).nullable().optional() });
const offersSchema = z.object({ contractVersion: z.literal("representation.v1"), sessionId: nonempty, stepId: nonempty, planVersion: version, contentVersion: nonempty, stepBinding: binding, profile: z.object({ status: z.enum(["current", "stale", "withdrawn", "missing"]), asOf: z.string().nullable() }), offers: z.array(offer), responseMethods: z.array(z.object({ method: z.string(), compatible: z.boolean() })), current: z.object({ representationId: z.string().nullable(), revisionId: z.string().nullable(), kind: z.string().nullable() }), pending: z.object({ requestId: nonempty, status: z.enum(["pending", "delivered"]), body: requestSchema }).nullable().optional() }).refine(({ pending, stepId, planVersion, contentVersion }) => !pending || (pending.requestId === pending.body.requestId && pending.body.stepId === stepId && pending.body.planVersion === planVersion && pending.body.contentVersion === contentVersion));
const failureSchema = z.object({ code: z.enum(["generation_timeout", "quota_exhausted", "media_failed", "content_unavailable", "profile_withdrawn", "profile_stale", "stale_step", "plan_version_conflict"]), retryable: z.boolean(), alternatives: z.array(z.string()) });
const receiptSchema = z.object({ contractVersion: z.literal("representation.v1"), requestId: nonempty, sessionId: nonempty, stepId: nonempty, kind, basePlanVersion: version, contentVersion: nonempty, status: z.enum(["pending", "delivered", "failed", "refused", "applied"]), pollAfterMs: z.number().finite().nonnegative().optional(), failure: failureSchema.optional(), delivery: z.unknown().optional() });
const deliverySchema = z.object({ revisionId: nonempty, representationId: nonempty, planVersion: version, objectiveId: nonempty, stepIndex: version, stepBinding: binding, replacementStep: z.unknown(), media: z.object({ visual: z.discriminatedUnion("kind", [z.object({ kind: z.literal("image"), url: nonempty, altDescription: nonempty }).strict(), z.object({ kind: z.literal("diagram"), altDescription: nonempty }).strict(), z.object({ kind: z.literal("scene"), altDescription: nonempty }).strict()]), narration: z.object({ text: nonempty, audioUrl: z.string().nullable().optional(), durationMs: z.number().finite().nonnegative().nullable().optional() }), responseActivity: z.object({ stepKind: nonempty, responseMethods: z.array(z.string()) }) }) });

export type RepresentationOffers = Omit<z.infer<typeof offersSchema>, "offers" | "responseMethods"> & { offers: (Omit<z.infer<typeof offer>, "kind"> & { kind: RepresentationKind })[]; responseMethods: { method: z.infer<typeof method>; compatible: boolean }[] };
export type RepresentationFailure = Omit<z.infer<typeof failureSchema>, "alternatives"> & { alternatives: RepresentationKind[] };
export type RepresentationDelivery = Omit<z.infer<typeof deliverySchema>, "replacementStep" | "media"> & { replacementStep: ClientStep; media: Omit<z.infer<typeof deliverySchema>["media"], "responseActivity"> & { responseActivity: { stepKind: string; responseMethods: z.infer<typeof method>[] } } };
export type RepresentationReceipt = Omit<z.infer<typeof receiptSchema>, "failure" | "delivery"> & { failure?: RepresentationFailure; delivery?: RepresentationDelivery };
export interface RepresentationRequest { requestId: string; stepId: string; planVersion: number; contentVersion: string; kind: RepresentationKind }
const knownKinds = (values: string[]) => values.filter((v): v is RepresentationKind => kind.safeParse(v).success);
const knownMethods = (values: string[]) => values.filter((v): v is z.infer<typeof method> => method.safeParse(v).success);

export function parseRepresentationOffers(value: unknown): RepresentationOffers | null {
  const result = offersSchema.safeParse(value);
  if (!result.success) return null;
  return { ...result.data, offers: result.data.offers.filter((v): v is typeof v & { kind: RepresentationKind } => kind.safeParse(v.kind).success), responseMethods: result.data.responseMethods.filter((v): v is typeof v & { method: z.infer<typeof method> } => method.safeParse(v.method).success) };
}

export function parseRepresentationReceipt(value: unknown): RepresentationReceipt | null {
  const result = receiptSchema.safeParse(value);
  if (!result.success) return null;
  const { delivery: raw, failure, ...receipt } = result.data;
  const parsedFailure = failure ? { ...failure, alternatives: knownKinds(failure.alternatives) } : undefined;
  if ((receipt.status === "failed" || receipt.status === "refused") && !parsedFailure) return null;
  if (receipt.status !== "delivered" && receipt.status !== "applied") return { ...receipt, failure: parsedFailure };
  const delivery = deliverySchema.safeParse(raw);
  const rawStep = delivery.success ? delivery.data.replacementStep : null;
  const rawRecord = rawStep && typeof rawStep === "object" ? rawStep as Record<string, unknown> : null;
  const step = clientStepSchema.safeParse(rawRecord?.objectiveRole === null ? { ...rawRecord, objectiveRole: undefined } : rawStep);
  if (!delivery.success || !step.success || (delivery.data.media.visual.kind !== "image" && !step.data.visual)) return { ...receipt, status: "failed", failure: { code: "media_failed", retryable: true, alternatives: parsedFailure?.alternatives ?? [] } };
  const d = delivery.data;
  return { ...receipt, failure: parsedFailure, delivery: { ...d, replacementStep: step.data, media: { ...d.media, responseActivity: { ...d.media.responseActivity, responseMethods: knownMethods(d.media.responseActivity.responseMethods) } } } };
}

function paths(sessionId: string, suffix = "") { const id = encodeURIComponent(sessionId); return [`/api/learning/lesson-shell/${id}/representations${suffix}`, `/api/lesson-shell/${id}/representations${suffix}`] as const; }
export function readRepresentationOffers(sessionId: string, stepId: string, planVersion: number) { const p = paths(sessionId, `?${new URLSearchParams({ stepId, planVersion: String(planVersion) })}`); return dual<unknown>(...p, undefined, "GET", "classify"); }
export function requestRepresentationReceipt(sessionId: string, body: RepresentationRequest) { const p = paths(sessionId); return dual<unknown>(...p, body, "POST", "classify"); }
export function readRepresentationReceipt(sessionId: string, requestId: string) { const p = paths(sessionId, `/${encodeURIComponent(requestId)}`); return dual<unknown>(...p, undefined, "GET", "classify"); }
export function applyRepresentationReceipt(sessionId: string, requestId: string, body: { revisionId: string; planVersion: number }) { const p = paths(sessionId, `/${encodeURIComponent(requestId)}/apply`); return dual<unknown>(...p, body, "POST", 200); }
