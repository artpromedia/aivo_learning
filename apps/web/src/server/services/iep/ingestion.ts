/**
 * IEP Ingestion (S1) — import an existing IEP document → extract → human review → DRAFT.
 *
 * Ports the extraction + SMART-validation LOGIC from the legacy Python
 * `aivo-platform/services/document-intelligence-svc/app/iep/{extractor,validators}.py`
 * (section-detection regexes, domain keywords, SMART criteria) into TypeScript on the existing
 * Living-IEP tables. OCR/PDF text extraction is abstracted behind `extractText()` — the default
 * accepts already-extracted text (deterministic + testable); a Tesseract/ai-svc path can be wired
 * behind the same seam in production (see PORT-NOTES). NOTHING is auto-finalized: extracted items
 * land for accept/edit/reject, then the accepted set is promoted into a **draft** iep_profile.
 */
import { inflateSync } from "node:zlib";
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { assertLegacyIepWritesAllowed } from "./cutover";
import type { IepIngestion, IepIngestionItem } from "@/lib/contracts/types";

type Kind = "goal" | "service" | "accommodation" | "present_level";
export interface Smart { specific: boolean; measurable: boolean; achievable: boolean; relevant: boolean; timeBound: boolean }
export interface Extracted { kind: Kind; text: string; start: number; end: number; confidence: "high" | "medium" | "low"; smart?: Smart; flag: string }

const TYPE_LABEL: Record<Kind, string> = { goal: "Goal", service: "Service", accommodation: "Accommodation", present_level: "Present level" };
const CONF_SCORE = { high: 90, medium: 70, low: 45 } as const;

/** Domain classification keywords (ported subset of extractor.DOMAIN_KEYWORDS). */
const DOMAIN_KEYWORDS: Array<[string, RegExp]> = [
  ["Reading", /\b(read|decod|phonic|fluency|comprehension|passage|letter sounds?)\b/i],
  ["Math", /\b(math|subtract|addition|number|regroup|multiplication|division|fractions?)\b/i],
  ["Writing", /\b(writ|composition|handwriting|spelling|grammar)\b/i],
  ["Speech/Language", /\b(speech|articulation|language|expressive|receptive)\b/i],
  ["Social/Emotional", /\b(social|self-regulation|behavior|impulse|coping)\b/i],
  ["Motor", /\b(motor|coordination|mobility|physical)\b/i],
];
const domainOf = (text: string): string => DOMAIN_KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? "General";

// --- SMART criteria (ported from validators.py SMARTGoalValidator patterns) ---
const RE_MEASURABLE = /(\d+\s*%)|(\b\d+\s*(?:of|\/)\s*\d+\b)|\b(accuracy|correct(?:ly)?|independent(?:ly)?|trials?|probes?)\b/i;
const RE_TIMEBOUND = /\bby\s+(?:the\s+)?(?:end\s+of|[A-Z][a-z]+\.?\s*\d{4})|within\s+\d+\s+(?:weeks?|months?|days?)|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s*\d{4}/i;
const RE_SPECIFIC = /\b(will|decode|solve|read|write|identify|produce|demonstrate|use|match|recall|compute|name)\b/i;
const RE_ACHIEVABLE = /\b(given|from\s+.+\s+to|baseline|current(?:ly)?|present(?:ly)?)\b/i;

export function validateSmart(goalText: string): Smart {
  return {
    specific: RE_SPECIFIC.test(goalText) && goalText.trim().length > 20,
    measurable: RE_MEASURABLE.test(goalText),
    achievable: RE_ACHIEVABLE.test(goalText) || /\d+\s*%/.test(goalText),
    relevant: domainOf(goalText) !== "General",
    timeBound: RE_TIMEBOUND.test(goalText),
  };
}

