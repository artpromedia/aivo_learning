"use client";
import * as React from "react";
import { Button, Questions, Surface, useP7, type P7Props } from "./p7Shared";

export function Casefile(props: P7Props) {
  const ui = useP7(props);
  const [assigned, setAssigned] = React.useState<Record<string, string | number>>({});
  const [card, setCard] = React.useState(0);
  const a = props.scene.bandActivity;
  if (a?.kind !== "casefile") return null;
  const chunk = props.register === "prek2" || props.level === "SUPPORTED";
  return <Surface props={props} status={ui.status} tried={ui.tried}>
    {(chunk ? a.cards.slice(card, card + 1) : a.cards).map(c => <article key={c.id} className="rounded-lg border border-border-default p-3"><h3>{c.title}</h3><p>{c.body}</p>{c.author && <p>{ui.t("author", { value: c.author })}</p>}{c.sourceDate && <p>{ui.t("sourceDate", { value: c.sourceDate })}</p>}{c.origin && <p>{c.origin}</p>}{props.readAloud && <Button register={props.register} onClick={() => props.readAloud?.(c.body)}>{ui.t("hear")}</Button>}</article>)}
    {chunk && a.cards.length > 1 && <div className="flex gap-2"><Button register={props.register} disabled={card === 0} onClick={() => setCard(card - 1)}>{ui.t("previousSource")}</Button><Button register={props.register} disabled={card === a.cards.length - 1} onClick={() => setCard(card + 1)}>{ui.t("nextSource")}</Button></div>}
    <Questions props={props} questions={a.questions} assigned={assigned} setAssigned={setAssigned} choices={() => a.cards.map(c => ({ id: c.id, label: c.title }))} />
    <Button className="p7-primary" register={props.register} disabled={a.questions.some(q => assigned[q.id] === undefined || assigned[q.id] === "")} onClick={() => void ui.submit({ assigned })}>{ui.t("check")}</Button>
  </Surface>;
}
