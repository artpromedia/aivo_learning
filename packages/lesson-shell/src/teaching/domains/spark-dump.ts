import type { WaveModel } from "./spark-waves.js";
import type { CircuitModel } from "./spark-circuits.js";
import type { ForceModel } from "./spark-forces.js";
import type { EnergyModel } from "./spark-energy.js";
import { SPARK_TOPIC_MAP } from "./spark-topic-map.js";
import { generateSparkSegment } from "./spark.js";
import type { FairTestModel } from "./spark-fair-test.js";
import type { MeasurementModel } from "./spark-measurement.js";
import type { MatterModel } from "./spark-matter.js";
import type { ReactionModel } from "./spark-reactions.js";

export function sparkTopicScripts(): string {
  return SPARK_TOPIC_MAP.map(row => {
    const lines = [`## ${row.skillId} | grade ${row.grade} | ${row.subDomain} | ${row.family} | ${row.kind}`];
    if (row.status === "unresolved") return [...lines, `UNRESOLVED: ${row.unresolvedReason}`].join("\n");
    const segment = generateSparkSegment(row, { segmentId: `dump:${row.skillId}`.slice(0, 80) });
    if (!segment) return [...lines, `PENDING: ${row.kind}; spec ${JSON.stringify(row.spec)}`].join("\n");
    const m = segment.model as unknown as FairTestModel | MeasurementModel | MatterModel | ReactionModel | ForceModel | EnergyModel | WaveModel | CircuitModel;
    const taskLines = (title: string, t: FairTestModel["guided"] | MeasurementModel["guided"] | MatterModel["guided"] | ReactionModel["guided"] | ForceModel["guided"] | EnergyModel["guided"] | WaveModel["guided"] | CircuitModel["guided"]) => [
      `${title}: ${t.prompt}`, `STATE: ${JSON.stringify(t.state)}`,
      ...t.choices.map((c, i) => `${i + 1}. ${c.label}${i === t.correct ? " [correct]" : ` — ${c.feedback}`}`),
      ...t.hints.map(h => `HINT: ${h}`), `RIGHT: ${t.right}`,
    ];
    lines.push(`CONSTRUCT: ${m.construct}`, "MODEL:", ...m.beats.flatMap(b => [`${b.id}: ${b.caption}`, ...(b.why ? [`WHY: ${b.why}`] : []), `STATE: ${JSON.stringify(b.state)}`]),
      ...taskLines("GUIDED", m.guided), `MISCONCEPTION: ${m.misconception.prompt}`, `CLAIM: ${JSON.stringify(m.misconception.claim)}; holds=${m.misconception.claimHolds}`,
      `STATE: ${JSON.stringify(m.misconception.state)}`, `YES: ${m.misconception.feedbackYes}`, `NO: ${m.misconception.feedbackNo}`,
      "RETEACH:", ...m.misconception.reteach.flatMap(b => [b.caption, ...(b.why ? [`WHY: ${b.why}`] : []), `STATE: ${JSON.stringify(b.state)}`]), ...taskLines("FRESH", m.misconception.fresh));
    return lines.join("\n");
  }).join("\n\n") + "\n";
}