function goalConfidenceAndFlag(smart: Smart): { confidence: "high" | "medium" | "low"; flag: string } {
  if (!smart.timeBound) return { confidence: "low", flag: "Not fully SMART — no timeframe detected. Review before accepting." };
  if (!smart.measurable) return { confidence: "low", flag: "Not fully SMART — no measurable criterion detected. Review before accepting." };
  const met = Number(smart.specific) + Number(smart.measurable) + Number(smart.achievable) + Number(smart.relevant) + Number(smart.timeBound);
  return met === 5 ? { confidence: "high", flag: "" } : { confidence: "medium", flag: "" };
}

/** Back-compat text seam (already-extracted text). Prefer extractDocument for uploads. */
export function extractText(input: { text?: string }): string {
  return (input.text ?? "").replace(/\r\n/g, "\n");
}

/** Pull readable text from a (possibly FlateDecode-compressed) PDF: inflate streams, then collect the
 *  PDF text-show operator literals. Handles text-based PDFs deterministically without a native dep. */
function extractPdfText(buf: Buffer): string {
  const raw = buf.toString("latin1");
  let corpus = raw;
  // Inflate each FlateDecode stream and append its decoded text to the corpus.
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m: RegExpExecArray | null;
  while ((m = streamRe.exec(raw))) {
    try {
      const inflated = inflateSync(Buffer.from(m[1], "latin1"));
      corpus += "\n" + inflated.toString("latin1");
    } catch {
      /* not a zlib stream (e.g. already plain) — ignore */
    }
  }
  const out: string[] = [];
  // (literal) Tj  and  [ (a) (b) ] TJ  text-showing operators
  const litRe = /\(((?:\\.|[^()\\])*)\)/g;
  const UNESCAPE: Record<string, string> = { n: "\n", r: "\r", t: "\t", "(": "(", ")": ")", "\\": "\\" };
  let t: RegExpExecArray | null;
  while ((t = litRe.exec(corpus))) {
    const s = t[1].replace(/\\([()\\nrt])/g, (_, c: string) => UNESCAPE[c] ?? c);
    if (s.trim()) out.push(s);
  }
  return out.join(" ").replace(/\s+\n/g, "\n").trim();
}

/** Optional external OCR provider (PyMuPDF/Tesseract behind OCR_SVC_URL). Returns null when unset. */
async function ocrViaProvider(buf: Buffer, mimeType: string): Promise<string | null> {
  const url = process.env.OCR_SVC_URL;
  if (!url) return null;
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": mimeType || "application/octet-stream" }, body: new Uint8Array(buf) });
    if (!res.ok) return null;
    const out = (await res.json()) as { text?: string };
    return out.text ?? null;
  } catch {
    return null;
  }
}

/**
 * Document extraction seam for IEP uploads. Accepts already-extracted text, a base64 text file, or a
 * base64 PDF (inflate + text-operator extraction; external OCR via OCR_SVC_URL for scanned PDFs).
 */
export async function extractDocument(input: { text?: string; fileBase64?: string; mimeType?: string }): Promise<string> {
  if (input.text && input.text.trim()) return input.text.replace(/\r\n/g, "\n");
  if (!input.fileBase64) return "";
  const buf = Buffer.from(input.fileBase64, "base64");
  const mime = input.mimeType ?? "";
  const isPdf = mime === "application/pdf" || buf.subarray(0, 5).toString("latin1") === "%PDF-";
  if (isPdf) {
    const naive = extractPdfText(buf);
    if (naive.trim()) return naive;
    const ocr = await ocrViaProvider(buf, "application/pdf");
    if (ocr && ocr.trim()) return ocr;
    throw new Error("ocr_unavailable"); // scanned PDF + no OCR provider configured
  }
  // text/* or unknown → best-effort UTF-8 decode
  return buf.toString("utf8").replace(/\r\n/g, "\n");
}

/**
 * Extract candidate IEP items from document text with source offsets + confidence.
 * Deterministic, dependency-free — the real logic the design's "review" phase binds to.
 */
