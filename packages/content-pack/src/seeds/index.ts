/**
 * Authored content-pack seeds (Sprint E — completion plan).
 *
 * Each export is a fully validated ContentPack that the tutor-runtime
 * can load as a reviewed cold-start pack for a (subject, gradeBand) slice.
 * The authoring CMS can publish deeper packs while these remain a
 * production-safe offline and degraded-mode floor.
 *
 * Every seed is exercised by packages/content-pack/__tests__/seeds.test.ts
 * to keep this list and `validateContentPack` in lockstep.
 */
import type { ContentPack } from "../types.js";
import { validateAuthoredPackFloor } from "../validate-floor.js";

import { mathKFall2026 } from "./math-k-fall-2026.js";
import { math1Fall2026 } from "./math-1-fall-2026.js";
import { math2Fall2026 } from "./math-2-fall-2026.js";
import { math3Fall2026 } from "./math-3-fall-2026.js";
import { math4Fall2026 } from "./math-4-fall-2026.js";
import { math5Fall2026 } from "./math-5-fall-2026.js";
import { ela1Fall2026 } from "./ela-1-fall-2026.js";
import { ela2Fall2026 } from "./ela-2-fall-2026.js";
// K12-7: the grade-1 and grade-2 reading foundations units (the decoding
// path between the existing grade-1 phonics and grade-2 fluency loops).
import { ela1FoundationsFall2026 } from "./ela-1-foundations-fall-2026.js";
import { ela2FoundationsFall2026 } from "./ela-2-foundations-fall-2026.js";
import { coding1Fall2026 } from "./coding-1-fall-2026.js";
import { coding2Fall2026 } from "./coding-2-fall-2026.js";
// K12-7: the CSTA 1A and C3 K-2 band standards AIVO's sequence teaches at
// grade 1 and grade 2 (docs/curriculum/k12-7/band-sequence.md).
import { coding1DepthFall2026 } from "./coding-1-depth-fall-2026.js";
import { coding2DepthFall2026 } from "./coding-2-depth-fall-2026.js";
import { socialStudies1Fall2026 } from "./social-studies-1-fall-2026.js";
import { socialStudies2Fall2026 } from "./social-studies-2-fall-2026.js";
import { writingKFall2026 } from "./writing-k-fall-2026.js";
import { selKFall2026 } from "./sel-k-fall-2026.js";
import { speechKFall2026 } from "./speech-k-fall-2026.js";
import { speech3Fall2026 } from "./speech-3-fall-2026.js";
import { speech6Fall2026 } from "./speech-6-fall-2026.js";
import { speech9Fall2026 } from "./speech-9-fall-2026.js";
import { geographyKFall2026 } from "./geography-k-fall-2026.js";
import { socialStudiesKFall2026 } from "./social-studies-k-fall-2026.js";
import { lifeSkillsKFall2026 } from "./life-skills-k-fall-2026.js";
import { executiveFunctionKFall2026 } from "./executive-function-k-fall-2026.js";
import { creativeArtsKFall2026 } from "./creative-arts-k-fall-2026.js";
import { musicKFall2026 } from "./music-k-fall-2026.js";
import { peHealthKFall2026 } from "./pe-health-k-fall-2026.js";
import { worldLanguagesKFall2026 } from "./world-languages-k-fall-2026.js";
import { stemEngineeringKFall2026 } from "./stem-engineering-k-fall-2026.js";
import { elaKFall2026 } from "./ela-k-fall-2026.js";
import { scienceKFall2026 } from "./science-k-fall-2026.js";
import { codingK2Fall2026 } from "./coding-k2-fall-2026.js";
import { scienceK2Fall2026 } from "./science-k2-fall-2026.js";
import { geographyK2Fall2026 } from "./geography-k2-fall-2026.js";
import { history35Fall2026 } from "./history-3-5-fall-2026.js";
import { lifeSkills6PlusFall2026 } from "./life-skills-6-plus-fall-2026.js";
import { creativeArtsK2Fall2026 } from "./creative-arts-k2-fall-2026.js";
import { selK2Fall2026 } from "./sel-k2-fall-2026.js";
import { musicK2Fall2026 } from "./music-k2-fall-2026.js";
import { peHealthK2Fall2026 } from "./pe-health-k2-fall-2026.js";
import { speechEarlyFall2026 } from "./speech-early-fall-2026.js";
import { stemEngineering35Fall2026 } from "./stem-engineering-3-5-fall-2026.js";
import { worldLanguagesNoviceLowFall2026 } from "./world-languages-novice-low-fall-2026.js";
import { ela35Fall2026 } from "./ela-3-5-fall-2026.js";
// K12-7: the first grade-1 and grade-2 writing units (opinion writing and
// sentence conventions).
import { writing1Fall2026 } from "./writing-1-fall-2026.js";
import { writing2Fall2026 } from "./writing-2-fall-2026.js";
import { writing35Fall2026 } from "./writing-3-5-fall-2026.js";
import { sel35Fall2026 } from "./sel-3-5-fall-2026.js";
import { geography35Fall2026 } from "./geography-3-5-fall-2026.js";
import { music35Fall2026 } from "./music-3-5-fall-2026.js";
import { peHealth35Fall2026 } from "./pe-health-3-5-fall-2026.js";
import { creativeArts35Fall2026 } from "./creative-arts-3-5-fall-2026.js";
import { worldLanguages35Fall2026 } from "./world-languages-3-5-fall-2026.js";
import { lifeSkills35Fall2026 } from "./life-skills-3-5-fall-2026.js";
import { executiveFunction35Fall2026 } from "./executive-function-3-5-fall-2026.js";
import { science35Fall2026 } from "./science-3-5-fall-2026.js";
import { coding35Fall2026 } from "./coding-3-5-fall-2026.js";
import { peHealth68Fall2026 } from "./pe-health-6-8-fall-2026.js";
import { geography68Fall2026 } from "./geography-6-8-fall-2026.js";
import { coding68Fall2026 } from "./coding-6-8-fall-2026.js";
import { socialStudies68Fall2026 } from "./social-studies-6-8-fall-2026.js";
import { science68Fall2026 } from "./science-6-8-fall-2026.js";
import { creativeArts68Fall2026 } from "./creative-arts-6-8-fall-2026.js";
import { stemEngineering68Fall2026 } from "./stem-engineering-6-8-fall-2026.js";
import { sel68Fall2026 } from "./sel-6-8-fall-2026.js";
import { math68Fall2026 } from "./math-6-8-fall-2026.js";
import { ela68Fall2026 } from "./ela-6-8-fall-2026.js";
import { writing68Fall2026 } from "./writing-6-8-fall-2026.js";
import { music68Fall2026 } from "./music-6-8-fall-2026.js";
import { math912Fall2026 } from "./math-9-12-fall-2026.js";
import { ela912Fall2026 } from "./ela-9-12-fall-2026.js";
import { writing912Fall2026 } from "./writing-9-12-fall-2026.js";
import { science912Fall2026 } from "./science-9-12-fall-2026.js";
import { coding912Fall2026 } from "./coding-9-12-fall-2026.js";
import { sel912Fall2026 } from "./sel-9-12-fall-2026.js";
import { geography912Fall2026 } from "./geography-9-12-fall-2026.js";
import { music912Fall2026 } from "./music-9-12-fall-2026.js";
import { peHealth912Fall2026 } from "./pe-health-9-12-fall-2026.js";
import { creativeArts912Fall2026 } from "./creative-arts-9-12-fall-2026.js";
import { socialStudies912Fall2026 } from "./social-studies-9-12-fall-2026.js";
import { stemEngineering912Fall2026 } from "./stem-engineering-9-12-fall-2026.js";
import { worldLanguages912Fall2026 } from "./world-languages-9-12-fall-2026.js";
import { lifeSkills912Fall2026 } from "./life-skills-9-12-fall-2026.js";
import { executiveFunction912Fall2026 } from "./executive-function-9-12-fall-2026.js";
import { executiveFunction68Fall2026 } from "./executive-function-6-8-fall-2026.js";
import { mathPreKFall2026 } from "./math-prek-fall-2026.js";
import { elaPreKFall2026 } from "./ela-prek-fall-2026.js";
import { writingPreKFall2026 } from "./writing-prek-fall-2026.js";
import { sciencePreKFall2026 } from "./science-prek-fall-2026.js";
import { socialStudiesPreKFall2026 } from "./social-studies-prek-fall-2026.js";
import { selPreKFall2026 } from "./sel-prek-fall-2026.js";
import { codingPreKFall2026 } from "./coding-prek-fall-2026.js";
import { speechPreKFall2026 } from "./speech-prek-fall-2026.js";
import { geographyPreKFall2026 } from "./geography-prek-fall-2026.js";
import { musicPreKFall2026 } from "./music-prek-fall-2026.js";
import { peHealthPreKFall2026 } from "./pe-health-prek-fall-2026.js";
import { worldLanguagesPreKFall2026 } from "./world-languages-prek-fall-2026.js";
import { stemEngineeringPreKFall2026 } from "./stem-engineering-prek-fall-2026.js";
import { lifeSkillsPreKFall2026 } from "./life-skills-prek-fall-2026.js";
import { executiveFunctionPreKFall2026 } from "./executive-function-prek-fall-2026.js";
import { creativeArtsPreKFall2026 } from "./creative-arts-prek-fall-2026.js";
import { mathPreKProtocolsFall2026 } from "./math-prek-protocols-fall-2026.js";
import { elaPreKProtocolsFall2026 } from "./ela-prek-protocols-fall-2026.js";
import { writingPreKProtocolsFall2026 } from "./writing-prek-protocols-fall-2026.js";
import { sciencePreKProtocolsFall2026 } from "./science-prek-protocols-fall-2026.js";
import { socialStudiesPreKProtocolsFall2026 } from "./social-studies-prek-protocols-fall-2026.js";
import { selPreKProtocolsFall2026 } from "./sel-prek-protocols-fall-2026.js";
import { codingPreKProtocolsFall2026 } from "./coding-prek-protocols-fall-2026.js";
import { speechPreKProtocolsFall2026 } from "./speech-prek-protocols-fall-2026.js";
import { geographyPreKProtocolsFall2026 } from "./geography-prek-protocols-fall-2026.js";
import { musicPreKProtocolsFall2026 } from "./music-prek-protocols-fall-2026.js";
import { peHealthPreKProtocolsFall2026 } from "./pe-health-prek-protocols-fall-2026.js";
import { worldLanguagesPreKProtocolsFall2026 } from "./world-languages-prek-protocols-fall-2026.js";
import { stemEngineeringPreKProtocolsFall2026 } from "./stem-engineering-prek-protocols-fall-2026.js";
// K12-6: generated kindergarten skill-lesson packs (scripts/curriculum/k12-6-k-lesson-packs.mjs).
import { stemEngineeringKLessonsFall2026 } from "./stem-engineering-k-lessons-fall-2026.js";
import { worldLanguagesKLessonsFall2026 } from "./world-languages-k-lessons-fall-2026.js";
import { codingKLessonsFall2026 } from "./coding-k-lessons-fall-2026.js";
import { creativeArtsKLessonsFall2026 } from "./creative-arts-k-lessons-fall-2026.js";
import { executiveFunctionKLessonsFall2026 } from "./executive-function-k-lessons-fall-2026.js";
import { geographyKLessonsFall2026 } from "./geography-k-lessons-fall-2026.js";
import { lifeSkillsKLessonsFall2026 } from "./life-skills-k-lessons-fall-2026.js";
import { elaKLessonsFall2026 } from "./ela-k-lessons-fall-2026.js";
import { musicKLessonsFall2026 } from "./music-k-lessons-fall-2026.js";
import { peHealthKLessonsFall2026 } from "./pe-health-k-lessons-fall-2026.js";
import { scienceKLessonsFall2026 } from "./science-k-lessons-fall-2026.js";
import { selKLessonsFall2026 } from "./sel-k-lessons-fall-2026.js";
import { socialStudiesKLessonsFall2026 } from "./social-studies-k-lessons-fall-2026.js";
import { writingKLessonsFall2026 } from "./writing-k-lessons-fall-2026.js";
import { mathKLessonsFall2026 } from "./math-k-lessons-fall-2026.js";
import { speechKLessonsFall2026 } from "./speech-k-lessons-fall-2026.js";
import { executiveFunctionPreKProtocolsFall2026 } from "./executive-function-prek-protocols-fall-2026.js";
import { lifeSkillsPreKProtocolsFall2026 } from "./life-skills-prek-protocols-fall-2026.js";
import { creativeArtsPreKProtocolsFall2026 } from "./creative-arts-prek-protocols-fall-2026.js";
// K12-8: generated remediation packs closing all 70 unavailable Pre-K–12 cells
// (scripts/curriculum/k12-8-remediation-packs.mjs).
import { executiveFunction12Fall2026 } from "./executive-function-1-2-fall-2026.js";
import { lifeSkills12Fall2026 } from "./life-skills-1-2-fall-2026.js";
import { peHealth12Fall2026 } from "./pe-health-1-2-fall-2026.js";
import { speech12Fall2026 } from "./speech-1-2-fall-2026.js";
import { creativeArts35DepthFall2026 } from "./creative-arts-3-5-depth-fall-2026.js";
import { geography35DepthFall2026 } from "./geography-3-5-depth-fall-2026.js";
import { peHealth35DepthFall2026 } from "./pe-health-3-5-depth-fall-2026.js";
import { sel35DepthFall2026 } from "./sel-3-5-depth-fall-2026.js";
import { speech35DepthFall2026 } from "./speech-3-5-depth-fall-2026.js";
import { creativeArts68LoopsFall2026 } from "./creative-arts-6-8-loops-fall-2026.js";
import { ela68LoopsFall2026 } from "./ela-6-8-loops-fall-2026.js";
import { geography68LoopsFall2026 } from "./geography-6-8-loops-fall-2026.js";
import { lifeSkills68LoopsFall2026 } from "./life-skills-6-8-loops-fall-2026.js";
import { music68LoopsFall2026 } from "./music-6-8-loops-fall-2026.js";
import { peHealth68LoopsFall2026 } from "./pe-health-6-8-loops-fall-2026.js";
import { science68LoopsFall2026 } from "./science-6-8-loops-fall-2026.js";
import { sel68LoopsFall2026 } from "./sel-6-8-loops-fall-2026.js";
import { socialStudies68LoopsFall2026 } from "./social-studies-6-8-loops-fall-2026.js";
import { speech68DepthFall2026 } from "./speech-6-8-depth-fall-2026.js";
import { worldLanguages68Fall2026 } from "./world-languages-6-8-fall-2026.js";
import { writing68LoopsFall2026 } from "./writing-6-8-loops-fall-2026.js";
import { creativeArts912DepthFall2026 } from "./creative-arts-9-12-depth-fall-2026.js";
import { lifeSkills912DepthFall2026 } from "./life-skills-9-12-depth-fall-2026.js";
import { sel912DepthFall2026 } from "./sel-9-12-depth-fall-2026.js";
import { speech912DepthFall2026 } from "./speech-9-12-depth-fall-2026.js";
import { worldLanguages912DepthFall2026 } from "./world-languages-9-12-depth-fall-2026.js";
// K12-9 Wave 1: generated Kindergarten gap-closure & Grades 1–2 skill-lesson packs
// (scripts/curriculum/k12-9-wave1-lesson-packs.mjs).
import { mathKGapFall2026 } from "./math-k-gap-fall-2026.js";
import { selKGapFall2026 } from "./sel-k-gap-fall-2026.js";
import { stemEngineeringKGapFall2026 } from "./stem-engineering-k-gap-fall-2026.js";
import { creativeArtsG1LessonsFall2026 } from "./creative-arts-g1-lessons-fall-2026.js";
import { creativeArtsG2LessonsFall2026 } from "./creative-arts-g2-lessons-fall-2026.js";
import { elaG1LessonsFall2026 } from "./ela-g1-lessons-fall-2026.js";
import { elaG2LessonsFall2026 } from "./ela-g2-lessons-fall-2026.js";
import { executiveFunctionG1LessonsFall2026 } from "./executive-function-g1-lessons-fall-2026.js";
import { executiveFunctionG2LessonsFall2026 } from "./executive-function-g2-lessons-fall-2026.js";
import { geographyG1LessonsFall2026 } from "./geography-g1-lessons-fall-2026.js";
import { geographyG2LessonsFall2026 } from "./geography-g2-lessons-fall-2026.js";
import { lifeSkillsG1LessonsFall2026 } from "./life-skills-g1-lessons-fall-2026.js";
import { lifeSkillsG2LessonsFall2026 } from "./life-skills-g2-lessons-fall-2026.js";
import { mathG1LessonsFall2026 } from "./math-g1-lessons-fall-2026.js";
import { mathG2LessonsFall2026 } from "./math-g2-lessons-fall-2026.js";
import { musicG1LessonsFall2026 } from "./music-g1-lessons-fall-2026.js";
import { musicG2LessonsFall2026 } from "./music-g2-lessons-fall-2026.js";
import { peHealthG1LessonsFall2026 } from "./pe-health-g1-lessons-fall-2026.js";
import { peHealthG2LessonsFall2026 } from "./pe-health-g2-lessons-fall-2026.js";
import { scienceG1LessonsFall2026 } from "./science-g1-lessons-fall-2026.js";
import { scienceG2LessonsFall2026 } from "./science-g2-lessons-fall-2026.js";
import { selG1LessonsFall2026 } from "./sel-g1-lessons-fall-2026.js";
import { selG2LessonsFall2026 } from "./sel-g2-lessons-fall-2026.js";
import { socialStudiesG1LessonsFall2026 } from "./social-studies-g1-lessons-fall-2026.js";
import { socialStudiesG2LessonsFall2026 } from "./social-studies-g2-lessons-fall-2026.js";
import { speechG1LessonsFall2026 } from "./speech-g1-lessons-fall-2026.js";
import { speechG2LessonsFall2026 } from "./speech-g2-lessons-fall-2026.js";
import { stemEngineeringG1LessonsFall2026 } from "./stem-engineering-g1-lessons-fall-2026.js";
import { stemEngineeringG2LessonsFall2026 } from "./stem-engineering-g2-lessons-fall-2026.js";
import { worldLanguagesG1LessonsFall2026 } from "./world-languages-g1-lessons-fall-2026.js";
import { worldLanguagesG2LessonsFall2026 } from "./world-languages-g2-lessons-fall-2026.js";
import { writingG1LessonsFall2026 } from "./writing-g1-lessons-fall-2026.js";
import { writingG2LessonsFall2026 } from "./writing-g2-lessons-fall-2026.js";
// K12-9 Wave 2: generated Grades 3–5 skill-lesson packs
// (scripts/curriculum/k12-9-wave2-lesson-packs.mjs).
import { codingG3LessonsFall2026 } from "./coding-g3-lessons-fall-2026.js";
import { creativeArtsG3LessonsFall2026 } from "./creative-arts-g3-lessons-fall-2026.js";
import { creativeArtsG4LessonsFall2026 } from "./creative-arts-g4-lessons-fall-2026.js";
import { creativeArtsG5LessonsFall2026 } from "./creative-arts-g5-lessons-fall-2026.js";
import { elaG3LessonsFall2026 } from "./ela-g3-lessons-fall-2026.js";
import { elaG4LessonsFall2026 } from "./ela-g4-lessons-fall-2026.js";
import { elaG5LessonsFall2026 } from "./ela-g5-lessons-fall-2026.js";
import { executiveFunctionG3LessonsFall2026 } from "./executive-function-g3-lessons-fall-2026.js";
import { executiveFunctionG4LessonsFall2026 } from "./executive-function-g4-lessons-fall-2026.js";
import { executiveFunctionG5LessonsFall2026 } from "./executive-function-g5-lessons-fall-2026.js";
import { geographyG3LessonsFall2026 } from "./geography-g3-lessons-fall-2026.js";
import { geographyG4LessonsFall2026 } from "./geography-g4-lessons-fall-2026.js";
import { geographyG5LessonsFall2026 } from "./geography-g5-lessons-fall-2026.js";
import { lifeSkillsG3LessonsFall2026 } from "./life-skills-g3-lessons-fall-2026.js";
import { lifeSkillsG4LessonsFall2026 } from "./life-skills-g4-lessons-fall-2026.js";
import { lifeSkillsG5LessonsFall2026 } from "./life-skills-g5-lessons-fall-2026.js";
import { mathG3LessonsFall2026 } from "./math-g3-lessons-fall-2026.js";
import { mathG4LessonsFall2026 } from "./math-g4-lessons-fall-2026.js";
import { mathG5LessonsFall2026 } from "./math-g5-lessons-fall-2026.js";
import { musicG3LessonsFall2026 } from "./music-g3-lessons-fall-2026.js";
import { musicG4LessonsFall2026 } from "./music-g4-lessons-fall-2026.js";
import { musicG5LessonsFall2026 } from "./music-g5-lessons-fall-2026.js";
import { peHealthG3LessonsFall2026 } from "./pe-health-g3-lessons-fall-2026.js";
import { peHealthG4LessonsFall2026 } from "./pe-health-g4-lessons-fall-2026.js";
import { peHealthG5LessonsFall2026 } from "./pe-health-g5-lessons-fall-2026.js";
import { scienceG3LessonsFall2026 } from "./science-g3-lessons-fall-2026.js";
import { scienceG4LessonsFall2026 } from "./science-g4-lessons-fall-2026.js";
import { scienceG5LessonsFall2026 } from "./science-g5-lessons-fall-2026.js";
import { selG3LessonsFall2026 } from "./sel-g3-lessons-fall-2026.js";
import { selG4LessonsFall2026 } from "./sel-g4-lessons-fall-2026.js";
import { selG5LessonsFall2026 } from "./sel-g5-lessons-fall-2026.js";
import { socialStudiesG3LessonsFall2026 } from "./social-studies-g3-lessons-fall-2026.js";
import { socialStudiesG4LessonsFall2026 } from "./social-studies-g4-lessons-fall-2026.js";
import { socialStudiesG5LessonsFall2026 } from "./social-studies-g5-lessons-fall-2026.js";
import { speechG3LessonsFall2026 } from "./speech-g3-lessons-fall-2026.js";
import { speechG4LessonsFall2026 } from "./speech-g4-lessons-fall-2026.js";
import { speechG5LessonsFall2026 } from "./speech-g5-lessons-fall-2026.js";
import { stemEngineeringG3LessonsFall2026 } from "./stem-engineering-g3-lessons-fall-2026.js";
import { stemEngineeringG4LessonsFall2026 } from "./stem-engineering-g4-lessons-fall-2026.js";
import { stemEngineeringG5LessonsFall2026 } from "./stem-engineering-g5-lessons-fall-2026.js";
import { worldLanguagesG3LessonsFall2026 } from "./world-languages-g3-lessons-fall-2026.js";
import { worldLanguagesG4LessonsFall2026 } from "./world-languages-g4-lessons-fall-2026.js";
import { worldLanguagesG5LessonsFall2026 } from "./world-languages-g5-lessons-fall-2026.js";
import { writingG3LessonsFall2026 } from "./writing-g3-lessons-fall-2026.js";
import { writingG4LessonsFall2026 } from "./writing-g4-lessons-fall-2026.js";
import { writingG5LessonsFall2026 } from "./writing-g5-lessons-fall-2026.js";
// K12-9 Wave 3: generated Grades 6–8 skill-lesson packs
// (scripts/curriculum/k12-9-wave3-lesson-packs.mjs).
import { codingG6LessonsFall2026 } from "./coding-g6-lessons-fall-2026.js";
import { creativeArtsG6LessonsFall2026 } from "./creative-arts-g6-lessons-fall-2026.js";
import { creativeArtsG7LessonsFall2026 } from "./creative-arts-g7-lessons-fall-2026.js";
import { creativeArtsG8LessonsFall2026 } from "./creative-arts-g8-lessons-fall-2026.js";
import { elaG6LessonsFall2026 } from "./ela-g6-lessons-fall-2026.js";
import { elaG7LessonsFall2026 } from "./ela-g7-lessons-fall-2026.js";
import { elaG8LessonsFall2026 } from "./ela-g8-lessons-fall-2026.js";
import { executiveFunctionG6LessonsFall2026 } from "./executive-function-g6-lessons-fall-2026.js";
import { executiveFunctionG7LessonsFall2026 } from "./executive-function-g7-lessons-fall-2026.js";
import { executiveFunctionG8LessonsFall2026 } from "./executive-function-g8-lessons-fall-2026.js";
import { geographyG6LessonsFall2026 } from "./geography-g6-lessons-fall-2026.js";
import { geographyG7LessonsFall2026 } from "./geography-g7-lessons-fall-2026.js";
import { geographyG8LessonsFall2026 } from "./geography-g8-lessons-fall-2026.js";
import { lifeSkillsG6LessonsFall2026 } from "./life-skills-g6-lessons-fall-2026.js";
import { lifeSkillsG7LessonsFall2026 } from "./life-skills-g7-lessons-fall-2026.js";
import { lifeSkillsG8LessonsFall2026 } from "./life-skills-g8-lessons-fall-2026.js";
import { mathG6LessonsFall2026 } from "./math-g6-lessons-fall-2026.js";
import { mathG7LessonsFall2026 } from "./math-g7-lessons-fall-2026.js";
import { mathG8LessonsFall2026 } from "./math-g8-lessons-fall-2026.js";
import { musicG6LessonsFall2026 } from "./music-g6-lessons-fall-2026.js";
import { musicG7LessonsFall2026 } from "./music-g7-lessons-fall-2026.js";
import { musicG8LessonsFall2026 } from "./music-g8-lessons-fall-2026.js";
import { peHealthG6LessonsFall2026 } from "./pe-health-g6-lessons-fall-2026.js";
import { peHealthG7LessonsFall2026 } from "./pe-health-g7-lessons-fall-2026.js";
import { peHealthG8LessonsFall2026 } from "./pe-health-g8-lessons-fall-2026.js";
import { scienceG6LessonsFall2026 } from "./science-g6-lessons-fall-2026.js";
import { scienceG7LessonsFall2026 } from "./science-g7-lessons-fall-2026.js";
import { scienceG8LessonsFall2026 } from "./science-g8-lessons-fall-2026.js";
import { selG6LessonsFall2026 } from "./sel-g6-lessons-fall-2026.js";
import { selG7LessonsFall2026 } from "./sel-g7-lessons-fall-2026.js";
import { selG8LessonsFall2026 } from "./sel-g8-lessons-fall-2026.js";
import { socialStudiesG6LessonsFall2026 } from "./social-studies-g6-lessons-fall-2026.js";
import { socialStudiesG7LessonsFall2026 } from "./social-studies-g7-lessons-fall-2026.js";
import { socialStudiesG8LessonsFall2026 } from "./social-studies-g8-lessons-fall-2026.js";
import { speechG6LessonsFall2026 } from "./speech-g6-lessons-fall-2026.js";
import { speechG7LessonsFall2026 } from "./speech-g7-lessons-fall-2026.js";
import { speechG8LessonsFall2026 } from "./speech-g8-lessons-fall-2026.js";
import { stemEngineeringG6LessonsFall2026 } from "./stem-engineering-g6-lessons-fall-2026.js";
import { stemEngineeringG7LessonsFall2026 } from "./stem-engineering-g7-lessons-fall-2026.js";
import { stemEngineeringG8LessonsFall2026 } from "./stem-engineering-g8-lessons-fall-2026.js";
import { worldLanguagesG6LessonsFall2026 } from "./world-languages-g6-lessons-fall-2026.js";
import { worldLanguagesG7LessonsFall2026 } from "./world-languages-g7-lessons-fall-2026.js";
import { worldLanguagesG8LessonsFall2026 } from "./world-languages-g8-lessons-fall-2026.js";
import { writingG6LessonsFall2026 } from "./writing-g6-lessons-fall-2026.js";
import { writingG7LessonsFall2026 } from "./writing-g7-lessons-fall-2026.js";
import { writingG8LessonsFall2026 } from "./writing-g8-lessons-fall-2026.js";
// K12-9 Wave 4: generated Grades 9–12 skill-lesson packs
// (scripts/curriculum/k12-9-wave4-lesson-packs.mjs).
import { codingG9LessonsFall2026 } from "./coding-g9-lessons-fall-2026.js";
import { codingG11LessonsFall2026 } from "./coding-g11-lessons-fall-2026.js";
import { creativeArtsG9LessonsFall2026 } from "./creative-arts-g9-lessons-fall-2026.js";
import { creativeArtsG10LessonsFall2026 } from "./creative-arts-g10-lessons-fall-2026.js";
import { creativeArtsG11LessonsFall2026 } from "./creative-arts-g11-lessons-fall-2026.js";
import { creativeArtsG12LessonsFall2026 } from "./creative-arts-g12-lessons-fall-2026.js";
import { elaG9LessonsFall2026 } from "./ela-g9-lessons-fall-2026.js";
import { elaG11LessonsFall2026 } from "./ela-g11-lessons-fall-2026.js";
import { executiveFunctionG9LessonsFall2026 } from "./executive-function-g9-lessons-fall-2026.js";
import { executiveFunctionG10LessonsFall2026 } from "./executive-function-g10-lessons-fall-2026.js";
import { executiveFunctionG11LessonsFall2026 } from "./executive-function-g11-lessons-fall-2026.js";
import { executiveFunctionG12LessonsFall2026 } from "./executive-function-g12-lessons-fall-2026.js";
import { geographyG9LessonsFall2026 } from "./geography-g9-lessons-fall-2026.js";
import { geographyG10LessonsFall2026 } from "./geography-g10-lessons-fall-2026.js";
import { geographyG11LessonsFall2026 } from "./geography-g11-lessons-fall-2026.js";
import { geographyG12LessonsFall2026 } from "./geography-g12-lessons-fall-2026.js";
import { lifeSkillsG9LessonsFall2026 } from "./life-skills-g9-lessons-fall-2026.js";
import { lifeSkillsG10LessonsFall2026 } from "./life-skills-g10-lessons-fall-2026.js";
import { lifeSkillsG11LessonsFall2026 } from "./life-skills-g11-lessons-fall-2026.js";
import { lifeSkillsG12LessonsFall2026 } from "./life-skills-g12-lessons-fall-2026.js";
import { mathG9AlgebraLessonsFall2026 } from "./math-g9-algebra-lessons-fall-2026.js";
import { mathG9FunctionsLessonsFall2026 } from "./math-g9-functions-lessons-fall-2026.js";
import { mathG9GeometryStatsLessonsFall2026 } from "./math-g9-geometry-stats-lessons-fall-2026.js";
import { mathG11LessonsFall2026 } from "./math-g11-lessons-fall-2026.js";
import { mathG12LessonsFall2026 } from "./math-g12-lessons-fall-2026.js";
import { musicG9LessonsFall2026 } from "./music-g9-lessons-fall-2026.js";
import { musicG10LessonsFall2026 } from "./music-g10-lessons-fall-2026.js";
import { musicG11LessonsFall2026 } from "./music-g11-lessons-fall-2026.js";
import { musicG12LessonsFall2026 } from "./music-g12-lessons-fall-2026.js";
import { peHealthG9LessonsFall2026 } from "./pe-health-g9-lessons-fall-2026.js";
import { peHealthG10LessonsFall2026 } from "./pe-health-g10-lessons-fall-2026.js";
import { peHealthG11LessonsFall2026 } from "./pe-health-g11-lessons-fall-2026.js";
import { peHealthG12LessonsFall2026 } from "./pe-health-g12-lessons-fall-2026.js";
import { scienceG9LessonsFall2026 } from "./science-g9-lessons-fall-2026.js";
import { selG9LessonsFall2026 } from "./sel-g9-lessons-fall-2026.js";
import { selG10LessonsFall2026 } from "./sel-g10-lessons-fall-2026.js";
import { selG11LessonsFall2026 } from "./sel-g11-lessons-fall-2026.js";
import { selG12LessonsFall2026 } from "./sel-g12-lessons-fall-2026.js";
import { socialStudiesG9LessonsFall2026 } from "./social-studies-g9-lessons-fall-2026.js";
import { socialStudiesG10LessonsFall2026 } from "./social-studies-g10-lessons-fall-2026.js";
import { socialStudiesG11LessonsFall2026 } from "./social-studies-g11-lessons-fall-2026.js";
import { socialStudiesG12LessonsFall2026 } from "./social-studies-g12-lessons-fall-2026.js";
import { speechG9LessonsFall2026 } from "./speech-g9-lessons-fall-2026.js";
import { speechG10LessonsFall2026 } from "./speech-g10-lessons-fall-2026.js";
import { speechG11LessonsFall2026 } from "./speech-g11-lessons-fall-2026.js";
import { speechG12LessonsFall2026 } from "./speech-g12-lessons-fall-2026.js";
import { stemEngineeringG9LessonsFall2026 } from "./stem-engineering-g9-lessons-fall-2026.js";
import { stemEngineeringG10LessonsFall2026 } from "./stem-engineering-g10-lessons-fall-2026.js";
import { stemEngineeringG11LessonsFall2026 } from "./stem-engineering-g11-lessons-fall-2026.js";
import { stemEngineeringG12LessonsFall2026 } from "./stem-engineering-g12-lessons-fall-2026.js";
import { worldLanguagesG9LessonsFall2026 } from "./world-languages-g9-lessons-fall-2026.js";
import { worldLanguagesG10LessonsFall2026 } from "./world-languages-g10-lessons-fall-2026.js";
import { worldLanguagesG11LessonsFall2026 } from "./world-languages-g11-lessons-fall-2026.js";
import { worldLanguagesG12LessonsFall2026 } from "./world-languages-g12-lessons-fall-2026.js";
import { writingG9LessonsFall2026 } from "./writing-g9-lessons-fall-2026.js";
import { writingG11LessonsFall2026 } from "./writing-g11-lessons-fall-2026.js";

