/**
 * `@aivo/skill-graphs` — static, standards-anchored curriculum graphs.
 *
 * v0.2 ships starter seed graphs for every tutor in the catalog: math
 * (CCSS-K), science (NGSS K–2 Physical Science), ELA (CCSS-K),
 * social studies (C3 K–2), geography (NCGE K–2), coding (CSTA 1A),
 * speech (ASHA early childhood), SEL (CASEL 5 K–2), music (NCAS K–2),
 * PE & health (SHAPE K–2), world languages (ACTFL Novice Low),
 * STEM/engineering (NGSS 3-5-ETS1), life skills (CEC 6+), and creative
 * arts (NCAS K–2). Future versions deepen each graph and add higher
 * grade bands.
 */
export type {
  FrameworkId,
  FrameworkRef,
  Subject,
  GradeBand,
  Skill,
  SkillGraph,
  SkillGraphAttestation,
  SkillGraphStatus,
  GraphIssue,
} from "./types.js";

export {
  GRAPH_ATTESTATIONS,
  getGraphAttestation,
  graphBandCoverage,
  isGraphProductionReady,
} from "./attestations.js";

export {
  validateGraph,
  indexGraph,
  getSkill,
  topologicalSort,
  findByFrameworkCode,
  prerequisiteClosure,
} from "./graph.js";

export { ccssMathKindergarten } from "./seeds/ccss-math-k.js";
export { ccssMath1To8 } from "./seeds/ccss-math-1-8.js";
export { ccssMath9To12 } from "./seeds/ccss-math-9-12.js";
export { ngssK2PhysicalScience } from "./seeds/ngss-k2-physical-science.js";
export { ngssScience3To8 } from "./seeds/ngss-science-3-8.js";
export { ngssScience9To12 } from "./seeds/ngss-science-9-12.js";
export { ccssElaKindergarten } from "./seeds/ccss-ela-k.js";
export { ccssEla1To8 } from "./seeds/ccss-ela-1-8.js";
export { ccssEla9To12 } from "./seeds/ccss-ela-9-12.js";
export { ccssWritingK8 } from "./seeds/ccss-writing-k-8.js";
export { c3SocialStudiesK2 } from "./seeds/c3-social-studies-k2.js";
export { c3SocialStudies3To8 } from "./seeds/c3-social-studies-3-8.js";
export { c3SocialStudies9To12 } from "./seeds/c3-social-studies-9-12.js";
export { ngsGeographyK2 } from "./seeds/ncge-geography-k2.js";
export { ncgeGeography3To12 } from "./seeds/ncge-geography-3-12.js";
export { cstaCodingK2 } from "./seeds/csta-coding-k2.js";
export { cstaCoding3To12 } from "./seeds/csta-coding-3-12.js";
export { ashaSpeechEarly } from "./seeds/asha-speech-early.js";
export { ashaSpeechSchoolAge } from "./seeds/asha-speech-school-age.js";
export { aivoEarlyLearningGraph, EARLY_LEARNING_SKILLS, type EarlyLearningSkill } from "./seeds/early-learning.js";
export { caselSelK2 } from "./seeds/casel-sel-k2.js";
export { caselSel3To12 } from "./seeds/casel-sel-3-12.js";
export { ncasMusicK2 } from "./seeds/ncas-music-k2.js";
export { ncasMusic3To8 } from "./seeds/ncas-music-3-8.js";
export { shapePeHealthK2 } from "./seeds/shape-pe-health-k2.js";
export { shapePeHealth3To12 } from "./seeds/shape-pe-health-3-12.js";
export { actflWorldLanguagesNoviceLow } from "./seeds/actfl-world-languages-novice-low.js";
export { actflWorldLanguages7To12 } from "./seeds/actfl-world-languages-7-12.js";
export { ngssEngineeringDesign35 } from "./seeds/ngss-engineering-design-3-5.js";
export { ngssEngineeringDesign6To12 } from "./seeds/ngss-engineering-design-6-12.js";
export { cecLifeSkills6Plus } from "./seeds/cec-life-skills-6-plus.js";
export { cecLifeSkills9To12 } from "./seeds/cec-life-skills-9-12.js";
export { ncasCreativeArtsK2 } from "./seeds/ncas-creative-arts-k2.js";
export { ncasCreativeArts3To12 } from "./seeds/ncas-creative-arts-3-12.js";
export {
  ccssWriting9To12,
  ashaSpeech9To12,
  executiveFunctionK12,
  cecLifeSkillsK5,
  actflWorldLanguagesK5,
  ncasMusic9To12,
  ngssEngineeringK2,
} from "./seeds/catalog-k12-completion.js";
export {
  preKMathFoundations,
  preKElaFoundations,
  preKWritingFoundations,
  preKScienceFoundations,
  preKSelFoundations,
  preKSpeechFoundations,
  preKExecutiveFunctionFoundations,
  preKLifeSkillsFoundations,
  preKCreativeArtsFoundations,
  preKSocialStudiesFoundations,
  preKWorldLanguagesFoundations,
  preKCodingFoundations,
  preKGeographyFoundations,
  preKMusicFoundations,
  preKPeHealthFoundations,
  preKStemEngineeringFoundations,
} from "./seeds/catalog-prek-foundations.js";
// K-12 completion program: band-gap depth graphs (additive — no existing
// node was renamed or removed) plus the ASHA K-2 bridge the speech items
// always implied but no graph carried.
export { ashaSpeechK2 } from "./seeds/asha-speech-k2.js";
export { socialStudiesK12Depth } from "./seeds/social-studies-k12-depth.js";
export { codingK12Depth } from "./seeds/coding-k12-depth.js";
export { selK12Depth } from "./seeds/sel-k12-depth.js";
export { geographyK12Depth } from "./seeds/geography-k12-depth.js";
export { musicK12Depth } from "./seeds/music-k12-depth.js";
export { peHealthK12Depth } from "./seeds/pe-health-k12-depth.js";
export { stemEngineeringK12Depth } from "./seeds/stem-engineering-k12-depth.js";
export { creativeArtsK12Depth } from "./seeds/creative-arts-k12-depth.js";
// K12-2 Wave 1: draft universe-expansion graphs (one per subject, K-8).
export { k12w1MathK8 } from "./seeds/k12w1-math-k-8.js";
export { k12w1ReadingK8 } from "./seeds/k12w1-reading-k-8.js";
export { k12w1WritingK8 } from "./seeds/k12w1-writing-k-8.js";
export { k12w1ScienceK8 } from "./seeds/k12w1-science-k-8.js";
export { k12w1SocialStudiesK8 } from "./seeds/k12w1-social-studies-k-8.js";
export { k12w1SelK8 } from "./seeds/k12w1-sel-k-8.js";

