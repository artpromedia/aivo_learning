import { MUSE_TOPIC_MAP } from "./muse-topic-map.js";
import { generateMuseSegment } from "./muse.js";

export function dumpMuseScripts(): string {
  return MUSE_TOPIC_MAP.map(row => {
    const segment = generateMuseSegment(row, { segmentId: `dump/${row.skillId}`.slice(0, 80) });
    if (!segment) throw new Error("Missing MUSE teaching for " + row.skillId);
    return `${row.skillId} | ${row.label} | ${row.family}\n${JSON.stringify(segment, null, 2)}`;
  }).join("\n\n");
}
