import { createHash } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { estimateSubjects, type BaselineItem } from "@aivo/adaptive-baseline";
import {
  assessEvidenceSufficiency, normalizeExtendedGradeBand, resolveMeasurementClaimDetail,
  validateScaleArtifact, type ValidatedScaleArtifact,
} from "@aivo/scoring";
import type { DiscoveryGradeMeasurement, DiscoveryResultsRow } from "@aivo/aivo-intelligence-contracts";
import type { ScoredServing } from "./discovery-result-builder.js";
import { hasReviewedCalibration } from "./discovery-placement-eligibility.js";

type Subject = DiscoveryGradeMeasurement["subjectKey"];
const subjectFor = {math:"math","ela.reading":"reading","ela.writing":"writing"} as const;
interface Release {
  id:string; section:keyof typeof subjectFor; content_language:string; construct_label:string;
  items:unknown; min_independent:number; min_distinct_skills:number; frame_prompt_version:string|null;
  document:Record<string,unknown>; digest:string;
}
export interface DiscoveryScaleInput {
  tenantId:string; learnerId:string; sessionId:string; history:readonly ScoredServing[]; rows:DiscoveryResultsRow[];
}
interface ScaleTransaction { execute(query:SQL):PromiseLike<unknown> }
function listRows<T>(result:unknown):T[] {
  return (Array.isArray(result) ? result : (result as {rows:T[]}).rows) as T[];
}
function reviewedItems(value:unknown):Map<string,{skill:string;calibration:string}>|null {
  if (!Array.isArray(value) || value.length < 6 || value.length > 4096) return null;
  const byItem = new Map<string,{skill:string;calibration:string}>();
  for (const row of value) {
    if (!row || typeof row !== "object" || Array.isArray(row) ||
        Object.keys(row).some(key=>!["itemId","skill","calibration"].includes(key)) ||
        ![row.itemId,row.skill,row.calibration].every(s=>typeof s==="string" && s.trim().length>0 && s.length<=256) ||
        !hasReviewedCalibration(row.calibration) || byItem.has(row.itemId)) return null;
    byItem.set(row.itemId,{skill:row.skill,calibration:row.calibration});
  }
  return byItem;
}
const gradeText = (value:number) => value===0 ? "kindergarten" : "Grade "+value;
function measuredRow(row:DiscoveryResultsRow, history:readonly ScoredServing[], release:Release,
  artifact:ValidatedScaleArtifact, enrolled:string, now:Date):DiscoveryResultsRow {
  const subject = subjectFor[release.section];
  const enrolledBand = normalizeExtendedGradeBand(enrolled);
  if (!enrolledBand || enrolledBand==="PRE_K" || enrolledBand==="ADULT" || artifact.subjectKey!==subject ||
      artifact.unit!=="grade_equivalent" || artifact.scope!=="production" || artifact.resolution!==1 ||
      !artifact.method.studyRefs.length || !artifact.method.sampleSize) return row;
  if (!["instructional_start","provisional"].includes(row.status)) return row;
  const manifest = reviewedItems(release.items);
  if (!manifest) return row;
  const sourceIds = new Set(row.sourceRefs);
  if (sourceIds.size!==row.sourceRefs.length) return row;
  const eligible = history.filter(({issue,score})=>
    sourceIds.has(issue.activity.id) && issue.section===release.section && issue.activity.domain===row.domain &&
    issue.activity.strand===row.strand && issue.evidenceScope==="reviewed" && score.status==="scored" &&
    score.independent && score.eligibleForPlacement && !score.barrier && !issue.supportedRetest &&
    !(issue.section==="ela.reading" && issue.activity.supports.includes("readPassage")) &&
    (score.credit===0 || score.credit===1));
  // Bind every qualifying anchor. Picking only a compatible/easier subset or
  // counting repeated presentations would silently change the measured test.
  const first = eligible[0]?.issue;
  if (!first || eligible.length < Math.max(release.min_independent,artifact.claimRules.minIndependentItems) ||
      new Set(eligible.map(s=>s.issue.bankItemId)).size!==eligible.length ||
      new Set(eligible.map(s=>s.issue.activity.id)).size!==eligible.length) return row;
  const bank:BaselineItem[] = [];
  for (const {issue} of eligible) {
    const entry=manifest.get(issue.bankItemId);
    const reference=issue.cursor.bankRef;
    const frozen=reference.bankId===first.cursor.bankRef.bankId && reference.bankVersion===issue.bankVersion &&
      reference.itemPoolSnapshotHash===issue.bankHash && issue.bankHash===first.bankHash &&
      issue.bankVersion===first.bankVersion && issue.bankContentHash===first.bankContentHash &&
      issue.contentLanguage===release.content_language;
    const source=issue.provenance.source;
    const reviewedSurface=source==="reviewed_bank" || source==="reviewed_bank_fallback" ||
      (source==="model_frame" && !!release.frame_prompt_version && issue.provenance.promptVersion===release.frame_prompt_version);
    if (!frozen || !reviewedSurface || !entry || entry.skill!==issue.bankSkillId ||
        entry.calibration!==issue.calibrationVersion || !issue.bankHash || !issue.bankContentHash ||
        !Number.isFinite(issue.difficulty) || !Number.isFinite(issue.discrimination) || issue.discrimination<=0 ||
        !Number.isFinite(issue.guessing) || issue.guessing<0 || issue.guessing>=1) return row;
    bank.push({id:issue.bankItemId,subjectId:subject,skillId:entry.skill,difficulty:issue.difficulty,
      discrimination:issue.discrimination,guessing:issue.guessing,modalities:[],lightReading:false});
  }
  const administered=eligible.map(({issue,score})=>({itemId:issue.bankItemId,correct:score.credit===1,responseTimeMs:0}));
  // The shared estimator reads outcomes + item parameters; it does not read
  // response time for ability. No speed, diagnosis or other attribute is inferred.
  const estimate=estimateSubjects({administered},bank,{mode:"posterior",priorTheta:0,keyOf:key=>key})[subject];
  if (!estimate || estimate.mode!=="posterior" || !estimate.converged || estimate.floorBound || estimate.ceilingBound ||
      estimate.distinctSkills<release.min_distinct_skills || assessEvidenceSufficiency(estimate).level!=="sufficient") return row;
  const {claim,openLower,openUpper}=resolveMeasurementClaimDetail({estimate,artifact,enrolledBand,
    context:{bankId:first.cursor.bankRef.bankId,bankVersion:first.bankVersion,bankContentHash:first.bankContentHash,
      contentLanguage:release.content_language,now}});
  if ((claim.kind!=="point" && claim.kind!=="range") || !claim.artifact || openLower || openUpper ||
      claim.lower===null || claim.upper===null || claim.lower<0 || claim.upper>12) return row;
  const gradeLow=claim.kind==="point" ? claim.value : claim.lower;
  const gradeHigh=claim.kind==="point" ? claim.value : claim.upper;
  if (gradeLow===null || gradeHigh===null || !Number.isInteger(gradeLow) || !Number.isInteger(gradeHigh) ||
      (claim.kind==="range" && gradeLow===gradeHigh)) return row;
  const measurement:DiscoveryGradeMeasurement={unit:"grade_equivalent",subjectKey:subject,gradeLow,gradeHigh,
    intervalLow:claim.lower,intervalHigh:claim.upper,scaleKey:artifact.key,scaleVersion:artifact.version,
    scaleDigest:artifact.digest,releaseId:release.id};
  return {...row,status:claim.kind==="point" ? "measured_point" : "measured_range",measurement,
    result:release.construct_label+": "+(gradeLow===gradeHigh ? gradeText(gradeLow) : gradeText(gradeLow)+" to "+gradeText(gradeHigh))+".",
    evidence:eligible.length+" independently scored reviewed items across "+estimate.distinctSkills+" skills. Scale "+
      artifact.key+" version "+artifact.version+".",
    confidence:"The reviewed scale gives an interval from "+gradeText(claim.lower)+" to "+gradeText(claim.upper)+".",
    nextStep:"Use this result for "+release.construct_label+" and check it against work in the first lessons.",
    sourceRefs:eligible.map(({issue})=>issue.activity.id)};
}