// K12-2 Wave 2: draft expansion graphs, registered before parallel authoring.
export { k12w2ArtK8 } from "./seeds/k12w2-art-k-8.js";
export { k12w2Art9To12 } from "./seeds/k12w2-art-9-12.js";
export { k12w2CodingK8 } from "./seeds/k12w2-coding-k-8.js";
export { k12w2Coding9To12 } from "./seeds/k12w2-coding-9-12.js";
export { k12w2EngineeringK8 } from "./seeds/k12w2-engineering-k-8.js";
export { k12w2Engineering9To12 } from "./seeds/k12w2-engineering-9-12.js";
export { k12w2ExecutiveFunctionK8 } from "./seeds/k12w2-executive-function-k-8.js";
export { k12w2ExecutiveFunction9To12 } from "./seeds/k12w2-executive-function-9-12.js";
export { k12w2GeographyK8 } from "./seeds/k12w2-geography-k-8.js";
export { k12w2Geography9To12 } from "./seeds/k12w2-geography-9-12.js";
export { k12w2LifeK8 } from "./seeds/k12w2-life-k-8.js";
export { k12w2Life9To12 } from "./seeds/k12w2-life-9-12.js";
export { k12w2Math9To12 } from "./seeds/k12w2-math-9-12.js";
export { k12w2MusicK8 } from "./seeds/k12w2-music-k-8.js";
export { k12w2Music9To12 } from "./seeds/k12w2-music-9-12.js";
export { k12w2PhysicalEducationK8 } from "./seeds/k12w2-physical-education-k-8.js";
export { k12w2PhysicalEducation9To12 } from "./seeds/k12w2-physical-education-9-12.js";
export { k12w2Reading9To12 } from "./seeds/k12w2-reading-9-12.js";
export { k12w2Science9To12 } from "./seeds/k12w2-science-9-12.js";
export { k12w2SocialStudies9To12 } from "./seeds/k12w2-social-studies-9-12.js";
export { k12w2Sel9To12 } from "./seeds/k12w2-sel-9-12.js";
export { k12w2SpeechK8 } from "./seeds/k12w2-speech-k-8.js";
export { k12w2Speech9To12 } from "./seeds/k12w2-speech-9-12.js";
export { k12w2WorldLanguagesK8 } from "./seeds/k12w2-world-languages-k-8.js";
export { k12w2WorldLanguages9To12 } from "./seeds/k12w2-world-languages-9-12.js";
export { k12w2Writing9To12 } from "./seeds/k12w2-writing-9-12.js";
// K12-5 PreK repair graphs and the PreK observation ladder they record against.
export { k12w5PreKMath } from "./seeds/k12w5-prek-math.js";
export { k12w5PreKReading } from "./seeds/k12w5-prek-reading.js";
export { k12w5PreKWriting } from "./seeds/k12w5-prek-writing.js";
export { k12w5PreKScience } from "./seeds/k12w5-prek-science.js";
export { k12w5PreKSocialStudies } from "./seeds/k12w5-prek-social-studies.js";
export { k12w5PreKSocial } from "./seeds/k12w5-prek-social.js";
export { k12w5PreKCoding } from "./seeds/k12w5-prek-coding.js";
export { k12w5PreKSpeech } from "./seeds/k12w5-prek-speech.js";
export { k12w5PreKGeography } from "./seeds/k12w5-prek-geography.js";
export { k12w5PreKMusic } from "./seeds/k12w5-prek-music.js";
export { k12w5PreKPhysicalEducation } from "./seeds/k12w5-prek-physical-education.js";
export { k12w5PreKWorldLanguages } from "./seeds/k12w5-prek-world-languages.js";
export { k12w5PreKEngineering } from "./seeds/k12w5-prek-engineering.js";
export { k12w5PreKExecutiveFunction } from "./seeds/k12w5-prek-executive-function.js";
export { k12w5PreKLife } from "./seeds/k12w5-prek-life.js";
export { k12w5PreKArt } from "./seeds/k12w5-prek-art.js";
export {
  PREK_OBSERVATION_LEVELS,
  PREK_OBSERVATION_LEVEL_DEFINITIONS,
  PREK_SUBJECT_MAP,
  type PreKObservationLevel,
} from "./seeds/k12w5-prek-shared.js";