export function extractIep(text: string): Extracted[] {
  const out: Extracted[] = [];

  // GOALS — numbered items (e.g. "1. By May 2026, ... 80% accuracy across 3 probes.")
  const goalRe = /(?:^|\n)\s*\d+[.)]\s+([\s\S]+?)(?=(?:\n\s*\d+[.)]\s)|(?:\n\s*[A-Z][A-Z &]{3,})|$)/g;
  for (let m = goalRe.exec(text); m; m = goalRe.exec(text)) {
    const body = m[1].trim();
    if (body.length < 12) continue;
    const start = m.index + m[0].indexOf(body);
    const smart = validateSmart(body);
    const { confidence, flag } = goalConfidenceAndFlag(smart);
    out.push({ kind: "goal", text: body, start, end: start + body.length, confidence, smart, flag });
  }

  // SERVICES — any clause carrying a "N min/week" (or "minutes per week") dosage.
  const svcRe = /([A-Za-z][^.;\n]*?\b(\d+)\s*min(?:ute)?s?\s*\/?\s*(?:per\s*)?week\b[^.;\n]*)/gi;
  for (let m = svcRe.exec(text); m; m = svcRe.exec(text)) {
    const body = m[1].trim().replace(/^[•\-\s]+/, "");
    const minutes = Number(m[2]);
    const start = m.index + m[0].indexOf(body);
    const confidence = body.length > 6 && minutes > 0 ? "high" : "medium";
    out.push({ kind: "service", text: body, start, end: start + body.length, confidence, flag: "" });
  }

  // ACCOMMODATIONS — the "Accommodations: …" clause (kept as one reviewable item).
  const accRe = /accommodations?:\s*([^.\n]+)/i;
  const acc = accRe.exec(text);
  if (acc) {
    const body = acc[1].trim();
    const start = acc.index + acc[0].indexOf(body);
    out.push({ kind: "accommodation", text: body, start, end: start + body.length, confidence: "high", flag: "" });
  }

  // PRESENT LEVELS (PLAAFP) — the paragraph under the present-levels heading.
  const plRe = /(?:present\s+levels?[^\n]*|plaafp)\n+([\s\S]+?)(?=\n\s*[A-Z][A-Z &]{3,}|$)/i;
  const pl = plRe.exec(text);
  if (pl) {
    const body = pl[1].trim().split(/\n{2,}/)[0].trim();
    if (body.length > 12) {
      const start = pl.index + pl[0].indexOf(body);
      const confidence = RE_MEASURABLE.test(body) ? "high" : "medium";
      out.push({ kind: "present_level", text: body, start, end: start + body.length, confidence, flag: "" });
    }
  }

  return out;
}

const overall = (items: Extracted[]): number =>
  items.length ? Math.round(items.reduce((a, x) => a + CONF_SCORE[x.confidence], 0) / items.length) : 0;

// ---------- service layer (tenant-scoped, audited) ----------

async function learnerName(db: Db, actor: Actor, learnerId: string): Promise<string> {
  const [l] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  return l ? `${l.firstName} ${l.lastName}` : learnerId;
}

function toContract(row: s.IepIngestionRow, items: s.IepIngestionItemRow[], name: string, sourceText: string): IepIngestion {
  const itemsOut: IepIngestionItem[] = items.map((it) => ({
    id: it.id,
    kind: it.kind as Kind,
    type: TYPE_LABEL[it.kind as Kind] ?? it.kind,
    text: it.decision === "amended" && it.editedText ? it.editedText : it.text,
    confidence: it.confidence as "high" | "medium" | "low",
    smart: it.smart as Smart,
    flag: it.flag,
    decision: it.decision as IepIngestionItem["decision"],
    sourceStart: it.sourceStart,
    sourceEnd: it.sourceEnd,
  }));
  const accepted = itemsOut.filter((i) => i.decision === "accepted" || i.decision === "amended").length;
  const rejected = itemsOut.filter((i) => i.decision === "rejected").length;
  const pending = itemsOut.length - accepted - rejected;
  return {
    id: row.id, learnerId: row.learnerId, learnerName: name, fileName: row.sourceFileName,
    status: row.status as IepIngestion["status"], sourceText,
    items: itemsOut, counts: { accepted, pending, rejected },
    draftProfileId: row.draftProfileId || undefined,
  };
}

