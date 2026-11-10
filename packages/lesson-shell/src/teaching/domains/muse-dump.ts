import { MUSE_TOPIC_MAP } from "./muse-topic-map.js";
import { generateMuseSegment } from "./muse.js";

export function dumpMuseScripts(): string {
  return MUSE_TOPIC_MAP.map(row => {
    const segment = generateMuseSegment(row, { segmentId: `dump/${row.skillId}`.slice(0, 80) });
    return `${row.skillId} | ${row.label} | ${row.family}\n${segment ? JSON.stringify(segment, null, 2) : "PENDING: model kind not implemented in batch one"}`;
  }).join("\n\n");
}
