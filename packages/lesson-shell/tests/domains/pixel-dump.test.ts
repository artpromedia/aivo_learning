import { deviceBenchModelSchema } from "../../src/teaching/domains/pixel-device-model.js";
import { changeReviewModelSchema } from "../../src/teaching/domains/pixel-change-model.js";
import { evalModelSchema } from "../../src/teaching/domains/pixel-eval-model.js";
import { accessControlModelSchema } from "../../src/teaching/domains/pixel-access-model.js";
import { networkPathModelSchema } from "../../src/teaching/domains/pixel-network-model.js";
import { dataQueryModelSchema } from "../../src/teaching/domains/pixel-query-model.js";
import { uiEventFlowModelSchema } from "../../src/teaching/domains/pixel-ui-model.js";
import { UI_SCENARIOS } from "../../src/teaching/domains/pixel-ui-scenarios.js";
import { moduleContractModelSchema } from "../../src/teaching/domains/pixel-module-model.js";
import { MODULE_SCENARIOS } from "../../src/teaching/domains/pixel-module-scenarios.js";
import { writeFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { generatePixelSegment } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { commandGridModelSchema } from "../../src/teaching/domains/pixel-grid-model.js";
import { blockEventsModelSchema } from "../../src/teaching/domains/pixel-event-model.js";
import { textTraceModelSchema } from "../../src/teaching/domains/pixel-trace-model.js";
import { debugTestModelSchema } from "../../src/teaching/domains/pixel-debug-model.js";
import { dataStructureModelSchema } from "../../src/teaching/domains/pixel-structure-model.js";
import { algorithmTraceModelSchema } from "../../src/teaching/domains/pixel-algorithm-model.js";
import { dumpPixelScript } from "../../src/teaching/domains/pixel-dump.js";

it("dumps every generated pixel topic with complete engine states and teaching cycle", () => {
  const scripts = PIXEL_TOPIC_MAP.flatMap(row => {
    const segment = generatePixelSegment(row, { segmentId: row.skillId });
    return segment ? [`TOPIC: ${row.skillId}\n${dumpPixelScript(row.kind === "command_grid" ? commandGridModelSchema.parse(segment.model) : row.kind === "text_trace" ? textTraceModelSchema.parse(segment.model) : row.kind === "debug_test" ? debugTestModelSchema.parse(segment.model) : row.kind === "data_structure" ? dataStructureModelSchema.parse(segment.model) : row.kind === "device_bench" ? deviceBenchModelSchema.parse(segment.model) : row.kind === "change_review" ? changeReviewModelSchema.parse(segment.model) : row.kind === "model_eval" ? evalModelSchema.parse(segment.model) : row.kind === "access_control" ? accessControlModelSchema.parse(segment.model) : row.kind === "network_path" ? networkPathModelSchema.parse(segment.model) : row.kind === "data_query" ? dataQueryModelSchema.parse(segment.model) : row.kind === "ui_event_flow" ? uiEventFlowModelSchema.parse(segment.model) : row.kind === "module_contract" ? moduleContractModelSchema.parse(segment.model) : row.kind === "algorithm_trace" ? algorithmTraceModelSchema.parse(segment.model) : blockEventsModelSchema.parse(segment.model))}`] : [];
  });
  expect(scripts).toHaveLength(116);
  const path = join(homedir(), "pixel-scripts.txt");
  writeFileSync(path, scripts.join("\n\n"));
  expect(readFileSync(path, "utf8")).toContain("FRESH:");
  console.log(`PIXEL scripts: ${scripts.length}; dump: ${path}`);
});
