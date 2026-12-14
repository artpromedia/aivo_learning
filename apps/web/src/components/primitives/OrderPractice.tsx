"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { ClientStep } from "@aivo/lesson-shell/client";
import { Sequencer } from "@/components/learner/stage/kit/Sequencer";
import styles from "./OrderPractice.module.css";

interface OrderPracticeProps {
  step: ClientStep;
  register: AgeBand | null;
  minTargetPx?: number;
  fallback: React.ReactNode;
  onConfirm?: (response: { order: number[] }) => void;
}

/** Only plain, explicitly designated practice. The caller retains the original
 * renderer for checks, specialized carriers and steps with other stimuli. */
export function OrderPractice({ step, register, minTargetPx, fallback, onConfirm }: OrderPracticeProps) {
  if (
    step.kind !== "order" || step.stage !== "practice" || step.purpose !== "practice" ||
    step.isCheck || step.scene || step.domainTask || step.activity || step.studioTask ||
    step.evidenceForm || step.visual || !step.prompt.trim() || !step.items || step.items.length < 2
  ) return <>{fallback}</>;

  const items = step.items.map((item, index) => ({ id: String(index), label: item.t }));
  const band = register ?? "prek2";
  const floor = Math.max(band === "prek2" ? 72 : 64, minTargetPx ?? 0);
  return (
    <section className={styles.board} style={{ "--order-floor": `${floor}px` } as React.CSSProperties}>
      <h1>{step.prompt}</h1>
      <OrderDraft
        key={JSON.stringify([step.id, step.prompt, items])}
        items={items}
        register={band}
        onConfirm={onConfirm}
      />
    </section>
  );
}

function OrderDraft({ items, register, onConfirm }: {
  items: Array<{ id: string; label: string }>;
  register: AgeBand;
  onConfirm: OrderPracticeProps["onConfirm"];
}) {
  const t = useTranslations("learner.lesson");
  const undo = useTranslations("domain");
  const keep = useTranslations("learnerScaffold");
  const revise = useTranslations("generatedLessonWorkspace");
  const [history, setHistory] = React.useState(() => [items.map((item) => item.id)]);
  const [confirmed, setConfirmed] = React.useState(false);
  const order = history[history.length - 1]!;
  const summary = useTranslations("learningPatterns.stateLabels");

  return (
    <>
      {confirmed ? (
        <div className={styles.review}>
          <h2>{t("stage.myAnswer")}</h2>
          <ol>
            {order.map((id) => <li key={id}><bdi>{items[Number(id)]!.label}</bdi></li>)}
          </ol>
        </div>
      ) : (
        <Sequencer
          register={register}
          items={items}
          order={order}
          onOrderChange={(next) => {
            if (next.some((id, index) => id !== order[index])) {
              setHistory((previous) => [...previous.slice(-29), next]);
            }
          }}
        />
      )}
      <div className={styles.live} role="status" aria-atomic="true">
        {summary("sequence", { value: order.map((id) => items[Number(id)]!.label).join(" · ") })}
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.confirm}
          onClick={() => {
            if (!confirmed) onConfirm?.({ order: order.map(Number) });
            setConfirmed(!confirmed);
          }}
        >
          {confirmed ? revise("revise") : keep("keepAnswer")}
        </button>
        {!confirmed && (
          <button
            type="button"
            disabled={history.length < 2}
            onClick={() => setHistory((previous) => previous.slice(0, -1))}
          >
            {undo("undo")}
          </button>
        )}
      </div>
    </>
  );
}
