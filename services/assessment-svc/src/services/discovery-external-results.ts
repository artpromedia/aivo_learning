import { sql } from "drizzle-orm";
import type { DiscoveryResultsRow } from "@aivo/aivo-intelligence-contracts";
import { rows } from "./prelearner-store.js";
import { buildCommunicationProfile, type SpeechAssessmentEvidence } from "./speech-sel-producer.js";
import type { Run } from "./discovery-player-store.js";

export async function communicationRows(tx:any,run:Run):Promise<DiscoveryResultsRow[]> {
  // Only use IDs pinned by the access/receipt resolver for this child at start.
  // The legacy speech loader looks across the child's history. Its pure
  // producer can instead consume the exact bounded, authorized source here.
  const refIds=run.reported.sourceRefs.flatMap(s=>{
    const id=s.split("/").at(-1);
    return id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)?[id]:[];
  });
  const evidence=refIds.length ? await rows<SpeechAssessmentEvidence & {id:string}>(tx,
    sql`SELECT id,instrument_version AS "instrumentVersion",areas_of_focus AS "areasOfFocus",
      strengths,challenges,communication_notes AS "communicationNotes",
      recommended_accommodations AS "recommendedAccommodations",completed_at AS "completedAt"
      FROM therapist_assessments WHERE learner_id=${run.learner_id} AND tenant_id=${run.tenant_id}
      AND therapy_discipline='speech' AND id IN (SELECT jsonb_array_elements_text(${JSON.stringify(refIds)}::jsonb)::uuid)
      AND completed_at IS NOT NULL AND completed_at<=${new Date(run.completed_at!).toISOString()}::timestamptz
      ORDER BY completed_at DESC,id LIMIT 1`) : [];
  const e=evidence[0];
  const common={domain:"Speech and communication",strand:"Communication",key:"external-speech"};
  if(!e) return [{...common,status:"not_assessed",result:"Communication was not assessed in this discovery round.",
    evidence:"No applicable completed external speech assessment was pinned to this run.",confidence:"No placement assigned.",
    nextStep:"Use a separately authorized communication assessment if this area needs review.",sourceRefs:[]}];
  const actual=buildCommunicationProfile({speech:{...e,completedAt:new Date(e.completedAt!).toISOString(),
    areasOfFocus:e.areasOfFocus ?? [],strengths:e.strengths ?? [],challenges:e.challenges ?? [],
    recommendedAccommodations:e.recommendedAccommodations ?? []}});
  if (!actual) return [{...common,status:"provisional",result:"An external speech assessment is on record.",
    evidence:"The source has insufficient governed detail for a dimension result.",confidence:"Provisional.",
    nextStep:"Coordinate with the speech-language professional.",sourceRefs:[e.id]}];
  return actual.dimensions.map(d=>({...common,key:"external-speech-"+d.key,strand:d.key.replace(/_/g," "),
    status:"observed" as const,result:d.level==="strength"?"The external assessment identified a strength.":"The external assessment identified an area of focus.",
    evidence:"A completed speech-language assessment contributed this finding. Discovery did not administer a speech task.",
    confidence:"Qualitative evidence from the external instrument.",nextStep:"Discuss supports with the coordinating adult and speech-language professional.",
    sourceRefs:[e.id]}));
}
