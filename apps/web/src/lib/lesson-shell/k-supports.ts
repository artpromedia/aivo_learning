export type KSupportCapability = "extra_time" | "large_text" | "aac" | "switch_scan";
export type KSupportProfile = {
  required: readonly KSupportCapability[];
  unavailableRequiredCount: number;
};
export type KSupportEvidence = {
  requested: readonly KSupportCapability[];
  applied: readonly KSupportCapability[];
  used: readonly KSupportCapability[];
  unavailable: readonly KSupportCapability[];
  unresolvedCount: number;
};

const authoredCapabilities = new Map<string, KSupportCapability>([
  ["extra thinking time", "extra_time"],
  ["the fact stays on screen in large print", "large_text"],
  ["the subtraction stays on screen in large print", "large_text"],
  ["the sum stays on screen in large print", "large_text"],
  ["AAC symbol buttons for the routine's choices and 'again'", "aac"],
]);

export function resolveKSupports(
  declared: readonly string[],
  required: readonly KSupportCapability[] = [],
  preferences: Partial<Record<KSupportCapability, boolean>> = {},
  unavailableRequiredCount = 0,
): KSupportEvidence {
  const requested = new Set(required);
  let unresolvedCount = unavailableRequiredCount;
  for (const phrase of new Set(declared)) {
    const capability = authoredCapabilities.get(phrase);
    if (capability) requested.add(capability);
    else unresolvedCount++;
  }
  for (const key of Object.keys(preferences) as KSupportCapability[]) {
    if (preferences[key]) requested.add(key);
  }
  const applied: KSupportCapability[] = [...requested].filter((key) => key === "extra_time" || key === "large_text");
  return {
    requested: [...requested],
    applied,
    used: [],
    unavailable: [...requested].filter((key) => !applied.includes(key)),
    unresolvedCount,
  };
}