import { ccssMathKindergarten } from "./seeds/ccss-math-k.js";
import { ccssMath1To8 } from "./seeds/ccss-math-1-8.js";
import { ccssMath9To12 } from "./seeds/ccss-math-9-12.js";
import { ngssK2PhysicalScience } from "./seeds/ngss-k2-physical-science.js";
import { ngssScience3To8 } from "./seeds/ngss-science-3-8.js";
import { ngssScience9To12 } from "./seeds/ngss-science-9-12.js";
import { ccssElaKindergarten } from "./seeds/ccss-ela-k.js";
import { ccssEla1To8 } from "./seeds/ccss-ela-1-8.js";
import { ccssEla9To12 } from "./seeds/ccss-ela-9-12.js";
import { ccssWritingK8 } from "./seeds/ccss-writing-k-8.js";
import { c3SocialStudiesK2 } from "./seeds/c3-social-studies-k2.js";
import { c3SocialStudies3To8 } from "./seeds/c3-social-studies-3-8.js";
import { c3SocialStudies9To12 } from "./seeds/c3-social-studies-9-12.js";
import { ngsGeographyK2 } from "./seeds/ncge-geography-k2.js";
import { ncgeGeography3To12 } from "./seeds/ncge-geography-3-12.js";
import { cstaCodingK2 } from "./seeds/csta-coding-k2.js";
import { cstaCoding3To12 } from "./seeds/csta-coding-3-12.js";
import { ashaSpeechEarly } from "./seeds/asha-speech-early.js";
import { ashaSpeechSchoolAge } from "./seeds/asha-speech-school-age.js";
import { caselSelK2 } from "./seeds/casel-sel-k2.js";
import { caselSel3To12 } from "./seeds/casel-sel-3-12.js";
import { ncasMusicK2 } from "./seeds/ncas-music-k2.js";
import { ncasMusic3To8 } from "./seeds/ncas-music-3-8.js";
import { shapePeHealthK2 } from "./seeds/shape-pe-health-k2.js";
import { shapePeHealth3To12 } from "./seeds/shape-pe-health-3-12.js";
import { actflWorldLanguagesNoviceLow } from "./seeds/actfl-world-languages-novice-low.js";
import { actflWorldLanguages7To12 } from "./seeds/actfl-world-languages-7-12.js";
import { ngssEngineeringDesign35 } from "./seeds/ngss-engineering-design-3-5.js";
import { ngssEngineeringDesign6To12 } from "./seeds/ngss-engineering-design-6-12.js";
import { cecLifeSkills6Plus } from "./seeds/cec-life-skills-6-plus.js";
import { cecLifeSkills9To12 } from "./seeds/cec-life-skills-9-12.js";
import { ncasCreativeArtsK2 } from "./seeds/ncas-creative-arts-k2.js";
import { ncasCreativeArts3To12 } from "./seeds/ncas-creative-arts-3-12.js";
import {
  ccssWriting9To12,
  ashaSpeech9To12,
  executiveFunctionK12,
  cecLifeSkillsK5,
  actflWorldLanguagesK5,
  ncasMusic9To12,
  ngssEngineeringK2,
} from "./seeds/catalog-k12-completion.js";
import {
  preKMathFoundations,
  preKElaFoundations,
  preKWritingFoundations,
  preKScienceFoundations,
  preKSelFoundations,
  preKSpeechFoundations,
  preKExecutiveFunctionFoundations,
  preKLifeSkillsFoundations,
  preKCreativeArtsFoundations,
  preKSocialStudiesFoundations,
  preKWorldLanguagesFoundations,
  preKCodingFoundations,
  preKGeographyFoundations,
  preKMusicFoundations,
  preKPeHealthFoundations,
  preKStemEngineeringFoundations,
} from "./seeds/catalog-prek-foundations.js";
import type { SkillGraph } from "./types.js";
import { isServableGraph } from "./servable.js";
import { ashaSpeechK2 } from "./seeds/asha-speech-k2.js";
import { socialStudiesK12Depth } from "./seeds/social-studies-k12-depth.js";
import { codingK12Depth } from "./seeds/coding-k12-depth.js";
import { selK12Depth } from "./seeds/sel-k12-depth.js";
import { geographyK12Depth } from "./seeds/geography-k12-depth.js";
import { musicK12Depth } from "./seeds/music-k12-depth.js";
import { peHealthK12Depth } from "./seeds/pe-health-k12-depth.js";
import { stemEngineeringK12Depth } from "./seeds/stem-engineering-k12-depth.js";
import { creativeArtsK12Depth } from "./seeds/creative-arts-k12-depth.js";
import { k12w1MathK8 } from "./seeds/k12w1-math-k-8.js";
import { k12w1ReadingK8 } from "./seeds/k12w1-reading-k-8.js";
import { k12w1WritingK8 } from "./seeds/k12w1-writing-k-8.js";
import { k12w1ScienceK8 } from "./seeds/k12w1-science-k-8.js";
import { k12w1SocialStudiesK8 } from "./seeds/k12w1-social-studies-k-8.js";
import { k12w1SelK8 } from "./seeds/k12w1-sel-k-8.js";

