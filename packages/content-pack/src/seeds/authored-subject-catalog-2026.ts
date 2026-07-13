import { scienceK2Fall2026 } from "./science-k2-authored-2026.js";
import { geographyK2Fall2026 } from "./geography-k2-authored-2026.js";
import { history35Fall2026 } from "./history-35-authored-2026.js";
import { lifeSkills6PlusFall2026 } from "./life-skills-6-authored-2026.js";
import { creativeArtsK2Fall2026 } from "./creative-arts-k2-authored-2026.js";
import { selK2Fall2026 } from "./sel-k2-authored-2026.js";
import { musicK2Fall2026 } from "./music-k2-authored-2026.js";
import { peHealthK2Fall2026 } from "./pe-health-k2-authored-2026.js";
import { speechEarlyFall2026 } from "./speech-early-authored-2026.js";
import { stemEngineering35Fall2026 } from "./stem-engineering-35-authored-2026.js";
import { worldLanguagesNoviceLowFall2026 } from "./world-languages-novice-authored-2026.js";

export {
  scienceK2Fall2026,
  geographyK2Fall2026,
  history35Fall2026,
  lifeSkills6PlusFall2026,
  creativeArtsK2Fall2026,
  selK2Fall2026,
  musicK2Fall2026,
  peHealthK2Fall2026,
  speechEarlyFall2026,
  stemEngineering35Fall2026,
  worldLanguagesNoviceLowFall2026,
};

/**
 * Reviewed packs for subject/grade slices not covered by the original
 * cold-start catalog. Each pack owns subject-specific activities, assessment
 * choices, expected responses, accessible assets, and all functioning levels.
 */
export const AUTHORED_SUBJECT_PACKS = [
  scienceK2Fall2026,
  geographyK2Fall2026,
  history35Fall2026,
  lifeSkills6PlusFall2026,
  creativeArtsK2Fall2026,
  selK2Fall2026,
  musicK2Fall2026,
  peHealthK2Fall2026,
  speechEarlyFall2026,
  stemEngineering35Fall2026,
  worldLanguagesNoviceLowFall2026,
] as const;
