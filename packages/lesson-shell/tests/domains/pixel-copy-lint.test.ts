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
import { describe, expect, it } from "vitest";
import { generatePixelSegment } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { commandGridModelSchema } from "../../src/teaching/domains/pixel-grid-model.js";
import { blockEventsModelSchema } from "../../src/teaching/domains/pixel-event-model.js";
import { textTraceModelSchema } from "../../src/teaching/domains/pixel-trace-model.js";
import { debugTestModelSchema } from "../../src/teaching/domains/pixel-debug-model.js";
import { dataStructureModelSchema } from "../../src/teaching/domains/pixel-structure-model.js";
import { algorithmTraceModelSchema } from "../../src/teaching/domains/pixel-algorithm-model.js";
import { PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { pixelLearnerCopy } from "../../src/teaching/domains/pixel-dump.js";

describe("pixel learner copy", () => {
  it("keeps every implemented script concrete, readable and free of internal identifiers", () => {
    for (const row of PIXEL_TOPIC_MAP.filter(row => row.kind && !PENDING_KINDS.includes(row.kind))) {
      const segment = generatePixelSegment(row, { segmentId: row.skillId })!;
      const model = row.kind === "command_grid" ? commandGridModelSchema.parse(segment.model) : row.kind === "text_trace" ? textTraceModelSchema.parse(segment.model) : row.kind === "debug_test" ? debugTestModelSchema.parse(segment.model) : row.kind === "data_structure" ? dataStructureModelSchema.parse(segment.model) : row.kind === "device_bench" ? deviceBenchModelSchema.parse(segment.model) : row.kind === "change_review" ? changeReviewModelSchema.parse(segment.model) : row.kind === "model_eval" ? evalModelSchema.parse(segment.model) : row.kind === "access_control" ? accessControlModelSchema.parse(segment.model) : row.kind === "network_path" ? networkPathModelSchema.parse(segment.model) : row.kind === "data_query" ? dataQueryModelSchema.parse(segment.model) : row.kind === "ui_event_flow" ? uiEventFlowModelSchema.parse(segment.model) : row.kind === "module_contract" ? moduleContractModelSchema.parse(segment.model) : row.kind === "algorithm_trace" ? algorithmTraceModelSchema.parse(segment.model) : blockEventsModelSchema.parse(segment.model);
      for (const copy of pixelLearnerCopy(model)) {
        expect(copy.trim().length, row.skillId).toBeGreaterThan(0);
        expect(copy, row.skillId).not.toMatch(/_|worked-example|csta\.|placeholder|TODO|C0[123456789]|command_grid|follow-cards|precise-steps|improve-route|compare-routes|turn-moves|repeat-cards|trigger-and-branch|reuse-handler|reset-on-tap|memory-update|branch-path|value-types|nested-rules|control-choice|assign-compares|string-is-number|text_trace|debug_test|find-mismatch|minimal-repair|next-check|isolate-cause|one-match-is-enough|data_structure|list-index|value-copy|bit-value|stack-queue|index-one|stack-first|queue-newest|lookup-by-value|copy-shares|bits-equal|same-key-meaning|algorithm_trace|linear-search|binary-search|binary-precondition|sort-order|sort-count|recursive-sum|compare-search|greedy-move|binary-any-order|swaps-are-comparisons|missing-base-zero|greedy-is-global|module_contract|procedure-return|parameter-copy|print-return|argument-count|define-before-call|component-chain|object-method|print-is-return|parameter-mutates-caller|bad-call-allowed|reuse-procedure|ui_event_flow|choose-tool|two-inputs|action-state|request-success|request-error|request-recovery|label-access|focus-path|colour-feedback|no-state-needed|error-hidden|colour-accessible|data_query|collection-counts|sorted-table|chart-counts|clean-table|filter-table|group-summary|measurement-check|null-is-zero|duplicate-is-observation|chart-is-data|network_path|part-jobs|computing-devices|device-flow|app-hardware|packet-message|protocol-rules|software-layers|recovering-route|os-jobs|capacity-delay|ignore-rule|access_control|pretend-signin|credit-work|picture-permission|private-sharing|sharing-scope|authorization|toy-ciphers|licence-plan|data-provenance|phishing-signals|integrity-check|threat-controls|input-validation|least-privilege|credit-ideas|pretend-password|ignore-control|model_eval|chart-guess|next-trial|validation-adjust|observed-line|learned-decision|heldout-evidence|ignore-evaluation|change_review|user-plan|linked-history|checked-feedback|task-board|change-trail|merge-contributions|prototype-check|dependency-build|decision-record|release-recovery|meaningful-history|criteria-coverage|regression-review|review-evidence|build-story|ignore-change|device_bench|sensor-control|everyday-controller|bit-actuator|ignore-device/);
        expect(copy, row.skillId).not.toMatch(/\b(?:mastery|points|score|passed|failed)\b/i);
        if (row.status === "mapped" && row.spec.gradeBand === "prek2") for (const sentence of copy.split(/[.!?]+/).filter(Boolean)) expect(sentence.trim().split(/\s+/).length, copy).toBeLessThanOrEqual(20);
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        for (const choice of task.choices.filter(c => c.feedback)) expect(choice.feedback).toMatch(/card|turn|Part 1|wait|tap|repeat|stars|input|path|else|boundary|condition|print|test|item|push|write|key|copy|bit|comparison|swap|reward|call|target|action|handler|feedback|focus|label|response|view|state|colour|count|mode|render|fixture|table|query|chart|measurement|simulation|sandbox|workbench|model|project|commit|contribution|plan|build|version|review|simulation|simulated|tick/);
      }
    }
  });
});