import { k12w2ArtK8 } from "./seeds/k12w2-art-k-8.js";
import { k12w2Art9To12 } from "./seeds/k12w2-art-9-12.js";
import { k12w2CodingK8 } from "./seeds/k12w2-coding-k-8.js";
import { k12w2Coding9To12 } from "./seeds/k12w2-coding-9-12.js";
import { k12w2EngineeringK8 } from "./seeds/k12w2-engineering-k-8.js";
import { k12w2Engineering9To12 } from "./seeds/k12w2-engineering-9-12.js";
import { k12w2ExecutiveFunctionK8 } from "./seeds/k12w2-executive-function-k-8.js";
import { k12w2ExecutiveFunction9To12 } from "./seeds/k12w2-executive-function-9-12.js";
import { k12w2GeographyK8 } from "./seeds/k12w2-geography-k-8.js";
import { k12w2Geography9To12 } from "./seeds/k12w2-geography-9-12.js";
import { k12w2LifeK8 } from "./seeds/k12w2-life-k-8.js";
import { k12w2Life9To12 } from "./seeds/k12w2-life-9-12.js";
import { k12w2Math9To12 } from "./seeds/k12w2-math-9-12.js";
import { k12w2MusicK8 } from "./seeds/k12w2-music-k-8.js";
import { k12w2Music9To12 } from "./seeds/k12w2-music-9-12.js";
import { k12w2PhysicalEducationK8 } from "./seeds/k12w2-physical-education-k-8.js";
import { k12w2PhysicalEducation9To12 } from "./seeds/k12w2-physical-education-9-12.js";
import { k12w2Reading9To12 } from "./seeds/k12w2-reading-9-12.js";
import { k12w2Science9To12 } from "./seeds/k12w2-science-9-12.js";
import { k12w2SocialStudies9To12 } from "./seeds/k12w2-social-studies-9-12.js";
import { k12w2Sel9To12 } from "./seeds/k12w2-sel-9-12.js";
import { k12w2SpeechK8 } from "./seeds/k12w2-speech-k-8.js";
import { k12w2Speech9To12 } from "./seeds/k12w2-speech-9-12.js";
import { k12w2WorldLanguagesK8 } from "./seeds/k12w2-world-languages-k-8.js";
import { k12w2WorldLanguages9To12 } from "./seeds/k12w2-world-languages-9-12.js";
import { k12w2Writing9To12 } from "./seeds/k12w2-writing-9-12.js";