/** Call inside the finalization transaction, after the learner-consent lock. No write or model call here. */
export async function applyReviewedReportingScales(tx:ScaleTransaction, input:DiscoveryScaleInput):Promise<DiscoveryResultsRow[]> {
  const [run]=listRows<{enrolled:string;as_of:Date|string;consent:boolean;ledger_matches:boolean}>(await tx.execute(sql`
    SELECT r.enrolled_grade AS enrolled, now() AS as_of, discovery_has_consent(r.tenant_id,r.learner_id) AS consent,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('issue',s.private_issue,'score',s.score) ORDER BY ordinal),'[]')
         FROM discovery_player_servings s WHERE run_id=r.id AND submitted_at IS NOT NULL)
        = ${JSON.stringify(input.history)}::jsonb AS ledger_matches
    FROM discovery_player_runs r WHERE r.tenant_id=${input.tenantId}::uuid AND r.learner_id=${input.learnerId}::uuid
      AND r.id=${input.sessionId}::uuid AND r.phase='finalizing' FOR SHARE OF r`));
  if (!run?.consent || !run.ledger_matches) throw new Error("Discovery scale evaluation requires the scoped, consented finalization ledger.");
  if (input.rows.some(row=>row.measurement || row.status==="measured_point" || row.status==="measured_range"))
    throw new Error("Discovery measurement input must be unscaled.");
  // Require the same explicit key@version#digest release pin used by the existing calibration registry.
  const pins=new Set((process.env.AIVO_SCALE_ARTIFACT_PINS ?? "").split(",").map(pin=>pin.trim()).filter(Boolean));
  if (!pins.size) return input.rows;
  const available=listRows<Release>(await tx.execute(sql`
    SELECT r.id,r.section,r.content_language,r.construct_label,r.items,r.min_independent,r.min_distinct_skills,r.frame_prompt_version,
      a.document,a.digest FROM discovery_reporting_releases r JOIN measurement_scale_artifacts a ON a.id=r.scale_id
    WHERE r.tenant_id=${input.tenantId}::uuid AND r.released_at<=now() AND r.withdrawn_at IS NULL
      AND a.scope='production' AND a.unit='grade_equivalent' AND a.withdrawn_at IS NULL AND a.approved_at<=now()
      AND now()>=a.validity_from AND (a.validity_to IS NULL OR now()<a.validity_to)
    FOR SHARE OF a,r`));
  const now=new Date(run.as_of);
  const releases=available.flatMap(release=>{
    const doc=release.document;
    if (!pins.has(String(doc.key)+"@"+String(doc.version)+"#"+release.digest)) return [];
    const checked=validateScaleArtifact({...doc,digest:release.digest,withdrawnAt:null,withdrawnReason:null},
      {now,production:true,sha256Hex:text=>createHash("sha256").update(text).digest("hex")});
    return checked.ok ? [{release,artifact:checked.artifact}] : [];
  });
  return input.rows.map(row=>{
    const candidates = releases.map(({release,artifact})=>measuredRow(row,input.history,release,artifact,run.enrolled,now))
      .filter(next=>next!==row);
    return candidates.length===1 ? candidates[0]! : row;
  });
}

