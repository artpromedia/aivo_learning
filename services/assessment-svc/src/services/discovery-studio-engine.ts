import { createHash } from "node:crypto";
import { parseDiscoveryActivity } from "@aivo/aivo-intelligence-contracts";
import { resolveBaselineSnapshot } from "./baseline-bank-provider.js";
import { assessSnapshotCoverage, parseGrade } from "./baseline-bank-readiness.js";
import { applyPlacementLanguage, decidePlacementLanguage } from "./placement-language.js";
import { resolveLearnerInstructionLanguage } from "./learner-instruction-language.js";
import { baselineItemMode } from "./baseline-item-mode.js";
import { resumeDiscoveryBundle, startDiscoveryBundle, submitDiscoveryResponse } from "./baseline-discovery-session.js";
import { makeSnapshot, type RenderSafeItem, type ScoredBankItem } from "./baseline-bank.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 as bp } from "./discovery-coverage-blueprint.js";
import { generateStudioSurface, studioCertified } from "./discovery-studio-generator.js";
import { ALLOWED_KINDS, DiscoveryEngineUnavailable, isServeableAnchor, studioTopic, type DiscoveryEngineContext,
  type DiscoveryHistoryEntry, type DiscoveryIssue, type StudioSection } from "./discovery-studio-scoring.js";

export * from "./discovery-studio-scoring.js";

export interface DiscoveryIssueRequest {
  tenantId: string;
  learnerId: string;
  enrolledGrade: string | number;
  supportContext: DiscoveryEngineContext;
  history: readonly DiscoveryHistoryEntry[];
  activityId: string;
}

const labels = {
  math: ["Mathematics","Mathematical reasoning"],
  "ela.reading": ["English language arts","Reading"],
  "ela.writing": ["English language arts","Writing"],
  sel: ["Social and emotional learning","Everyday situations"],
} as const;

function makeIssue(
  item: ScoredBankItem, surface: RenderSafeItem, q: DiscoveryIssueRequest,
  cursor: DiscoveryIssue["cursor"], bankContentHash: string, contentLanguage: string, placementLanguage: DiscoveryIssue["placementLanguage"],
): DiscoveryIssue {
  if (!isServeableAnchor(item)) throw new DiscoveryEngineUnavailable("unsupported","unavailable_anchor_format");
  const section = item.section as StudioSection;
  const [domain,defaultStrand] = labels[section];
  // A reviewed strand label can distinguish comprehension from decoding or composition.
  // Fall back to the section when the bank contains only a technical code.
  const label = item.subDomain?.replace(/[_-]+/g," ").trim();
  const strand = label && /^[\p{L}][\p{L}\p{M} &]{2,89}$/u.test(label)
    ? label.charAt(0).toUpperCase() + label.slice(1) : defaultStrand;
  const index = item.choices.findIndex(o => o.id === item.answerKey);
  // Stable public tokens cannot reveal an answer encoded in an authored id or catalogue skill code.
  const skillId = "work-" + createHash("sha256").update(q.activityId + "/" + item.baseline.skillId).digest("hex").slice(0,18);
  const activity = parseDiscoveryActivity({
    schemaVersion: "aivo.discovery.activity/1", id: q.activityId,
    domain, strand, skillId, prompt: [surface.prompt,surface.support?.hint].filter(Boolean).join("\n\n"),
    supports: q.supportContext.supports,
    interaction: { kind:"choice", options:item.choices.map((c,i) => ({id:"o"+(i+1),label:c.label})), minSelections:1,maxSelections:1 },
  });
  return {
    activity, section, cursor, supportedRetest: !!surface.support, choiceIds: item.choices.map(o => o.id),
    bankItemId: item.baseline.id, bankVersion:cursor.bankRef.bankVersion, bankHash:cursor.bankRef.itemPoolSnapshotHash,
    bankContentHash, contentLanguage, placementLanguage, bankSkillId:item.baseline.skillId, gradeBand: item.baseline.gradeBand!, calibrationVersion: item.calibrationVersion ?? null,
    graphSkillId:item.graphSkillId ?? null, difficulty:item.baseline.difficulty,
    discrimination:item.baseline.discrimination ?? 1, guessing:item.baseline.guessing ?? 0,
    evidenceScope:section === "sel" ? "observation" : "reviewed",
    privateRubric:section === "sel" ? null : { expected: {kind:"choice",selected:["o"+(index+1)]} },
    provenance:{source:"reviewed_bank",model:null,modelVersion:null,receiptId:null,deploymentId:null,promptVersion:null,fallbackReason:null},
  };
}

