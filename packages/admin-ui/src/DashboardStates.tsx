"use client";

import { useId, type ReactNode } from "react";
import type { AdminAttentionSeverity, DashboardValue } from "@aivo/admin-contracts/dashboard";
import type { SourceProps, StateLabels, ValueFormatter } from "./types";
import { valueText } from "./values";
import { SourceLine } from "./SourceLine";
import "./shared.css";
import "./DashboardStates.css";

export interface AttentionItem {
  id: string;
  label: string;
  count: DashboardValue;
  severity: AdminAttentionSeverity;
  retry?: ReactNode;
  renderLink?: (content: ReactNode) => ReactNode;
}

type AttentionResult =
  | { state: "clear"; message: string }
  | { state: "unavailable"; message: string; retry: ReactNode }
  | { state: "items"; items: readonly [AttentionItem, ...AttentionItem[]] };

export interface AttentionStripProps extends SourceProps {
  title: string;
  severityLabels: Record<AdminAttentionSeverity, string>;
  states: StateLabels;
  format: ValueFormatter;
  result: AttentionResult;
}

/** A failed or incomplete source must never be mistaken for an all-clear. */
export function AttentionStrip({
  title,
  severityLabels,
  states,
  format,
  result,
  ...source
}: AttentionStripProps) {
  const id = useId();
  return (
    <section className="adu-base adu-card adu-attention" aria-labelledby={id}>
      <div>
        <h2 id={id}>{title}</h2>
        <SourceLine {...source} />
      </div>
      {result.state === "items" ? (
        <ul>
          {result.items.slice(0, 3).map(({ id: key, label, count, severity, renderLink, retry }) => {
            const body = (
              <>
                <span className="adu-count">
                  <span>{severityLabels[severity]}</span>
                  <bdi>{valueText(count, format, states)}</bdi>
                </span>
                <span>{label}</span>
                {renderLink && (
                  <span className="adu-next" aria-hidden="true">
                    →
                  </span>
                )}
              </>
            );
            return (
              <li key={key} data-severity={severity}>
                {renderLink ? renderLink(body) : <div>{body}</div>}
                {count.state === "unavailable" && retry}
              </li>
            );
          })}
        </ul>
      ) : (
        <div role="status" className="adu-message">
          {result.message}
          {result.state === "unavailable" && result.retry}
        </div>
      )}
    </section>
  );
}

export type DashboardStateProps =
  | { state: "ready"; children: ReactNode }
  | { state: "loading"; message: string }
  | { state: "empty" | "permission_limited" | "not_configured"; message: string; action?: ReactNode }
  | { state: "unavailable"; message: string; retry: ReactNode }
  | ({
      state: "partial" | "stale";
      message: string;
      children: ReactNode;
      retry?: ReactNode;
    } & SourceProps);

/** Terminal states omit prior content from the DOM, including accessible names. */
export function DashboardState(props: DashboardStateProps) {
  if (props.state === "loading")
    return (
      <div className="adu-base adu-state" data-state={props.state}>
        <p role="status">{props.message}</p>
        <div aria-busy="true" aria-label={props.message} role="group" className="adu-skeleton">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <span aria-hidden="true" key={n} />
          ))}
        </div>
      </div>
    );
  const retained = props.state === "partial" || props.state === "stale";
  return (
    <div className="adu-state" data-state={props.state}>
      {props.state !== "ready" && (
        <div className="adu-base adu-card adu-notice">
          <div>
            <p role="status">{props.message}</p>
            {retained && <SourceLine source={props.source} period={props.period} asOf={props.asOf} />}
          </div>
          {"retry" in props && props.retry}
          {"action" in props && props.action}
        </div>
      )}
      {(props.state === "ready" || retained) && props.children}
    </div>
  );
}