export interface DiscoveryAcademicPlacement extends DiscoveryGradeMeasurement {
  targetGrade:string; currentInstructionalLevel:string; currentIndependentLevel:string|null; exactGradeEquivalent:string|null;
  bandLabel:string|null; calibration:"point"|"band"; source:"baseline"; evidenceSources:string[]; assessedAt:string;
  sufficiency:{level:"sufficient"}; reportingRow:string;
}
export function buildDiscoveryAcademicPlacements(rows:readonly DiscoveryResultsRow[],enrolledGrade:string,completedAt:string) {
  const placements:Partial<Record<Subject,DiscoveryAcademicPlacement>>={};
  for (const row of rows) {
    const m=row.measurement;
    if (!m || !row.sourceRefs.length || !["measured_point","measured_range"].includes(row.status)) continue;
    if (placements[m.subjectKey]) throw new Error("Multiple discovery measurements for one placement subject.");
    const level=(grade:number)=>grade===0 ? "K" : String(grade);
    const point=row.status==="measured_point";
    placements[m.subjectKey]={...m,targetGrade:enrolledGrade,currentInstructionalLevel:level(m.gradeLow),
      currentIndependentLevel:point ? level(m.gradeLow) : null,exactGradeEquivalent:point ? level(m.gradeLow) : null,
      bandLabel:point ? null : level(m.gradeLow)+"-"+level(m.gradeHigh),calibration:point ? "point":"band",
      source:"baseline",evidenceSources:[...row.sourceRefs],assessedAt:completedAt,sufficiency:{level:"sufficient"},reportingRow:row.key};
  }
  return placements;
}