function preferredInput(mode: string | undefined): string | null {
  const normalized = mode?.toLowerCase();
  return normalized && ["typed","text","aac","speech","spoken","point","touch","draw","ink","keyboard"].includes(normalized)
    ? normalized : null;
}

export async function issueNextDiscoveryActivity(
  db: Parameters<typeof resolveBaselineSnapshot>[0], req: DiscoveryIssueRequest,
): Promise<DiscoveryIssue|null> {
  const { learnerId, tenantId, supportContext, history } = req;
  const gradeBand = String(req.enrolledGrade);
  if (!learnerId || !tenantId || !req.activityId) throw new DiscoveryEngineUnavailable("configuration","missing_identity");
  const grade = parseGrade(gradeBand);
  if (grade === null || grade < 0 || supportContext.functioningLevel === "PRE_SYMBOLIC")
    throw new DiscoveryEngineUnavailable("unsupported","observational_pathway_required");
  const last = history.at(-1);
  const params = {learnerId,gradeBand,selectionVersion:"discovery-v1" as const,
    ...(last ? {bankVersion:last.issue.bankVersion} : {})};
  const source = await resolveBaselineSnapshot(db,params).catch(() => {throw new DiscoveryEngineUnavailable("configuration","frozen_bank_unavailable");});
  // Preserve the frozen bank identity. Exclude surfaces requiring assets this installed skin
  // cannot display, then check coverage again over exactly what can actually be administered.
  const renderable = source.items.filter(isServeableAnchor);
  const supportedSource = renderable.length === source.items.length ? source : makeSnapshot({...source,items:renderable});
  const placementLanguage = last?.issue.placementLanguage ?? supportContext.placementLanguage ?? decidePlacementLanguage({
    snapshot:supportedSource, requested:await resolveLearnerInstructionLanguage(db,{learnerId,tenantId}),
  });
  let snapshot: typeof source;
  try { snapshot = applyPlacementLanguage(supportedSource,placementLanguage); }
  catch { throw new DiscoveryEngineUnavailable("configuration","placement_language_unavailable"); }
  const contentHash = snapshot.bankContentHash;
  if (!contentHash || !assessSnapshotCoverage(snapshot,bp,{gradeBand}).adequate)
    throw new DiscoveryEngineUnavailable("configuration","insufficient_reviewed_coverage");
  if (last && (last.issue.bankHash !== snapshot.itemPoolSnapshotHash || last.issue.bankContentHash !== contentHash))
    throw new DiscoveryEngineUnavailable("conflict","frozen_bank_changed");
  const safeCursor = last && structuredClone(last.issue.cursor);
  const run = !last || !safeCursor ? startDiscoveryBundle({snapshot,bp,exposureSeed:learnerId,
      firstActivityByDomain: supportContext.firstActivityByDomain}) :
    last.issue.provenance.source === "model_probe" ? resumeDiscoveryBundle({ ...safeCursor,snapshot }) :
    submitDiscoveryResponse({ ...safeCursor,snapshot,bp,servedActivityId:last.issue.bankItemId,
      response:last.score.anchorChoiceId, supported:last.issue.supportedRetest, supportRendered:last.issue.supportedRetest,
      skipped:last.score.status === "insufficient" && !last.score.barrier,
      ...(last.score.barrier || (last.issue.section === "ela.reading" && last.issue.activity.supports.includes("readPassage")) ?
        {accessBarrier:{kind:"access_condition"}} : {}) });
  if (!("done" in run)) throw new DiscoveryEngineUnavailable("conflict","discovery_cursor_mismatch");
  if (run.done) return null;
  const surface = run.item;
  if (!surface) throw new DiscoveryEngineUnavailable("conflict","missing_pending_item");
  const item = snapshot.items.find(it => it.baseline.id === surface.servedActivityId);
  if (!item) throw new DiscoveryEngineUnavailable("conflict","unknown_pending_item");
  const { discovery,bankRef,itemsAnswered } = run;
  const cursor = {discovery,bankRef,itemsAnswered};
  const anchor = makeIssue(item,surface,req,cursor,contentHash,item.contentLanguage ?? snapshot.contentLanguage,placementLanguage);
  const mode = baselineItemMode();
  if (mode === "reviewed_bank") return anchor;
  const fallback = (reason:string) => {
    if (mode === "llm_required") throw new DiscoveryEngineUnavailable(reason === "studio_scorecard_required" ? "configuration" : "model",reason);
    return { ...anchor,provenance:{...anchor.provenance,source:"reviewed_bank_fallback" as const,fallbackReason:reason}};
  };
  if (!studioCertified()) return fallback("studio_scorecard_required");
  // One generated work sample per section. It does not consume an independent bank item or move theta.
  // Condition it on the PREVIOUSLY administered objective. Never disclose a future anchor or its key.
  const probe = !!last && last.issue.section === anchor.section && last.score.status !== "insufficient" &&
    !anchor.supportedRetest && !last.issue.supportedRetest && !history.some(h => h.issue.section === anchor.section && h.issue.provenance.source === "model_probe");
  const seed = probe && last ? snapshot.items.find(it => it.baseline.id === last.issue.bankItemId)! : item;
  if (!seed) throw new DiscoveryEngineUnavailable("conflict","unknown_probe_seed");
  try {
    // Scope was checked at intake. Never query an unscoped learner-wide adult interest list.
    const avoids = (supportContext.avoidTopics ?? []).filter(s => typeof s === "string" && s.length > 0 && s.length <= 80);
    const excluded = [...new Set(avoids.map(s => studioTopic(s)).filter((s): s is string => !!s))];
    const chosen = studioTopic(supportContext.theme);
    const theme = chosen && !excluded.includes(chosen) ? chosen : null;
    const section = anchor.section;
    const seedIssue = probe && last ? {...last.issue,activity:{...last.issue.activity,id:req.activityId},cursor} : anchor;
    const generated = await generateStudioSurface(tenantId,{
      task:probe ? "probe" : "frame",section,objective:seed.graphSkillId || seed.baseline.skillId,
      seedPrompt:seed.prompt,gradeBand:String(seed.baseline.gradeBand),theme,
      avoidTopics:excluded,locale:seed.contentLanguage ?? snapshot.contentLanguage,
      availableKinds:ALLOWED_KINDS[section], supports:anchor.activity.supports,
      preferredInput:preferredInput(supportContext.responseMode),
    },{...seedIssue.activity,supports:anchor.activity.supports},seedIssue.privateRubric);
    const text = JSON.stringify(generated.activity).toLowerCase();
    if (avoids.some(s => s.length > 1 && text.includes(s.toLowerCase()))) return fallback("excluded_topic");
    return probe ? {...seedIssue,...generated,choiceIds:[],supportedRetest:false,evidenceScope:section === "sel" ? "observation":"supplemental"} :
      {...anchor,...generated};
  } catch (e) {
    return fallback(e instanceof DiscoveryEngineUnavailable ? e.code : "invalid_or_unavailable_generation");
  }
}