export {
  mathKFall2026,
  elaKFall2026,
  scienceKFall2026,
  codingK2Fall2026,
};

// Draft-only authoring exports are excluded from the learner seed lookup.
export {
  ARTICULATION_PRACTICE_SETS,
  SPANISH_ARTICULATION_OBSERVATION_NOTES,
  INTERVENTION_DRAFT_PACKS,
  getInterventionDraftPack,
  getNumberSenseManipulatives,
  numberSenseManipulativeSteps,
  type ArticulationLocale,
  type DraftIntervention,
  type InterventionFlag,
  type InterventionManipulatives,
  type WordPosition,
} from "./interventions/index.js";

export {
  EARLY_LEARNING_ACTIVITY_PACKS,
  EARLY_LEARNING_REQUEST_KEYS,
  getEarlyLearningActivityPack,
  toEarlyLearningTrialRecord,
  type EarlyLearningActivity,
  type EarlyLearningActivityPack,
  type EarlyLearningAgeRegister,
  type EarlyLearningSequence,
} from "./early-learning.js";

/** Every seeded pack, keyed by pack id. Used by the validator script
 * and by tutor-runtime cold-start loaders. */
export const SEEDED_PACKS: Readonly<Record<string, ContentPack>> = {
  [mathKFall2026.id]: mathKFall2026,
  [math1Fall2026.id]: math1Fall2026,
  [math2Fall2026.id]: math2Fall2026,
  [math3Fall2026.id]: math3Fall2026,
  [math4Fall2026.id]: math4Fall2026,
  [math5Fall2026.id]: math5Fall2026,
  [elaKFall2026.id]: elaKFall2026,
  [ela1Fall2026.id]: ela1Fall2026,
  [ela2Fall2026.id]: ela2Fall2026,
  [ela1FoundationsFall2026.id]: ela1FoundationsFall2026,
  [ela2FoundationsFall2026.id]: ela2FoundationsFall2026,
  [scienceKFall2026.id]: scienceKFall2026,
  [codingK2Fall2026.id]: codingK2Fall2026,
  [coding1Fall2026.id]: coding1Fall2026,
  [coding2Fall2026.id]: coding2Fall2026,
  [coding1DepthFall2026.id]: coding1DepthFall2026,
  [coding2DepthFall2026.id]: coding2DepthFall2026,
  [socialStudies1Fall2026.id]: socialStudies1Fall2026,
  [socialStudies2Fall2026.id]: socialStudies2Fall2026,
  [writingKFall2026.id]: writingKFall2026,
  [selKFall2026.id]: selKFall2026,
  [speechKFall2026.id]: speechKFall2026,
  [speech3Fall2026.id]: speech3Fall2026,
  [speech6Fall2026.id]: speech6Fall2026,
  [speech9Fall2026.id]: speech9Fall2026,
  [geographyKFall2026.id]: geographyKFall2026,
  [socialStudiesKFall2026.id]: socialStudiesKFall2026,
  [lifeSkillsKFall2026.id]: lifeSkillsKFall2026,
  [executiveFunctionKFall2026.id]: executiveFunctionKFall2026,
  [creativeArtsKFall2026.id]: creativeArtsKFall2026,
  [musicKFall2026.id]: musicKFall2026,
  [peHealthKFall2026.id]: peHealthKFall2026,
  [worldLanguagesKFall2026.id]: worldLanguagesKFall2026,
  [stemEngineeringKFall2026.id]: stemEngineeringKFall2026,
  [scienceK2Fall2026.id]: scienceK2Fall2026,
  [geographyK2Fall2026.id]: geographyK2Fall2026,
  [history35Fall2026.id]: history35Fall2026,
  [lifeSkills6PlusFall2026.id]: lifeSkills6PlusFall2026,
  [creativeArtsK2Fall2026.id]: creativeArtsK2Fall2026,
  [selK2Fall2026.id]: selK2Fall2026,
  [musicK2Fall2026.id]: musicK2Fall2026,
  [peHealthK2Fall2026.id]: peHealthK2Fall2026,
  [speechEarlyFall2026.id]: speechEarlyFall2026,
  [stemEngineering35Fall2026.id]: stemEngineering35Fall2026,
  [worldLanguagesNoviceLowFall2026.id]: worldLanguagesNoviceLowFall2026,
  [ela35Fall2026.id]: ela35Fall2026,
  [writing35Fall2026.id]: writing35Fall2026,
  [sel35Fall2026.id]: sel35Fall2026,
  [geography35Fall2026.id]: geography35Fall2026,
  [music35Fall2026.id]: music35Fall2026,
  [peHealth35Fall2026.id]: peHealth35Fall2026,
  [creativeArts35Fall2026.id]: creativeArts35Fall2026,
  [worldLanguages35Fall2026.id]: worldLanguages35Fall2026,
  [lifeSkills35Fall2026.id]: lifeSkills35Fall2026,
  [executiveFunction35Fall2026.id]: executiveFunction35Fall2026,
  [science35Fall2026.id]: science35Fall2026,
  [coding35Fall2026.id]: coding35Fall2026,
  [peHealth68Fall2026.id]: peHealth68Fall2026,
  [geography68Fall2026.id]: geography68Fall2026,
  [coding68Fall2026.id]: coding68Fall2026,
  [socialStudies68Fall2026.id]: socialStudies68Fall2026,
  [science68Fall2026.id]: science68Fall2026,
  [creativeArts68Fall2026.id]: creativeArts68Fall2026,
  [stemEngineering68Fall2026.id]: stemEngineering68Fall2026,
  [sel68Fall2026.id]: sel68Fall2026,
  [math68Fall2026.id]: math68Fall2026,
  [ela68Fall2026.id]: ela68Fall2026,
  [writing68Fall2026.id]: writing68Fall2026,
  [music68Fall2026.id]: music68Fall2026,
  [math912Fall2026.id]: math912Fall2026,
  [ela912Fall2026.id]: ela912Fall2026,
  [writing912Fall2026.id]: writing912Fall2026,
  [science912Fall2026.id]: science912Fall2026,
  [coding912Fall2026.id]: coding912Fall2026,
  [sel912Fall2026.id]: sel912Fall2026,
  [geography912Fall2026.id]: geography912Fall2026,
  [music912Fall2026.id]: music912Fall2026,
  [peHealth912Fall2026.id]: peHealth912Fall2026,
  [creativeArts912Fall2026.id]: creativeArts912Fall2026,
  [socialStudies912Fall2026.id]: socialStudies912Fall2026,
  [stemEngineering912Fall2026.id]: stemEngineering912Fall2026,
  [worldLanguages912Fall2026.id]: worldLanguages912Fall2026,
  [lifeSkills912Fall2026.id]: lifeSkills912Fall2026,
  [executiveFunction912Fall2026.id]: executiveFunction912Fall2026,
  [executiveFunction68Fall2026.id]: executiveFunction68Fall2026,
  [mathPreKFall2026.id]: mathPreKFall2026,
  [elaPreKFall2026.id]: elaPreKFall2026,
  [writingPreKFall2026.id]: writingPreKFall2026,
  [sciencePreKFall2026.id]: sciencePreKFall2026,
  [socialStudiesPreKFall2026.id]: socialStudiesPreKFall2026,
  [selPreKFall2026.id]: selPreKFall2026,
  [codingPreKFall2026.id]: codingPreKFall2026,
  [speechPreKFall2026.id]: speechPreKFall2026,
  [geographyPreKFall2026.id]: geographyPreKFall2026,
  [musicPreKFall2026.id]: musicPreKFall2026,
  [peHealthPreKFall2026.id]: peHealthPreKFall2026,
  [worldLanguagesPreKFall2026.id]: worldLanguagesPreKFall2026,
  [stemEngineeringPreKFall2026.id]: stemEngineeringPreKFall2026,
  [lifeSkillsPreKFall2026.id]: lifeSkillsPreKFall2026,
  [executiveFunctionPreKFall2026.id]: executiveFunctionPreKFall2026,
  [creativeArtsPreKFall2026.id]: creativeArtsPreKFall2026,
  [mathPreKProtocolsFall2026.id]: mathPreKProtocolsFall2026,
  [elaPreKProtocolsFall2026.id]: elaPreKProtocolsFall2026,
  [writingPreKProtocolsFall2026.id]: writingPreKProtocolsFall2026,
  [sciencePreKProtocolsFall2026.id]: sciencePreKProtocolsFall2026,
  [socialStudiesPreKProtocolsFall2026.id]: socialStudiesPreKProtocolsFall2026,
  [selPreKProtocolsFall2026.id]: selPreKProtocolsFall2026,
  [codingPreKProtocolsFall2026.id]: codingPreKProtocolsFall2026,
  [speechPreKProtocolsFall2026.id]: speechPreKProtocolsFall2026,
  [geographyPreKProtocolsFall2026.id]: geographyPreKProtocolsFall2026,
  [musicPreKProtocolsFall2026.id]: musicPreKProtocolsFall2026,
  [peHealthPreKProtocolsFall2026.id]: peHealthPreKProtocolsFall2026,
  [worldLanguagesPreKProtocolsFall2026.id]: worldLanguagesPreKProtocolsFall2026,
  [stemEngineeringPreKProtocolsFall2026.id]: stemEngineeringPreKProtocolsFall2026,
  [stemEngineeringKLessonsFall2026.id]: stemEngineeringKLessonsFall2026,
  [executiveFunctionPreKProtocolsFall2026.id]: executiveFunctionPreKProtocolsFall2026,
  [lifeSkillsPreKProtocolsFall2026.id]: lifeSkillsPreKProtocolsFall2026,
  [creativeArtsPreKProtocolsFall2026.id]: creativeArtsPreKProtocolsFall2026,
  [worldLanguagesKLessonsFall2026.id]: worldLanguagesKLessonsFall2026,
  [codingKLessonsFall2026.id]: codingKLessonsFall2026,
  [creativeArtsKLessonsFall2026.id]: creativeArtsKLessonsFall2026,
  [executiveFunctionKLessonsFall2026.id]: executiveFunctionKLessonsFall2026,
  [geographyKLessonsFall2026.id]: geographyKLessonsFall2026,
  [lifeSkillsKLessonsFall2026.id]: lifeSkillsKLessonsFall2026,
  [elaKLessonsFall2026.id]: elaKLessonsFall2026,
  [musicKLessonsFall2026.id]: musicKLessonsFall2026,
  [peHealthKLessonsFall2026.id]: peHealthKLessonsFall2026,
  [scienceKLessonsFall2026.id]: scienceKLessonsFall2026,
  [selKLessonsFall2026.id]: selKLessonsFall2026,
  [socialStudiesKLessonsFall2026.id]: socialStudiesKLessonsFall2026,
  [writingKLessonsFall2026.id]: writingKLessonsFall2026,
  [writing1Fall2026.id]: writing1Fall2026,
  [writing2Fall2026.id]: writing2Fall2026,
  [mathKLessonsFall2026.id]: mathKLessonsFall2026,
  [speechKLessonsFall2026.id]: speechKLessonsFall2026,
  [executiveFunction12Fall2026.id]: executiveFunction12Fall2026,
  [lifeSkills12Fall2026.id]: lifeSkills12Fall2026,
  [peHealth12Fall2026.id]: peHealth12Fall2026,
  [speech12Fall2026.id]: speech12Fall2026,
  [creativeArts35DepthFall2026.id]: creativeArts35DepthFall2026,
  [geography35DepthFall2026.id]: geography35DepthFall2026,
  [peHealth35DepthFall2026.id]: peHealth35DepthFall2026,
  [sel35DepthFall2026.id]: sel35DepthFall2026,
  [speech35DepthFall2026.id]: speech35DepthFall2026,
  [creativeArts68LoopsFall2026.id]: creativeArts68LoopsFall2026,
  [ela68LoopsFall2026.id]: ela68LoopsFall2026,
  [geography68LoopsFall2026.id]: geography68LoopsFall2026,
  [lifeSkills68LoopsFall2026.id]: lifeSkills68LoopsFall2026,
  [music68LoopsFall2026.id]: music68LoopsFall2026,
  [peHealth68LoopsFall2026.id]: peHealth68LoopsFall2026,
  [science68LoopsFall2026.id]: science68LoopsFall2026,
  [sel68LoopsFall2026.id]: sel68LoopsFall2026,
  [socialStudies68LoopsFall2026.id]: socialStudies68LoopsFall2026,
  [speech68DepthFall2026.id]: speech68DepthFall2026,
  [worldLanguages68Fall2026.id]: worldLanguages68Fall2026,
  [writing68LoopsFall2026.id]: writing68LoopsFall2026,
  [creativeArts912DepthFall2026.id]: creativeArts912DepthFall2026,
  [lifeSkills912DepthFall2026.id]: lifeSkills912DepthFall2026,
  [sel912DepthFall2026.id]: sel912DepthFall2026,
  [speech912DepthFall2026.id]: speech912DepthFall2026,
  [worldLanguages912DepthFall2026.id]: worldLanguages912DepthFall2026,
  // K12-9 Wave 1: Kindergarten gap-closure & Grades 1–2 skill-lesson packs
  [mathKGapFall2026.id]: mathKGapFall2026,
  [selKGapFall2026.id]: selKGapFall2026,
  [stemEngineeringKGapFall2026.id]: stemEngineeringKGapFall2026,
  [creativeArtsG1LessonsFall2026.id]: creativeArtsG1LessonsFall2026,
  [creativeArtsG2LessonsFall2026.id]: creativeArtsG2LessonsFall2026,
  [elaG1LessonsFall2026.id]: elaG1LessonsFall2026,
  [elaG2LessonsFall2026.id]: elaG2LessonsFall2026,
  [executiveFunctionG1LessonsFall2026.id]: executiveFunctionG1LessonsFall2026,
  [executiveFunctionG2LessonsFall2026.id]: executiveFunctionG2LessonsFall2026,
  [geographyG1LessonsFall2026.id]: geographyG1LessonsFall2026,
  [geographyG2LessonsFall2026.id]: geographyG2LessonsFall2026,
  [lifeSkillsG1LessonsFall2026.id]: lifeSkillsG1LessonsFall2026,
  [lifeSkillsG2LessonsFall2026.id]: lifeSkillsG2LessonsFall2026,
  [mathG1LessonsFall2026.id]: mathG1LessonsFall2026,
  [mathG2LessonsFall2026.id]: mathG2LessonsFall2026,
  [musicG1LessonsFall2026.id]: musicG1LessonsFall2026,
  [musicG2LessonsFall2026.id]: musicG2LessonsFall2026,
  [peHealthG1LessonsFall2026.id]: peHealthG1LessonsFall2026,
  [peHealthG2LessonsFall2026.id]: peHealthG2LessonsFall2026,
  [scienceG1LessonsFall2026.id]: scienceG1LessonsFall2026,
  [scienceG2LessonsFall2026.id]: scienceG2LessonsFall2026,
  [selG1LessonsFall2026.id]: selG1LessonsFall2026,
  [selG2LessonsFall2026.id]: selG2LessonsFall2026,
  [socialStudiesG1LessonsFall2026.id]: socialStudiesG1LessonsFall2026,
  [socialStudiesG2LessonsFall2026.id]: socialStudiesG2LessonsFall2026,
  [speechG1LessonsFall2026.id]: speechG1LessonsFall2026,
  [speechG2LessonsFall2026.id]: speechG2LessonsFall2026,
  [stemEngineeringG1LessonsFall2026.id]: stemEngineeringG1LessonsFall2026,
  [stemEngineeringG2LessonsFall2026.id]: stemEngineeringG2LessonsFall2026,
  [worldLanguagesG1LessonsFall2026.id]: worldLanguagesG1LessonsFall2026,
  [worldLanguagesG2LessonsFall2026.id]: worldLanguagesG2LessonsFall2026,
  [writingG1LessonsFall2026.id]: writingG1LessonsFall2026,
  [writingG2LessonsFall2026.id]: writingG2LessonsFall2026,
  // K12-9 Wave 2: Grades 3–5 skill-lesson packs
  [codingG3LessonsFall2026.id]: codingG3LessonsFall2026,
  [creativeArtsG3LessonsFall2026.id]: creativeArtsG3LessonsFall2026,
  [creativeArtsG4LessonsFall2026.id]: creativeArtsG4LessonsFall2026,
  [creativeArtsG5LessonsFall2026.id]: creativeArtsG5LessonsFall2026,
  [elaG3LessonsFall2026.id]: elaG3LessonsFall2026,
  [elaG4LessonsFall2026.id]: elaG4LessonsFall2026,
  [elaG5LessonsFall2026.id]: elaG5LessonsFall2026,
  [executiveFunctionG3LessonsFall2026.id]: executiveFunctionG3LessonsFall2026,
  [executiveFunctionG4LessonsFall2026.id]: executiveFunctionG4LessonsFall2026,
  [executiveFunctionG5LessonsFall2026.id]: executiveFunctionG5LessonsFall2026,
  [geographyG3LessonsFall2026.id]: geographyG3LessonsFall2026,
  [geographyG4LessonsFall2026.id]: geographyG4LessonsFall2026,
  [geographyG5LessonsFall2026.id]: geographyG5LessonsFall2026,
  [lifeSkillsG3LessonsFall2026.id]: lifeSkillsG3LessonsFall2026,
  [lifeSkillsG4LessonsFall2026.id]: lifeSkillsG4LessonsFall2026,
  [lifeSkillsG5LessonsFall2026.id]: lifeSkillsG5LessonsFall2026,
  [mathG3LessonsFall2026.id]: mathG3LessonsFall2026,
  [mathG4LessonsFall2026.id]: mathG4LessonsFall2026,
  [mathG5LessonsFall2026.id]: mathG5LessonsFall2026,
  [musicG3LessonsFall2026.id]: musicG3LessonsFall2026,
  [musicG4LessonsFall2026.id]: musicG4LessonsFall2026,
  [musicG5LessonsFall2026.id]: musicG5LessonsFall2026,
  [peHealthG3LessonsFall2026.id]: peHealthG3LessonsFall2026,
  [peHealthG4LessonsFall2026.id]: peHealthG4LessonsFall2026,
  [peHealthG5LessonsFall2026.id]: peHealthG5LessonsFall2026,
  [scienceG3LessonsFall2026.id]: scienceG3LessonsFall2026,
  [scienceG4LessonsFall2026.id]: scienceG4LessonsFall2026,
  [scienceG5LessonsFall2026.id]: scienceG5LessonsFall2026,
  [selG3LessonsFall2026.id]: selG3LessonsFall2026,
  [selG4LessonsFall2026.id]: selG4LessonsFall2026,
  [selG5LessonsFall2026.id]: selG5LessonsFall2026,
  [socialStudiesG3LessonsFall2026.id]: socialStudiesG3LessonsFall2026,
  [socialStudiesG4LessonsFall2026.id]: socialStudiesG4LessonsFall2026,
  [socialStudiesG5LessonsFall2026.id]: socialStudiesG5LessonsFall2026,
  [speechG3LessonsFall2026.id]: speechG3LessonsFall2026,
  [speechG4LessonsFall2026.id]: speechG4LessonsFall2026,
  [speechG5LessonsFall2026.id]: speechG5LessonsFall2026,
  [stemEngineeringG3LessonsFall2026.id]: stemEngineeringG3LessonsFall2026,
  [stemEngineeringG4LessonsFall2026.id]: stemEngineeringG4LessonsFall2026,
  [stemEngineeringG5LessonsFall2026.id]: stemEngineeringG5LessonsFall2026,
  [worldLanguagesG3LessonsFall2026.id]: worldLanguagesG3LessonsFall2026,
  [worldLanguagesG4LessonsFall2026.id]: worldLanguagesG4LessonsFall2026,
  [worldLanguagesG5LessonsFall2026.id]: worldLanguagesG5LessonsFall2026,
  [writingG3LessonsFall2026.id]: writingG3LessonsFall2026,
  [writingG4LessonsFall2026.id]: writingG4LessonsFall2026,
  [writingG5LessonsFall2026.id]: writingG5LessonsFall2026,
  // K12-9 Wave 3: Grades 6–8 skill-lesson packs
  [codingG6LessonsFall2026.id]: codingG6LessonsFall2026,
  [creativeArtsG6LessonsFall2026.id]: creativeArtsG6LessonsFall2026,
  [creativeArtsG7LessonsFall2026.id]: creativeArtsG7LessonsFall2026,
  [creativeArtsG8LessonsFall2026.id]: creativeArtsG8LessonsFall2026,
  [elaG6LessonsFall2026.id]: elaG6LessonsFall2026,
  [elaG7LessonsFall2026.id]: elaG7LessonsFall2026,
  [elaG8LessonsFall2026.id]: elaG8LessonsFall2026,
  [executiveFunctionG6LessonsFall2026.id]: executiveFunctionG6LessonsFall2026,
  [executiveFunctionG7LessonsFall2026.id]: executiveFunctionG7LessonsFall2026,
  [executiveFunctionG8LessonsFall2026.id]: executiveFunctionG8LessonsFall2026,
  [geographyG6LessonsFall2026.id]: geographyG6LessonsFall2026,
  [geographyG7LessonsFall2026.id]: geographyG7LessonsFall2026,
  [geographyG8LessonsFall2026.id]: geographyG8LessonsFall2026,
  [lifeSkillsG6LessonsFall2026.id]: lifeSkillsG6LessonsFall2026,
  [lifeSkillsG7LessonsFall2026.id]: lifeSkillsG7LessonsFall2026,
  [lifeSkillsG8LessonsFall2026.id]: lifeSkillsG8LessonsFall2026,
  [mathG6LessonsFall2026.id]: mathG6LessonsFall2026,
  [mathG7LessonsFall2026.id]: mathG7LessonsFall2026,
  [mathG8LessonsFall2026.id]: mathG8LessonsFall2026,
  [musicG6LessonsFall2026.id]: musicG6LessonsFall2026,
  [musicG7LessonsFall2026.id]: musicG7LessonsFall2026,
  [musicG8LessonsFall2026.id]: musicG8LessonsFall2026,
  [peHealthG6LessonsFall2026.id]: peHealthG6LessonsFall2026,
  [peHealthG7LessonsFall2026.id]: peHealthG7LessonsFall2026,
  [peHealthG8LessonsFall2026.id]: peHealthG8LessonsFall2026,
  [scienceG6LessonsFall2026.id]: scienceG6LessonsFall2026,
  [scienceG7LessonsFall2026.id]: scienceG7LessonsFall2026,
  [scienceG8LessonsFall2026.id]: scienceG8LessonsFall2026,
  [selG6LessonsFall2026.id]: selG6LessonsFall2026,
  [selG7LessonsFall2026.id]: selG7LessonsFall2026,
  [selG8LessonsFall2026.id]: selG8LessonsFall2026,
  [socialStudiesG6LessonsFall2026.id]: socialStudiesG6LessonsFall2026,
  [socialStudiesG7LessonsFall2026.id]: socialStudiesG7LessonsFall2026,
  [socialStudiesG8LessonsFall2026.id]: socialStudiesG8LessonsFall2026,
  [speechG6LessonsFall2026.id]: speechG6LessonsFall2026,
  [speechG7LessonsFall2026.id]: speechG7LessonsFall2026,
  [speechG8LessonsFall2026.id]: speechG8LessonsFall2026,
  [stemEngineeringG6LessonsFall2026.id]: stemEngineeringG6LessonsFall2026,
  [stemEngineeringG7LessonsFall2026.id]: stemEngineeringG7LessonsFall2026,
  [stemEngineeringG8LessonsFall2026.id]: stemEngineeringG8LessonsFall2026,
  [worldLanguagesG6LessonsFall2026.id]: worldLanguagesG6LessonsFall2026,
  [worldLanguagesG7LessonsFall2026.id]: worldLanguagesG7LessonsFall2026,
  [worldLanguagesG8LessonsFall2026.id]: worldLanguagesG8LessonsFall2026,
  [writingG6LessonsFall2026.id]: writingG6LessonsFall2026,
  [writingG7LessonsFall2026.id]: writingG7LessonsFall2026,
  [writingG8LessonsFall2026.id]: writingG8LessonsFall2026,
  // K12-9 Wave 4: Grades 9–12 skill-lesson packs
  [codingG9LessonsFall2026.id]: codingG9LessonsFall2026,
  [codingG11LessonsFall2026.id]: codingG11LessonsFall2026,
  [creativeArtsG9LessonsFall2026.id]: creativeArtsG9LessonsFall2026,
  [creativeArtsG10LessonsFall2026.id]: creativeArtsG10LessonsFall2026,
  [creativeArtsG11LessonsFall2026.id]: creativeArtsG11LessonsFall2026,
  [creativeArtsG12LessonsFall2026.id]: creativeArtsG12LessonsFall2026,
  [elaG9LessonsFall2026.id]: elaG9LessonsFall2026,
  [elaG11LessonsFall2026.id]: elaG11LessonsFall2026,
  [executiveFunctionG9LessonsFall2026.id]: executiveFunctionG9LessonsFall2026,
  [executiveFunctionG10LessonsFall2026.id]: executiveFunctionG10LessonsFall2026,
  [executiveFunctionG11LessonsFall2026.id]: executiveFunctionG11LessonsFall2026,
  [executiveFunctionG12LessonsFall2026.id]: executiveFunctionG12LessonsFall2026,
  [geographyG9LessonsFall2026.id]: geographyG9LessonsFall2026,
  [geographyG10LessonsFall2026.id]: geographyG10LessonsFall2026,
  [geographyG11LessonsFall2026.id]: geographyG11LessonsFall2026,
  [geographyG12LessonsFall2026.id]: geographyG12LessonsFall2026,
  [lifeSkillsG9LessonsFall2026.id]: lifeSkillsG9LessonsFall2026,
  [lifeSkillsG10LessonsFall2026.id]: lifeSkillsG10LessonsFall2026,
  [lifeSkillsG11LessonsFall2026.id]: lifeSkillsG11LessonsFall2026,
  [lifeSkillsG12LessonsFall2026.id]: lifeSkillsG12LessonsFall2026,
  [mathG9AlgebraLessonsFall2026.id]: mathG9AlgebraLessonsFall2026,
  [mathG9FunctionsLessonsFall2026.id]: mathG9FunctionsLessonsFall2026,
  [mathG9GeometryStatsLessonsFall2026.id]: mathG9GeometryStatsLessonsFall2026,
  [mathG11LessonsFall2026.id]: mathG11LessonsFall2026,
  [mathG12LessonsFall2026.id]: mathG12LessonsFall2026,
  [musicG9LessonsFall2026.id]: musicG9LessonsFall2026,
  [musicG10LessonsFall2026.id]: musicG10LessonsFall2026,
  [musicG11LessonsFall2026.id]: musicG11LessonsFall2026,
  [musicG12LessonsFall2026.id]: musicG12LessonsFall2026,
  [peHealthG9LessonsFall2026.id]: peHealthG9LessonsFall2026,
  [peHealthG10LessonsFall2026.id]: peHealthG10LessonsFall2026,
  [peHealthG11LessonsFall2026.id]: peHealthG11LessonsFall2026,
  [peHealthG12LessonsFall2026.id]: peHealthG12LessonsFall2026,
  [scienceG9LessonsFall2026.id]: scienceG9LessonsFall2026,
  [selG9LessonsFall2026.id]: selG9LessonsFall2026,
  [selG10LessonsFall2026.id]: selG10LessonsFall2026,
  [selG11LessonsFall2026.id]: selG11LessonsFall2026,
  [selG12LessonsFall2026.id]: selG12LessonsFall2026,
  [socialStudiesG9LessonsFall2026.id]: socialStudiesG9LessonsFall2026,
  [socialStudiesG10LessonsFall2026.id]: socialStudiesG10LessonsFall2026,
  [socialStudiesG11LessonsFall2026.id]: socialStudiesG11LessonsFall2026,
  [socialStudiesG12LessonsFall2026.id]: socialStudiesG12LessonsFall2026,
  [speechG9LessonsFall2026.id]: speechG9LessonsFall2026,
  [speechG10LessonsFall2026.id]: speechG10LessonsFall2026,
  [speechG11LessonsFall2026.id]: speechG11LessonsFall2026,
  [speechG12LessonsFall2026.id]: speechG12LessonsFall2026,
  [stemEngineeringG9LessonsFall2026.id]: stemEngineeringG9LessonsFall2026,
  [stemEngineeringG10LessonsFall2026.id]: stemEngineeringG10LessonsFall2026,
  [stemEngineeringG11LessonsFall2026.id]: stemEngineeringG11LessonsFall2026,
  [stemEngineeringG12LessonsFall2026.id]: stemEngineeringG12LessonsFall2026,
  [worldLanguagesG9LessonsFall2026.id]: worldLanguagesG9LessonsFall2026,
  [worldLanguagesG10LessonsFall2026.id]: worldLanguagesG10LessonsFall2026,
  [worldLanguagesG11LessonsFall2026.id]: worldLanguagesG11LessonsFall2026,
  [worldLanguagesG12LessonsFall2026.id]: worldLanguagesG12LessonsFall2026,
  [writingG9LessonsFall2026.id]: writingG9LessonsFall2026,
  [writingG11LessonsFall2026.id]: writingG11LessonsFall2026,
};


