export type LearningExperienceFeature = "coLearning" | "projects" | "classroom" | "offline" | "learnerVoice";
export type LearningExperienceFlags = {
  coLearningCoach: boolean;
  learnerProjectsPortfolio: boolean;
  classroomLiveSessions: boolean;
  offlineLearningPackages: boolean;
  learnerVoice: boolean;
};
export const DEFAULT_LEARNING_EXPERIENCE_FLAGS: LearningExperienceFlags = {
  coLearningCoach: false,
  learnerProjectsPortfolio: false,
  classroomLiveSessions: false,
  offlineLearningPackages: false,
  learnerVoice: false,
};

const STORAGE_KEY = "aivo.learning-experience.disabled.v1";
const EVENT_NAME = "aivo:learning-experience-disabled";

function disabledFeatures(): LearningExperienceFeature[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is LearningExperienceFeature =>
      ["coLearning", "projects", "classroom", "offline", "learnerVoice"].includes(item),
    ) : [];
  } catch {
    return [];
  }
}

export function isLearningExperienceDisabled(feature: LearningExperienceFeature): boolean {
  return disabledFeatures().includes(feature);
}

export function markLearningExperienceDisabled(feature: LearningExperienceFeature): void {
  if (typeof window === "undefined") return;
  const disabled = new Set(disabledFeatures());
  disabled.add(feature);
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...disabled]));
  } catch {
    // The event still hides entry points while the current surface is mounted.
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: feature }));
}

export function learningExperienceDisabledEventName(): string {
  return EVENT_NAME;
}
