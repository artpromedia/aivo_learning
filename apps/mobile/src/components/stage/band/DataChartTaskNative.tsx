import * as React from "react";
import { DataTableChartNative } from "../kit/DataTableChartNative";
import {
  Button,
  Label,
  Questions,
  Surface,
  patterns,
  useP7,
  type P7NativeProps,
} from "./p7NativeUi";
export function DataChartTaskNative(p: P7NativeProps) {
  const ui = useP7(p),
    [assigned, setAssigned] = React.useState<Record<string, string | number>>(
      {},
    ),
    a = p.scene.bandActivity;
  if (a?.kind !== "datachart") return null;
  return (
    <Surface p={p} {...ui}>
      <Label>
        {a.xLabel} · {a.yLabel} {a.unit}
      </Label>
      {a.series.map((s) => (
        <React.Fragment key={s.id}>
          <Label>
            {patterns[s.pattern]} {s.label}
          </Label>
          {a.chart === "bar" && s.points.every((v) => v >= 0) ? (
            <DataTableChartNative
              register={p.register}
              rows={a.categories.map((label, i) => ({
                label,
                value: s.points[i],
              }))}
            />
          ) : (
            a.categories.map((c, i) => (
              <Label key={c}>
                {patterns[s.pattern]} {c}: {s.points[i]} {a.unit}
              </Label>
            ))
          )}
        </React.Fragment>
      ))}
      <Questions
        p={p}
        questions={a.questions}
        assigned={assigned}
        setAssigned={setAssigned}
        choices={() =>
          a.categories.map((label, i) => ({ id: String(i), label, value: i }))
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
