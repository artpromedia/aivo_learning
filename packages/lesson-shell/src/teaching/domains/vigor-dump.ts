import { VIGOR_TOPIC_MAP } from "./vigor-topic-map.js";
import { generateVigorSegment } from "./vigor.js";
export function dumpVigorScripts(): string {
  return VIGOR_TOPIC_MAP.map(row => {
    const segment = generateVigorSegment(row, { segmentId: `dump/${row.skillId}`.slice(0, 80) });
    if (!segment) throw new Error(`No Vigor teaching segment for ${row.skillId}`);
    return `${row.skillId} | ${row.label} | ${row.family}\n${JSON.stringify(segment, null, 2)}`;
  }).join("\n\n");
}