// K12-5 PreK repair: one draft graph per subject mapping every PreK
// universe entry to a canonical skill (observation-ladder evidence).
import { k12w5PreKMath } from "./seeds/k12w5-prek-math.js";
import { k12w5PreKReading } from "./seeds/k12w5-prek-reading.js";
import { k12w5PreKWriting } from "./seeds/k12w5-prek-writing.js";
import { k12w5PreKScience } from "./seeds/k12w5-prek-science.js";
import { k12w5PreKSocialStudies } from "./seeds/k12w5-prek-social-studies.js";
import { k12w5PreKSocial } from "./seeds/k12w5-prek-social.js";
import { k12w5PreKCoding } from "./seeds/k12w5-prek-coding.js";
import { k12w5PreKSpeech } from "./seeds/k12w5-prek-speech.js";
import { k12w5PreKGeography } from "./seeds/k12w5-prek-geography.js";
import { k12w5PreKMusic } from "./seeds/k12w5-prek-music.js";
import { k12w5PreKPhysicalEducation } from "./seeds/k12w5-prek-physical-education.js";
import { k12w5PreKWorldLanguages } from "./seeds/k12w5-prek-world-languages.js";
import { k12w5PreKEngineering } from "./seeds/k12w5-prek-engineering.js";
import { k12w5PreKExecutiveFunction } from "./seeds/k12w5-prek-executive-function.js";
import { k12w5PreKLife } from "./seeds/k12w5-prek-life.js";
import { k12w5PreKArt } from "./seeds/k12w5-prek-art.js";

