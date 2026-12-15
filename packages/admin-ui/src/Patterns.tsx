"use client";

import { Children, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import type { DashboardPanelTone, DashboardValue } from "@aivo/admin-contracts/dashboard";
import type { StateLabels, ValueFormatter } from "./types";
import { readable, valueText } from "./values";
import "./shared.css";
import "./Patterns.css";

const symbols = {
  ok: "M4 12l5 5L20 6",
  warn: "M12 3 2 21h20L12 3Zm0 7v4m0 3v.1",
  danger: "M8 2h8l6 6v8l-6 6H8l-6-6V8ZM9 9l6 6m0-6-6 6",
  neutral: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 8v.1m0 4v4",
  calendar: "M3 6h18v15H3ZM7 3v6m10-6v6M3 12h18",
  filter: "M3 6h18M6 12h12m-9 6h6",
  down: "m6 9 6 6 6-6",
};

function SymbolIcon({ name }: { name: keyof typeof symbols }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={symbols[name]} />
    </svg>
  );
}

export interface StatusPillProps {
  label: string;
  tone: DashboardPanelTone;
}

export function StatusPill({ label, tone }: StatusPillProps) {
  return (
    <span className="adu-base adu-status-pill" data-tone={tone}>
      <SymbolIcon name={tone} />
      {label}
    </span>
  );
}

export interface CountTilesProps {
  label: string;
  items: readonly { id: string; label: string; count: DashboardValue; tone?: DashboardPanelTone }[];
  allId: string;
  selected: string;
  onSelect: (id: string) => void;
  format: ValueFormatter;
  states: StateLabels;
  announcement?: string;
  retry?: ReactNode;
}

/** The host owns the URL, the filtered rows and their announcement. */
export function CountTiles({
  label,
  items,
  allId,
  selected,
  onSelect,
  format,
  states,
  announcement,
  retry,
}: CountTilesProps) {
  return (
    <div className="adu-base adu-controls adu-counts">
      <div role="group" aria-label={label} className="adu-tiles">
        {items.map(({ id, label: name, count, tone }) => {
          const active = selected === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              className="adu-tile"
              onClick={() => onSelect(active ? allId : id)}
            >
              <span className="adu-tile-icon" data-tone={tone}>
                <SymbolIcon name={tone ?? "calendar"} />
              </span>
              <span>{name}</span>
              {active && <SymbolIcon name="ok" />}
              <strong data-number={readable(count) && count.state === "ok"}>
                {valueText(count, format, states)}
              </strong>
            </button>
          );
        })}
      </div>
      <span className="adu-sr" role="status" aria-atomic="true">
        {announcement}
      </span>
      {items.some(({ count }) => count.state === "unavailable") && retry}
    </div>
  );
}

export interface TableHeaderProps {
  title: string;
  search?: ReactNode;
  filter?: { label: string; controls: string; expanded: boolean; onToggle: () => void };
  seeAll?: ReactNode;
}

export function TableHeader({ title, search, filter, seeAll }: TableHeaderProps) {
  return (
    <div className="adu-base adu-controls adu-table-header">
      <h2>{title}</h2>
      <div className="adu-table-tools">
        {search}
        {filter && (
          <button
            type="button"
            aria-expanded={filter.expanded}
            aria-controls={filter.controls}
            onClick={filter.onToggle}
          >
            <SymbolIcon name="filter" />
            {filter.label}
          </button>
        )}
        {seeAll}
      </div>
    </div>
  );
}

export interface TabsProps {
  label: string;
  items: readonly { id: string; label: string; panel: ReactNode }[];
  selected: string;
  onSelect: (id: string) => void;
}

