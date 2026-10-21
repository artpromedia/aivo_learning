import * as React from "react";

export type LxExperience = "coLearning" | "projects" | "classroom" | "offlinePackages" | "learnerVoice";

const disabled = new Set<LxExperience>();
const listeners = new Set<() => void>();

export function markLearningExperienceDisabled(experience: LxExperience): void {
  if (disabled.has(experience)) return;
  disabled.add(experience);
  listeners.forEach((listener) => listener());
}

export function isLearningExperienceDisabled(experience: LxExperience): boolean {
  return disabled.has(experience);
}

export function useLearningExperienceAvailability(experience: LxExperience): boolean {
  const [available, setAvailable] = React.useState(() => !isLearningExperienceDisabled(experience));
  React.useEffect(() => {
    const refresh = () => setAvailable(!isLearningExperienceDisabled(experience));
    listeners.add(refresh);
    refresh();
    return () => { listeners.delete(refresh); };
  }, [experience]);
  return available;
}
