'use client';

import { ScreenBrand } from './AivoBrand';
import * as React from 'react';
import {
  assignmentContext,
  milestonesForAssignment,
  otherTodayAssignments,
  todayPlanLabels,
} from '../core/todayPlan';
import type {
  TodayPlan,
  TodayPlanAssignment,
  TodayPlanScreenProps,
} from '../core/todayPlan';
import './FieldNotes.css';

function Assignment({
  item,
  plan,
  primary,
  onOpen,
}: {
  item: TodayPlanAssignment;
  plan: TodayPlan;
  primary: boolean;
  onOpen: TodayPlanScreenProps['onOpenAssignment'];
}) {
  const heading = React.useId(),
    blocked = item.status === 'unavailable',
    state = todayPlanLabels[item.status],
    milestones = milestonesForAssignment(plan, item.id);
  const title = primary ? (
    <h2 id={heading}>{item.title}</h2>
  ) : (
    <h3 id={heading}>{item.title}</h3>
  );
  return (
    <article
      className="fn-today-card"
      aria-labelledby={heading}
      style={{ marginTop: primary ? 12 : 8 }}
    >
      {primary && (
        <div className="fn-banner" style={{ minHeight: 125 }}>
          <div className="fn-banner-copy" style={{ maxWidth: '100%' }}>
            <p>{assignmentContext(item)}</p>
            {title}
          </div>
        </div>
      )}
      <div className="fn-today-content">
        {!primary && (
          <>
            <p className="fn-footnote">{assignmentContext(item)}</p>
            {title}
          </>
        )}
        <p>{item.goal}</p>
        <p className="fn-footnote">
          {state.status}
          {item.progress ? ' · ' + item.progress : ''}
        </p>
        {item.workPreview && (
          <div className="fn-recap">
            <strong>Your work</strong>
            <p className="fn-draft">{item.workPreview}</p>
          </div>
        )}
        {!!item.supports?.length && (
          <p style={{ marginTop: 8 }}>
            <strong>Available supports</strong> · {item.supports.join(' · ')}
          </p>
        )}
        {milestones.length > 0 && (
          <div className="fn-history">
            <strong>Revisions you made</strong>
            <ul>
              {milestones.map((m) => (
                <li key={m.receiptId}>{m.text}</li>
              ))}
            </ul>
          </div>
        )}
        {blocked && item.unavailableReason && (
          <p className="fn-cue">{item.unavailableReason}</p>
        )}
        <button
          type="button"
          className={primary ? 'fn-primary' : ''}
          disabled={blocked}
          style={{ marginTop: 10 }}
          aria-label={state.action + ' · ' + item.title}
          onClick={() => onOpen(item)}
        >
          {state.action}
        </button>
      </div>
    </article>
  );
}
export function TodayPlanScreen({
  plan,
  onOpenAssignment,
}: TodayPlanScreenProps) {
  const others = otherTodayAssignments(plan);
  return (
    <section className="fn-page" aria-label="Today's learning plan">
      <ScreenBrand />
      <h1>Today</h1>
      {plan.dayLabel && <p className="fn-footnote">{plan.dayLabel}</p>}
      {plan.primary ? (
        <Assignment
          item={plan.primary}
          plan={plan}
          primary
          onOpen={onOpenAssignment}
        />
      ) : (
        <p role="status" className="fn-cue">
          {plan.emptyMessage || 'No activity is scheduled today.'}
        </p>
      )}
      {others.length > 0 && (
        <section aria-label="Other activities">
          <h2>Other activities</h2>
          {others.map((item) => (
            <Assignment
              key={item.id}
              item={item}
              plan={plan}
              primary={false}
              onOpen={onOpenAssignment}
            />
          ))}
        </section>
      )}
    </section>
  );
}