/**
 * FAIL-LOUD REGISTRY GATE.
 *
 * Every seeded pack must clear the full production-authoring floor
 * (`validateAuthoredPackFloor`) — there is no "real authored subset": a
 * pack either satisfies the contract or the registry refuses to load.
 * This replaced the retired `REAL_AUTHORED_PACK_IDS` / `isRealAuthoredPack`
 * mechanism, which silently dropped sub-floor packs from serving instead
 * of failing the build.
 *
 * Runs at module load so any import of `@aivo/content-pack` (tutor-svc
 * boot, admin-svc CMS, web lesson generation, CI) fails immediately when a
 * seed regresses.
 */
export function assertSeedRegistryValid(now: number | Date = Date.now()): void {
  const failures: string[] = [];
  for (const [id, pack] of Object.entries(SEEDED_PACKS)) {
    if (pack.id !== id) {
      failures.push(`Registry key "${id}" does not match pack.id "${pack.id}".`);
    }
    const issues = validateAuthoredPackFloor(pack, { now });
    if (issues.length > 0) {
      const detail = issues
        .map((i) => `    - [${i.code}]${i.refId ? ` (${i.refId})` : ""} ${i.detail}`)
        .join("\n");
      failures.push(`Pack "${id}" fails the production-authoring floor:\n${detail}`);
    }
  }
  if (failures.length > 0) {
    throw new Error(
      `@aivo/content-pack seed registry refused to load — ${failures.length} pack(s) below the production-authoring floor:\n\n${failures.join("\n\n")}`,
    );
  }
}

assertSeedRegistryValid();

/**
 * Look up a seeded pack that is servable *now*: it exists and its publish
 * date has passed. Future-dated packs are never served (registry load
 * already guarantees floor compliance).
 */
export function getSeededPack(id: string, now: number | Date = Date.now()): ContentPack | undefined {
  const pack = SEEDED_PACKS[id];
  if (!pack) return undefined;
  const nowMs = typeof now === "number" ? now : now.getTime();
  const publishedAt = Date.parse(pack.publishedAt);
  if (Number.isNaN(publishedAt) || publishedAt > nowMs) return undefined;
  return pack;
}