/** All seed graphs that ship with this package, in registration order. */
export const SEED_GRAPHS: readonly SkillGraph[] = [
  preKMathFoundations,
  preKElaFoundations,
  preKWritingFoundations,
  preKScienceFoundations,
  preKSelFoundations,
  preKSpeechFoundations,
  preKExecutiveFunctionFoundations,
  preKLifeSkillsFoundations,
  preKCreativeArtsFoundations,
  preKSocialStudiesFoundations,
  preKWorldLanguagesFoundations,
  preKCodingFoundations,
  preKGeographyFoundations,
  preKMusicFoundations,
  preKPeHealthFoundations,
  preKStemEngineeringFoundations,
  ccssMathKindergarten,
  ccssMath1To8,
  ccssMath9To12,
  ngssK2PhysicalScience,
  ngssScience3To8,
  ngssScience9To12,
  ccssElaKindergarten,
  ccssEla1To8,
  ccssEla9To12,
  ccssWritingK8,
  c3SocialStudiesK2,
  c3SocialStudies3To8,
  c3SocialStudies9To12,
  ngsGeographyK2,
  ncgeGeography3To12,
  cstaCodingK2,
  cstaCoding3To12,
  ashaSpeechEarly,
  ashaSpeechSchoolAge,
  caselSelK2,
  caselSel3To12,
  ncasMusicK2,
  ncasMusic3To8,
  shapePeHealthK2,
  shapePeHealth3To12,
  actflWorldLanguagesNoviceLow,
  actflWorldLanguages7To12,
  ngssEngineeringDesign35,
  ngssEngineeringDesign6To12,
  cecLifeSkills6Plus,
  cecLifeSkills9To12,
  ncasCreativeArtsK2,
  ncasCreativeArts3To12,
  ccssWriting9To12,
  ashaSpeech9To12,
  executiveFunctionK12,
  cecLifeSkillsK5,
  actflWorldLanguagesK5,
  ncasMusic9To12,
  ngssEngineeringK2,
  // K-12 completion program: additive depth graphs + the ASHA K-2 bridge.
  ashaSpeechK2,
  socialStudiesK12Depth,
  codingK12Depth,
  selK12Depth,
  geographyK12Depth,
  musicK12Depth,
  peHealthK12Depth,
  stemEngineeringK12Depth,
  creativeArtsK12Depth,
  // K12-2 Wave 1: draft universe-expansion graphs.
  k12w1MathK8,
  k12w1ReadingK8,
  k12w1WritingK8,
  k12w1ScienceK8,
  k12w1SocialStudiesK8,
  k12w1SelK8,
  // K12-2 Wave 2: all new content remains draft.
  k12w2ArtK8,
  k12w2Art9To12,
  k12w2CodingK8,
  k12w2Coding9To12,
  k12w2EngineeringK8,
  k12w2Engineering9To12,
  k12w2ExecutiveFunctionK8,
  k12w2ExecutiveFunction9To12,
  k12w2GeographyK8,
  k12w2Geography9To12,
  k12w2LifeK8,
  k12w2Life9To12,
  k12w2Math9To12,
  k12w2MusicK8,
  k12w2Music9To12,
  k12w2PhysicalEducationK8,
  k12w2PhysicalEducation9To12,
  k12w2Reading9To12,
  k12w2Science9To12,
  k12w2SocialStudies9To12,
  k12w2Sel9To12,
  k12w2SpeechK8,
  k12w2Speech9To12,
  k12w2WorldLanguagesK8,
  k12w2WorldLanguages9To12,
  k12w2Writing9To12,
  // K12-5 PreK repair: draft until early-childhood specialist review.
  k12w5PreKMath,
  k12w5PreKReading,
  k12w5PreKWriting,
  k12w5PreKScience,
  k12w5PreKSocialStudies,
  k12w5PreKSocial,
  k12w5PreKCoding,
  k12w5PreKSpeech,
  k12w5PreKGeography,
  k12w5PreKMusic,
  k12w5PreKPhysicalEducation,
  k12w5PreKWorldLanguages,
  k12w5PreKEngineering,
  k12w5PreKExecutiveFunction,
  k12w5PreKLife,
  k12w5PreKArt,
];

// Pure helpers live in their own modules so `./client` can offer them
// without this file's seed imports; re-exported here unchanged.
export { isServableGraph } from "./servable.js";
export { normalizeCurriculumSkillId } from "./curriculum-id.js";

/** SEED_GRAPHS minus draft graphs — the serving/mapping selection surface. */
export const SERVING_GRAPHS: readonly SkillGraph[] = SEED_GRAPHS.filter(isServableGraph);

/** Look up a seed graph by id. Returns `undefined` if not found. */
export function getSeedGraph(id: string): SkillGraph | undefined {
  return SEED_GRAPHS.find((g) => g.id === id);
}
