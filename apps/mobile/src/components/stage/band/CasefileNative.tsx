import * as React from "react";
import {
  Button,
  Label,
  Questions,
  Surface,
  useP7,
  type P7NativeProps,
} from "./p7NativeUi";
export function CasefileNative(p: P7NativeProps) {
  const ui = useP7(p),
    [assigned, setAssigned] = React.useState<Record<string, string | number>>(
      {},
    ),
    [card, setCard] = React.useState(0),
    a = p.scene.bandActivity;
  if (a?.kind !== "casefile") return null;
  const chunk = p.register === "prek2" || p.level === "SUPPORTED";
  return (
    <Surface p={p} {...ui}>
      {(chunk ? a.cards.slice(card, card + 1) : a.cards).map((c) => (
        <React.Fragment key={c.id}>
          <Label>{c.title}</Label>
          <Label>{c.body}</Label>
          {c.author && <Label>{ui.t("author", { value: c.author })}</Label>}
          {c.sourceDate && (
            <Label>{ui.t("sourceDate", { value: c.sourceDate })}</Label>
          )}
          {c.origin && <Label>{c.origin}</Label>}
          {p.readAloud && (
            <Button
              p={p}
              label={ui.t("hear")}
              onPress={() => p.readAloud?.(c.body)}
            />
          )}
        </React.Fragment>
      ))}
      {chunk && a.cards.length > 1 && (
        <>
          <Button
            p={p}
            label={ui.t("previousSource")}
            disabled={!card}
            onPress={() => setCard(card - 1)}
          />
          <Button
            p={p}
            label={ui.t("nextSource")}
            disabled={card === a.cards.length - 1}
            onPress={() => setCard(card + 1)}
          />
        </>
      )}
      <Questions
        p={p}
        questions={a.questions}
        assigned={assigned}
        setAssigned={setAssigned}
        choices={() => a.cards.map((c) => ({ id: c.id, label: c.title }))}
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
