import { z } from "zod";

const id = z.string().min(1);
const uuid = z.string().uuid();
const timestamp = z.string().datetime({ offset: true });

export const CompletionReceiptSchema = z.object({
  completionId: uuid, sessionId: id, completedAt: timestamp,
  masteryStatus: z.enum(["mastered", "practice-completed", "pending"]),
}).strict();
export type CompletionReceipt = Readonly<z.infer<typeof CompletionReceiptSchema>>;

export const RecognitionGrantSchema = z.object({
  completionId: uuid, grantedAt: timestamp, effortStars: z.number().int().min(0).max(3),
  xpAwarded: z.number().int().nonnegative().optional(),
  earnedCardIds: z.array(id), avatarUnlockIds: z.array(id),
}).strict();
export type RecognitionGrant = Readonly<Omit<z.infer<typeof RecognitionGrantSchema>, "earnedCardIds" | "avatarUnlockIds"> & {
  earnedCardIds: readonly string[]; avatarUnlockIds: readonly string[];
}>;

export const LearnerRecognitionProjectionSchema = z.object({
  receipt: CompletionReceiptSchema,
  grant: z.union([RecognitionGrantSchema, z.enum(["pending", "ineligible"])]),
}).strict().refine(({ receipt, grant }) => typeof grant === "string" || grant.completionId === receipt.completionId, {
  message: "Grant must belong to the receipt", path: ["grant", "completionId"],
});
export type LearnerRecognitionProjection = Readonly<{ receipt: CompletionReceipt; grant: RecognitionGrant | "pending" | "ineligible" }>;

export const CeremonyStateSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("saving"), sessionId: id, queued: z.boolean() }).strict(),
  z.object({ kind: z.literal("resume-needed"), sessionId: id }).strict(),
  z.object({ kind: z.literal("received"), receipt: CompletionReceiptSchema, grant: z.enum(["pending", "ineligible"]) }).strict(),
  z.object({ kind: z.literal("granted"), receipt: CompletionReceiptSchema, grant: RecognitionGrantSchema }).strict(),
]).refine((state) => state.kind !== "granted" || state.receipt.completionId === state.grant.completionId, {
  message: "Grant must belong to the receipt",
});
export type CeremonyState =
  | Readonly<{ kind: "saving"; sessionId: string; queued: boolean }>
  | Readonly<{ kind: "resume-needed"; sessionId: string }>
  | Readonly<{ kind: "received"; receipt: CompletionReceipt; grant: "pending" | "ineligible" }>
  | Readonly<{ kind: "granted"; receipt: CompletionReceipt; grant: RecognitionGrant }>;

export const EncouragementPresetSchema = z.enum(["kept-going", "used-a-strategy", "great-effort", "finished-practice"]);
export type EncouragementPreset = z.infer<typeof EncouragementPresetSchema>;
export const SendStampSchema = z.object({ completionId: uuid, preset: EncouragementPresetSchema, commandId: uuid }).strict();
export type SendStamp = Readonly<z.infer<typeof SendStampSchema>>;
export const StampDtoSchema = z.object({
  stampId: uuid, completionId: uuid, preset: EncouragementPresetSchema,
  senderRole: z.enum(["family", "teacher"]), createdAt: timestamp,
}).strict();
export type StampDto = Readonly<z.infer<typeof StampDtoSchema>>;
export const KnowledgeCollectionSchema = z.object({
  cards: z.array(z.object({ cardId: id, catalogVersion: id, completionId: uuid, earnedAt: timestamp }).strict()),
  avatarUnlocks: z.array(z.object({ unlockId: id, completionId: uuid, acquiredAt: timestamp }).strict()),
  stamps: z.array(StampDtoSchema),
}).strict();
export type KnowledgeCollection = Readonly<{
  cards: readonly Readonly<z.infer<typeof KnowledgeCollectionSchema>["cards"][number]>[];
  avatarUnlocks: readonly Readonly<z.infer<typeof KnowledgeCollectionSchema>["avatarUnlocks"][number]>[];
  stamps: readonly StampDto[];
}>;

export const RecognitionEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("RECOGNITION_READ"), completionId: uuid, grant: RecognitionGrantSchema }).strict(),
  z.object({ type: z.literal("RECOGNITION_DISMISSED"), completionId: uuid }).strict(),
  z.object({ type: z.literal("STAMP_RECEIVED"), completionId: uuid, stampId: uuid }).strict(),
]).refine((event) => event.type !== "RECOGNITION_READ" || event.completionId === event.grant.completionId, {
  message: "Grant must belong to the event",
});
export type RecognitionEvent =
  | Readonly<{ type: "RECOGNITION_READ"; completionId: string; grant: RecognitionGrant }>
  | Readonly<{ type: "RECOGNITION_DISMISSED"; completionId: string }>
  | Readonly<{ type: "STAMP_RECEIVED"; completionId: string; stampId: string }>;

export const COMPLETION_ID_NAMESPACE = "f60491e6-b414-5da2-9d38-535b22b770c7";

