import { COMPASS_TOPIC_MAP } from "./compass-topic-map.js";
import { generateCompassSegment } from "./compass.js";
import { COMPASS_FAMILIES } from "./compass-schema.js";

export function dumpCompassScripts(): string {
  return COMPASS_TOPIC_MAP.map(row => {
    const segment = generateCompassSegment(row, { segmentId: `dump/${row.skillId}`.slice(0, 80) });
    return `${row.skillId} | ${row.label} | ${row.gradeBand} | ${row.scope} | ${row.status === "mapped" ? row.family : "unresolved"}\n${segment ? JSON.stringify(segment, null, 2) : row.status === "unresolved" ? row.reason : "ERROR: segment could not be generated"}`;
  }).join("\n\n");
}

export function compassCoverageSummary() {
  const perFamily: Record<string, number> = {}, generatedFamilies = new Set<string>();
  const unresolved: { skillId: string; reason: string }[] = [];
  let mapped = 0;
  for (const row of COMPASS_TOPIC_MAP) {
    if (row.status === "unresolved") { unresolved.push({ skillId: row.skillId, reason: row.reason }); continue; }
    mapped++;
    perFamily[row.family] = (perFamily[row.family] ?? 0) + 1;
    if (generateCompassSegment(row, { segmentId: "coverage-summary" })) generatedFamilies.add(row.family);
  }
  const families = COMPASS_FAMILIES.map(family => {
    const rows = COMPASS_TOPIC_MAP.filter(row => row.status === "mapped" && row.family === family);
    perFamily[family] ??= 0;
    return {
      family, rows: rows.length,
      distinctFoci: new Set(rows.flatMap(row => row.status === "mapped" ? [row.spec.focus] : [])).size,
      distinctScenarios: new Set(rows.flatMap(row => row.status === "mapped" ? [row.spec.scenario] : [])).size,
      ...(family === "COM-E03" ? { generatorReady: true, reason: "Generator ready, no canonical rows bound: the catalogue has no executive-function inhibition subDomain." } : {}),
    };
  });
  return { total: COMPASS_TOPIC_MAP.length, mapped, unresolved, perFamily, families, families_with_studio: generatedFamilies.size };
}