/** Phase 1→3: ingest a document, extract candidates, persist for review. Returns review-ready state. */
export async function createIngestion(
  db: Db, actor: Actor, input: { learnerId: string; fileName: string; text?: string; fileBase64?: string; mimeType?: string },
): Promise<IepIngestion | null> {
  if (!(await assertCanReadLearner(db, actor, input.learnerId))) return null;
  const sourceText = await extractDocument({ text: input.text, fileBase64: input.fileBase64, mimeType: input.mimeType });
  const extracted = extractIep(sourceText);

  const [ing] = await db.insert(s.iepIngestions).values({
    tenantId: actor.tenantId, learnerId: input.learnerId, sourceFileName: input.fileName,
    sourceRef: `blob://iep-import/${actor.tenantId}/${Date.now()}`, status: "review",
    overallConfidence: overall(extracted), createdBy: actor.id,
  }).returning();

  if (extracted.length) {
    await db.insert(s.iepIngestionItems).values(extracted.map((e) => ({
      tenantId: actor.tenantId, ingestionId: ing.id, kind: e.kind, text: e.text,
      confidence: e.confidence, smart: e.smart ?? {}, flag: e.flag, sourceStart: e.start, sourceEnd: e.end,
    })));
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "ingest_iep", resource: "iep/ingestion", subjectId: input.learnerId, details: { fileName: input.fileName, items: extracted.length } });

  const items = await db.select().from(s.iepIngestionItems).where(eq(s.iepIngestionItems.ingestionId, ing.id)).orderBy(asc(s.iepIngestionItems.createdAt));
  return toContract(ing, items, await learnerName(db, actor, input.learnerId), sourceText);
}

async function loadIngestion(db: Db, actor: Actor, ingestionId: string): Promise<s.IepIngestionRow | null> {
  const [ing] = await db.select().from(s.iepIngestions).where(and(eq(s.iepIngestions.tenantId, actor.tenantId), eq(s.iepIngestions.id, ingestionId)));
  return ing ?? null;
}

export async function getIngestion(db: Db, actor: Actor, ingestionId: string): Promise<IepIngestion | null> {
  const ing = await loadIngestion(db, actor, ingestionId);
  if (!ing) return null;
  if (!(await assertCanReadLearner(db, actor, ing.learnerId))) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_iep_ingestion", resource: `iep/ingestion/${ingestionId}`, subjectId: ing.learnerId });
  const items = await db.select().from(s.iepIngestionItems).where(eq(s.iepIngestionItems.ingestionId, ing.id)).orderBy(asc(s.iepIngestionItems.createdAt));
  return toContract(ing, items, await learnerName(db, actor, ing.learnerId), "");
}

/** Record a per-item human decision (accept / edit+accept / reject / reopen). Audited. */
export async function decideItem(
  db: Db, actor: Actor, ingestionId: string, itemId: string,
  input: { decision: "accepted" | "amended" | "rejected" | "pending"; editedText?: string },
): Promise<IepIngestion | null> {
  const ing = await loadIngestion(db, actor, ingestionId);
  if (!ing) return null;
  if (!(await assertCanReadLearner(db, actor, ing.learnerId))) return null;
  const [item] = await db.select().from(s.iepIngestionItems).where(and(eq(s.iepIngestionItems.tenantId, actor.tenantId), eq(s.iepIngestionItems.id, itemId), eq(s.iepIngestionItems.ingestionId, ingestionId)));
  if (!item) return null;

  await db.update(s.iepIngestionItems).set({
    decision: input.decision,
    editedText: input.decision === "amended" ? (input.editedText?.trim() || item.text) : item.editedText,
    decidedBy: input.decision === "pending" ? "" : actor.id,
    decidedAt: input.decision === "pending" ? null : new Date(),
  }).where(eq(s.iepIngestionItems.id, itemId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "decide_iep_ingestion_item", resource: `iep/ingestion/${ingestionId}/item/${itemId}`, subjectId: ing.learnerId, details: { decision: input.decision } });

  const items = await db.select().from(s.iepIngestionItems).where(eq(s.iepIngestionItems.ingestionId, ingestionId)).orderBy(asc(s.iepIngestionItems.createdAt));
  return toContract({ ...ing }, items, await learnerName(db, actor, ing.learnerId), "");
}

