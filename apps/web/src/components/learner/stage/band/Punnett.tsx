"use client";

import * as React from "react";
import type { SceneBandActivity } from "@aivo/content-pack/client";
import { punnettCells } from "@aivo/content-pack/client";
import { P4ActivityWorkbench, type P4ActivityWorkbenchProps } from "./P4ActivityWorkbench";
import { P4Panel, P4Select, type P4ModelProps } from "./P4ModelKit";

type Activity = Extract<SceneBandActivity, { kind: "punnett" }>;
type Props = Omit<P4ActivityWorkbenchProps, "activity" | "kind" | "derive" | "children">;

function PunnettModel({ activity, config, setField, register, locked, translate }: P4ModelProps<Activity>) {
  const cells = Array.isArray(config.cells) ? config.cells as string[] : [];
  const genotypes = [...new Set(activity.parentA.flatMap((a) => activity.parentB.flatMap((b) => [a + b, b + a])))]
    .map((value) => ({ value, label: value }));
  return (
    <P4Panel register={register} label={translate("common.punnettGrid")}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "var(--register-" + register + "-gap)" }}>
        <span />
        {activity.parentA.map((allele, index) => <strong key={index} style={{ alignSelf: "center", textAlign: "center" }}>{translate("common.parentA")} {allele}</strong>)}
        {activity.parentB.map((rowAllele, row) => (
          <React.Fragment key={row}>
            <strong style={{ alignSelf: "center" }}>{translate("common.parentB")} {rowAllele}</strong>
            {activity.parentA.map((_, column) => {
              const index = row * 2 + column;
              return (
                <P4Select
                  key={index}
                  id={`punnett-cell-${index}`}
                  label={translate("common.cell", { number: index + 1 })}
                  value={cells[index] ?? genotypes[0]?.value ?? ""}
                  choices={genotypes}
                  register={register}
                  locked={locked}
                  onChange={(value) => setField("cells", cells.map((cell, cellIndex) => cellIndex === index ? value : cell))}
                />
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </P4Panel>
  );
}

export function Punnett(props: Props) {
  const activity = props.scene.bandActivity?.kind === "punnett" ? props.scene.bandActivity : null;
  if (!activity) return null;
  return (
    <P4ActivityWorkbench {...props} activity={activity} kind="punnett" derive={(model, config) => punnettCells(model as Activity, config)}>
      {(model) => <PunnettModel {...model} activity={activity} />}
    </P4ActivityWorkbench>
  );
}
