import { VIGOR_TOPIC_MAP } from "./vigor-topic-map.js";
import { generateVigorSegment } from "./vigor.js";
export function dumpVigorScripts(): string {
  return VIGOR_TOPIC_MAP.map(row => {
    const segment = generateVigorSegment(row, { segmentId: `dump/${row.skillId}`.slice(0, 80) });
    return `${row.skillId} | ${row.label} | ${row.family}\n${segment ? JSON.stringify(segment, null, 2) : `PENDING: ${row.kind} not implemented yet`}`;
  }).join("\n\n");
}
