import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { expect, it } from "vitest";
import { ECHO_TOPIC_MAP, generateEchoTeachingSegment } from "../../src/teaching/domains/echo.js";

it("generates every mapped script and optionally writes a review dump", () => {
  const scripts = ECHO_TOPIC_MAP.filter(r => r.binding === "mapped").map(row => {
    const segment = generateEchoTeachingSegment(row.kind!, row.spec!, { segmentId: row.skillId });
    expect(segment).not.toBeNull();
    return `${row.skillId}\n${JSON.stringify(segment, null, 2)}`;
  });
  if (process.env.ECHO_DUMP === "1") writeFileSync(`${homedir()}/echo-work/echo-scripts-dump.txt`, scripts.join("\n\n"));
});