/**
 * Phase 4: promote the accepted/amended items into a **DRAFT** iep_profile + child records.
 * Never produces an active IEP — the draft then enters the normal team-agreement + e-sign flow.
 */
export async function finalizeDraft(
  db: Db, actor: Actor, ingestionId: string,
): Promise<{ profileId: string; learnerId: string; importedCount: number } | null> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  const ing = await loadIngestion(db, actor, ingestionId);
  if (!ing) return null;
  if (!(await assertCanReadLearner(db, actor, ing.learnerId))) return null;
  if (ing.status === "done" && ing.draftProfileId) {
    return { profileId: ing.draftProfileId, learnerId: ing.learnerId, importedCount: 0 };
  }
  const items = await db.select().from(s.iepIngestionItems).where(eq(s.iepIngestionItems.ingestionId, ingestionId));
  const accepted = items.filter((i) => i.decision === "accepted" || i.decision === "amended");
  if (accepted.length === 0) throw new Error("no_accepted_items");
  const valueOf = (i: s.IepIngestionItemRow) => (i.decision === "amended" && i.editedText ? i.editedText : i.text);

  const [profile] = await db.insert(s.iepProfiles).values({
    tenantId: actor.tenantId, learnerId: ing.learnerId, status: "draft",
    reviewDate: new Date(Date.now() + 30 * 86_400_000), eligibilityPrimary: "Imported (pending review)",
    lastAutoUpdateAt: new Date(), lastAutoUpdateSource: `imported from ${ing.sourceFileName || "document"}`,
  }).returning();

  for (const it of accepted) {
    const text = valueOf(it);
    if (it.kind === "goal") {
      await db.insert(s.iepGoals).values({ tenantId: actor.tenantId, profileId: profile.id, learnerId: ing.learnerId, domain: domainOf(text), text, statusKind: "monitor", statusLabel: "Imported — monitor", measure: "Imported" });
    } else if (it.kind === "service") {
      const min = Number(/(\d+)\s*min/i.exec(text)?.[1] ?? 0);
      await db.insert(s.iepServices).values({ tenantId: actor.tenantId, profileId: profile.id, name: text, minutesPerWeek: min, freq: min ? `${min} min/week` : "" });
    } else if (it.kind === "accommodation") {
      await db.insert(s.iepAccommodations).values({ tenantId: actor.tenantId, profileId: profile.id, kind: "accommodation", name: text });
    } else {
      await db.insert(s.iepPlaafp).values({ tenantId: actor.tenantId, profileId: profile.id, area: "Imported present levels", text });
    }
  }

  await db.update(s.iepIngestions).set({ status: "done", draftProfileId: profile.id, completedAt: new Date(), updatedAt: new Date() }).where(eq(s.iepIngestions.id, ingestionId));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "finalize_iep_ingestion", resource: `iep/ingestion/${ingestionId}`, subjectId: ing.learnerId, details: { profileId: profile.id, imported: accepted.length } });
  await publish(db, { type: EVENTS.IEP_INGESTED, tenantId: actor.tenantId, subjectId: ing.learnerId, source: "iep", payload: { ingestionId, profileId: profile.id, imported: accepted.length } });

  return { profileId: profile.id, learnerId: ing.learnerId, importedCount: accepted.length };
}