function sha1(bytes: number[]): number[] {
  const bitLength = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const high = Math.floor(bitLength / 0x100000000);
  for (const word of [high, bitLength >>> 0]) {
    for (let shift = 24; shift >= 0; shift -= 8) bytes.push((word >>> shift) & 255);
  }
  const hash = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const rotate = (n: number, bits: number) => (n << bits) | (n >>> (32 - bits));
  for (let offset = 0; offset < bytes.length; offset += 64) {
    const words: number[] = [];
    for (let i = 0; i < 16; i++) {
      const start = offset + i * 4;
      words[i] = (bytes[start]! << 24) | (bytes[start + 1]! << 16) | (bytes[start + 2]! << 8) | bytes[start + 3]!;
    }
    for (let i = 16; i < 80; i++) words[i] = rotate(words[i - 3]! ^ words[i - 8]! ^ words[i - 14]! ^ words[i - 16]!, 1);
    let [a, b, c, d, e] = hash as [number, number, number, number, number];
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const next = (rotate(a, 5) + f + e + k + words[i]!) | 0;
      e = d; d = c; c = rotate(b, 30); b = a; a = next;
    }
    [a, b, c, d, e].forEach((value, i) => { hash[i] = (hash[i]! + value) | 0; });
  }
  return hash.flatMap((word) => [word >>> 24, (word >>> 16) & 255, (word >>> 8) & 255, word & 255]);
}

export function deriveUuidV5(name: string, namespace: string): string {
  uuid.parse(namespace);
  const bytes = namespace.replace(/-/g, "").match(/../g)!.map((hex) => parseInt(hex, 16));
  const encoded = encodeURIComponent(name);
  for (let i = 0; i < encoded.length; i++) {
    if (encoded[i] === "%") { bytes.push(parseInt(encoded.slice(i + 1, i + 3), 16)); i += 2; }
    else bytes.push(encoded.charCodeAt(i));
  }
  const digest = sha1(bytes).slice(0, 16);
  digest[6] = (digest[6]! & 15) | 0x50;
  digest[8] = (digest[8]! & 63) | 0x80;
  const hex = digest.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Server-side identity derivation; clients receive the persisted receipt. */
export function deriveCompletionId(tenantId: string, learnerId: string, sessionId: string): string {
  for (const value of [tenantId, learnerId, sessionId]) id.refine((part) => !part.includes(":"), "Identity cannot contain ':'").parse(value);
  return deriveUuidV5(`lesson-completion:v1:${tenantId}:${learnerId}:${sessionId}`, COMPLETION_ID_NAMESPACE);
}

/**
 * Governed objective-level evidence outcome (G3):
 * - `mastered`: newly attained governed mastery criterion on target objective
 * - `retained_learning`: already-attained skill confirmed/maintained at criterion (e.g. 85 -> 85)
 * - `progress`: independent progress (e.g. 20 -> 21) while skill remains below mastery criterion
 * - `supported_practice`: assisted, scaffolded, or construct-altering accommodation used
 * - `access_barrier`: unmet access requirement or technical/renderer barrier (never failure)
 * - `prerequisite_built`: prerequisite bridge skill practiced during detour
 * - `participation_only`: unscored reflective, creative, observation, or studio-practice work
 * - `pending_evidence`: delayed delivery, offline pending validation, or no scored data
 */
export const GovernedEvidenceOutcomeSchema = z.enum([
  "mastered",
  "retained_learning",
  "progress",
  "supported_practice",
  "access_barrier",
  "prerequisite_built",
  "participation_only",
  "pending_evidence",
]);
export type GovernedEvidenceOutcome = z.infer<typeof GovernedEvidenceOutcomeSchema>;

export const AccommodationTreatmentSchema = z.enum([
  "none",
  "construct_preserving",
  "construct_altering",
]);
export type AccommodationTreatment = z.infer<typeof AccommodationTreatmentSchema>;

export const CompletionReceiptV2Schema = z.object({
  schemaVersion: z.literal(2),
  completionId: uuid,
  sessionId: id,
  taskOccurrenceId: id.nullable(),
  completedAt: timestamp,
  masteryStatus: z.enum(["mastered", "practice-completed", "pending"]),
  evidenceOutcome: GovernedEvidenceOutcomeSchema,
  objectiveId: id.nullable(),
  graphSkillId: id.nullable(),
  accommodationTreatment: AccommodationTreatmentSchema,
  policyVersion: id,
  sourceVersion: id,
  effortEligible: z.boolean(),
  masteryCardEligible: z.boolean(),
}).strict();
export type CompletionReceiptV2 = Readonly<z.infer<typeof CompletionReceiptV2Schema>>;

export const LearnerRecognitionProjectionV2Schema = z.object({
  schemaVersion: z.literal(2),
  receipt: CompletionReceiptV2Schema,
  grant: z.union([RecognitionGrantSchema, z.enum(["pending", "ineligible"])]),
}).strict().refine(({ receipt, grant }) => typeof grant === "string" || grant.completionId === receipt.completionId, {
  message: "Grant must belong to the receipt",
  path: ["grant", "completionId"],
});
export type LearnerRecognitionProjectionV2 = Readonly<{
  schemaVersion: 2;
  receipt: CompletionReceiptV2;
  grant: RecognitionGrant | "pending" | "ineligible";
}>;

export function mapEvidenceOutcomeToV1MasteryStatus(
  evidenceOutcome: GovernedEvidenceOutcome,
): CompletionReceipt["masteryStatus"] {
  if (evidenceOutcome === "pending_evidence") return "pending";
  if (evidenceOutcome === "mastered") return "mastered";
  return "practice-completed";
}

export function projectCompletionReceiptV2ToV1(receipt: CompletionReceiptV2): CompletionReceipt {
  const parsed = CompletionReceiptV2Schema.parse(receipt);
  return CompletionReceiptSchema.parse({
    completionId: parsed.completionId,
    sessionId: parsed.sessionId,
    completedAt: parsed.completedAt,
    masteryStatus: parsed.masteryStatus,
  });
}