/** Manual activation keeps arrow navigation from triggering a route change. */
export function Tabs({ label, items, selected, onSelect }: TabsProps) {
  const prefix = useId();
  const active = items.find((item) => item.id === selected) ?? items[0];
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const tab = event.currentTarget;
    const rtl =
      tab.closest("[dir]")?.getAttribute("dir") === "rtl" || getComputedStyle(tab).direction === "rtl";
    const step = rtl ? -1 : 1;
    const next = (
      {
        ArrowLeft: index - step,
        ArrowRight: index + step,
        Home: 0,
        End: items.length - 1,
      } as Record<string, number>
    )[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tabs = tab.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[(next + items.length) % items.length]?.focus();
  }
  return (
    <div className="adu-base adu-tabs">
      <div className="adu-controls" role="tablist" aria-label={label}>
        {items.map((item, index) => (
          <button
            key={item.id}
            id={`${prefix}-tab-${index}`}
            type="button"
            role="tab"
            aria-selected={item === active}
            tabIndex={item === active ? 0 : -1}
            aria-controls={`${prefix}-panel-${index}`}
            onKeyDown={(event) => navigate(event, index)}
            onClick={() => onSelect(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${prefix}-panel-${index}`}
          aria-labelledby={`${prefix}-tab-${index}`}
          hidden={item !== active}
          tabIndex={0}
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}

export interface BoardProps {
  title: string;
  stages: readonly { id: string; label: string; count: string; cards: readonly ReactNode[] }[];
  empty: string;
  announcement?: string;
}

export function Board({ title, stages, empty, announcement }: BoardProps) {
  const prefix = useId();
  return (
    <section className="adu-base adu-board" aria-labelledby={prefix}>
      <h2 id={prefix}>{title}</h2>
      <div className="adu-board-stages">
        {stages.map(({ id, label, count, cards }, index) => (
          <section key={id} className="adu-stage" aria-labelledby={`${prefix}-stage-${index}`}>
            <details open>
              <summary>
                <h3 id={`${prefix}-stage-${index}`}>
                  {label} <span>{count}</span>
                  <SymbolIcon name="down" />
                </h3>
              </summary>
              {cards.length ? (
                <ul role="list">
                  {Children.map(cards, (card) => (
                    <li>{card}</li>
                  ))}
                </ul>
              ) : (
                <p>{empty}</p>
              )}
            </details>
          </section>
        ))}
      </div>
      <span role="status" className="adu-sr" aria-atomic="true">
        {announcement}
      </span>
    </section>
  );
}

export interface BoardCardProps {
  title: string;
  status?: ReactNode;
  children?: ReactNode;
  move?: {
    label: string;
    accessibleLabel: string;
    /** The operator's allowed transitions, excluding the current stage. */
    destinations: readonly { id: string; label: string }[];
    onMove: (stageId: string) => void;
  };
}

function MoveMenu({
  label,
  accessibleLabel,
  destinations,
  onMove,
}: NonNullable<BoardCardProps["move"]>) {
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) menu.current?.querySelector("button")?.focus();
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close();
      return;
    }
    const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
    const index = buttons.findIndex((button) => button === event.target);
    const next = (
      {
        ArrowDown: index + 1,
        ArrowUp: index - 1,
        Home: 0,
        End: buttons.length - 1,
      } as Record<string, number>
    )[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length]?.focus();
  }
  return (
    <div
      className="adu-controls adu-move"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={accessibleLabel}
        aria-controls={menuId}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {label}
        <SymbolIcon name="down" />
      </button>
      <div
        ref={menu}
        id={menuId}
        role="menu"
        hidden={!open}
        aria-label={accessibleLabel}
        onKeyDown={navigate}
      >
        {destinations.map((stage) => (
          <button
            key={stage.id}
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              close();
              onMove(stage.id);
            }}
          >
            {stage.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BoardCard({ title, status, children, move }: BoardCardProps) {
  return (
    <article className="adu-base adu-board-card">
      <h4>{title}</h4>
      {status}
      {children}
      {move && move.destinations.length > 0 && <MoveMenu {...move} />}
    </article>
  );
}
