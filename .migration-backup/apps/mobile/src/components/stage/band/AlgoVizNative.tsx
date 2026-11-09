import * as React from "react";
import { algorithmTrace } from "@aivo/content-pack/scene-client";
import { PreviewNative } from "./p7PreviewNative";
import {
  Button,
  Label,
  Questions,
  Surface,
  useP7,
  type P7NativeProps,
} from "./p7NativeUi";
export function AlgoVizNative(p: P7NativeProps) {
  const ui = useP7(p),
    [assigned, setAssigned] = React.useState<Record<string, string | number>>(
      {},
    ),
    a = p.scene.bandActivity;
  if (a?.kind !== "algoviz") return null;
  return (
    <Surface p={p} {...ui}>
      <PreviewNative
        p={p}
        frames={algorithmTrace(a).map((f, i) => (
          <React.Fragment key={i}>
            {f.array.map((v, j) => (
              <Label key={j}>
                {j}: {v}{" "}
                {f.compare?.includes(j) ? `◇ ${ui.t("comparing")}` : ""}{" "}
                {f.swap?.includes(j) ? `↔ ${ui.t("swapping")}` : ""}{" "}
                {f.found === j ? ui.t("found") : ""}
              </Label>
            ))}
            {f.mid !== undefined && (
              <Label>{ui.t("midpoint", { value: f.mid })}</Label>
            )}
          </React.Fragment>
        ))}
      />
      <Questions
        p={p}
        questions={a.questions.map((q) => ({
          ...q,
          prompt: ui.t("questionFrame", { value: q.at, prompt: q.prompt }),
        }))}
        assigned={assigned}
        setAssigned={setAssigned}
        choices={(q) =>
          q.type === "pickPair"
            ? a.values.flatMap((_, i) =>
                a.values
                  .slice(i + 1)
                  .map((__, offset) => ({
                    id: `${i},${i + offset + 1}`,
                    label: `${i}, ${i + offset + 1}`,
                  })),
              )
            : a.values.map((v, i) => ({
                id: String(i),
                value: i,
                label: `${i}: ${v}`,
              }))
        }
      />
      <Button
        p={p}
        primary
        label={ui.t("check")}
        disabled={a.questions.some(
          (q) => assigned[q.id] === undefined || assigned[q.id] === "",
        )}
        onPress={() => void ui.submit({ assigned })}
      />
    </Surface>
  );
}
