'use client';

import { ScreenBrand } from './AivoBrand';
import * as React from 'react';
import {
  artifactText,
  comparisons,
  dayLabel,
  dayText,
  FIELD_NOTE_LIMIT,
  FIELD_SCOPE,
  FIELD_TITLE,
  hints,
  readings,
  revisionMade,
  saveText,
  todayState,
} from '../core/fieldNotes';
import type {
  FieldNotesScreenProps,
  FieldNotesController,
  SharedFieldProps,
  TodayScreenProps,
  SaveState,
} from '../core/fieldNotes';
import './FieldNotes.css';

const heroImage = '/aivo-studios/schoolyard.webp';
function Banner({ today = false }: { today?: boolean }) {
  return (
    <div className={'fn-banner' + (today ? ' fn-today-banner' : '')}>
      <img src={heroImage} alt="" />
      <div className="fn-banner-copy">
        <p>{FIELD_SCOPE}</p>
        {today ? <h2>{FIELD_TITLE}</h2> : <h1>{FIELD_TITLE}</h1>}
      </div>
    </div>
  );
}
function Nav({
  onExit,
  onHomework,
  onToday,
}: { onToday?: () => void } & Pick<SharedFieldProps, 'onExit' | 'onHomework'>) {
  return (
    <nav className="fn-nav" aria-label="Learner activities">
      {onToday && <button onClick={onToday}>Today</button>}
      {onHomework && <button onClick={onHomework}>Homework helper</button>}
      {onExit && <button onClick={onExit}>All learning studios</button>}
    </nav>
  );
}
function SaveStatus({
  session,
  status,
}: {
  session: FieldNotesController;
  status: SaveState;
}) {
  return (
    <div className="fn-save">
      <span role="status">{saveText[status]}</span>
      {(status === 'save-error' || status === 'load-error') && (
        <button onClick={session.retry}>Try again</button>
      )}
    </div>
  );
}
export function TodayScreen({
  session,
  onOpenLesson,
  onHomework,
  onExit,
}: TodayScreenProps) {
  const { draft: d, status } = React.useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const title = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    title.current?.focus();
  }, [session]);
  const t = todayState(d),
    busy = status === 'loading' || status === 'load-error';
  return (
    <section className="fn-page" aria-label="Today">
      <ScreenBrand />
      <Nav onHomework={onHomework} onExit={onExit} />
      <h1 ref={title} tabIndex={-1}>
        Today
      </h1>
      <article className="fn-today-card">
        <Banner today />
        <div className="fn-today-content">
          {busy ? (
            <SaveStatus session={session} status={status} />
          ) : (
            <>
              <p>{t.prompt}</p>
              <button className="fn-primary" onClick={onOpenLesson}>
                {t.action}
              </button>
              <div className="fn-recap">
                <h3>{t.title}</h3>
                <p>
                  {d.days.length
                    ? 'Marked: ' + dayText(d.days) + '.'
                    : 'Mark the readings that support your thinking.'}
                </p>
                {d.note && <p className="fn-draft">{d.note}</p>}
                {d.hints > 0 && (
                  <p>You opened a hint during the investigation.</p>
                )}
                {status === 'saving' || status === 'save-error' ? (
                  <SaveStatus status={status} session={session} />
                ) : null}
              </div>
            </>
          )}
        </div>
      </article>
      <p className="fn-footnote">Local practice investigation.</p>
    </section>
  );
}
export function FieldNotesScreen({
  session,
  onToday,
  onExit,
  onHomework,
}: FieldNotesScreenProps) {
  const { draft: d, status } = React.useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const send = session.dispatch,
    id = React.useId();
  const heading = React.useRef<HTMLDivElement>(null),
    note = React.useRef<HTMLTextAreaElement>(null);
  const builder = React.useRef<HTMLButtonElement>(null),
    thursday = React.useRef<HTMLFieldSetElement>(null);
  const complete = d.phase === 'complete',
    fresh = d.phase === 'transfer' || complete;
  const blocked = status === 'loading' || status === 'load-error';
  const chart = React.useRef<HTMLElement>(null),
    lastPhase = React.useRef(d.phase);
  React.useEffect(() => {
    if (blocked) return;
    const saved = session.getSnapshot().draft;
    if (saved.phase === 'transfer') thursday.current?.focus();
    else if (saved.phase === 'explain') note.current?.focus();
    else if (saved.phase === 'evidence' && saved.days.length)
      chart.current
        ?.querySelector<HTMLButtonElement>(
          '[data-field-day][aria-pressed=true]',
        )
        ?.focus();
    else heading.current?.focus();
  }, [session, blocked]);
  React.useEffect(() => {
    if (d.phase === 'transfer' && lastPhase.current === 'explain')
      thursday.current?.focus();
    lastPhase.current = d.phase;
  }, [d.phase]);
  function check() {
    const phase = d.phase;
    send({ type: 'check' });
    if (phase === 'explain') {
      const next = session.getSnapshot().draft;
      if (next.phase === 'explain' && !next.note.trim()) note.current?.focus();
      else if (next.phase === 'explain') builder.current?.focus();
    }
  }
  if (status === 'loading' || status === 'load-error')
    return (
      <section className="fn-page">
        <ScreenBrand />
        <Nav onToday={onToday} onExit={onExit} onHomework={onHomework} />
        <SaveStatus session={session} status={status} />
      </section>
    );
  return (
    <section className="fn-page" aria-label="Schoolyard field investigation">
      <ScreenBrand />
      <Nav onToday={onToday} onExit={onExit} onHomework={onHomework} />
      <div ref={heading} tabIndex={-1}>
        <Banner />
      </div>
      <div className="fn-grid">
        <section ref={chart} className="fn-card fn-data">
          <h2>Schoolyard temperatures</h2>
          <p>Mark two days when the shade was cooler than the sun.</p>
          <div className="fn-switchrow">
            <div className="fn-legend">
              <span>
                <i className="fn-shade" />
                Shade
              </span>
              <span>
                <i className="fn-sun" />
                Sun
              </span>
            </div>
            <div className="fn-switch" role="group" aria-label="Data display">
              {(['graph', 'table'] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={d.view === v}
                  onClick={() => send({ type: 'view', view: v })}
                >
                  {v === 'graph' ? 'Graph' : 'Table'}
                </button>
              ))}
            </div>
          </div>
          {d.view === 'table' ? (
            <table className="fn-table">
              <caption>Schoolyard temperatures in degrees Celsius</caption>
              <thead>
                <tr>
                  <th scope="col">Mark a day</th>
                  <th scope="col">Shade</th>
                  <th scope="col">Sun</th>
                </tr>
              </thead>
              <tbody>
                {readings.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <button
                        data-field-day={r.id}
                        aria-label={dayLabel(r)}
                        aria-pressed={d.days.includes(r.id)}
                        onClick={() => send({ type: 'day', day: r.id })}
                      >
                        <span aria-hidden="true">
                          {d.days.includes(r.id) ? '☑' : '☐'}
                        </span>{' '}
                        {r.name}
                      </button>
                    </th>
                    <td>{r.shade}°C</td>
                    <td>{r.sun}°C</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="fn-chart">
              <p>Temperature (°C)</p>
              <div className="fn-plot">
                <div className="fn-axis" aria-hidden="true">
                  {[30, 20, 10, 0].map((n) => (
                    <span key={n}>{n}</span>
                  ))}
                </div>
                <div
                  className="fn-dates"
                  role="group"
                  aria-label="Mark days on the graph"
                >
                  {readings.map((r) => (
                    <button
                      data-field-day={r.id}
                      className="fn-day"
                      key={r.id}
                      aria-label={dayLabel(r)}
                      aria-pressed={d.days.includes(r.id)}
                      onClick={() => send({ type: 'day', day: r.id })}
                    >
                      <span className="fn-bars" aria-hidden="true">
                        <span
                          className="fn-shade"
                          style={{ height: (r.shade / 30) * 100 + '%' }}
                        >
                          <b>{r.shade}°</b>
                        </span>
                        <span
                          className="fn-sun"
                          style={{ height: (r.sun / 30) * 100 + '%' }}
                        >
                          <b>{r.sun}°</b>
                        </span>
                      </span>
                      <span className="fn-day-label" aria-hidden="true">
                        {d.days.includes(r.id) ? '☑' : '☐'} {r.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <div className="fn-actions">
            <button onClick={() => send({ type: 'hint' })}>
              {!d.hints
                ? 'Give me a hint'
                : d.hints < hints.length
                  ? 'Give me another hint'
                  : 'Read the hint again'}
            </button>
            <button
              disabled={!d.undo.length}
              onClick={() => send({ type: 'undo' })}
            >
              Undo mark
            </button>
          </div>
          <p role="status" className={d.hints ? 'fn-cue' : ''}>
            {d.hints ? hints[d.hints - 1] : ''}
          </p>
        </section>
        <section className="fn-card fn-notebook">
          <h2>My field notes</h2>
          <div className="fn-note-body">
            <h3>My evidence</h3>
            <div className="fn-chips" aria-live="polite">
              {d.days.length
                ? readings
                    .filter((r) => d.days.includes(r.id))
                    .map((r) => <span key={r.id}>{r.name}</span>)
                : 'No days marked yet.'}
            </div>
            <label htmlFor={id + '-note'}>What did you notice?</label>
            <textarea
              id={id + '-note'}
              ref={note}
              value={d.note}
              maxLength={FIELD_NOTE_LIMIT}
              placeholder="I noticed that…"
              onChange={(e) => send({ type: 'note', text: e.target.value })}
            />
            <button
              ref={builder}
              className="fn-link"
              aria-expanded={d.builder}
              aria-controls={id + '-builder'}
              onClick={() => send({ type: 'builder' })}
            >
              {d.builder
                ? 'Close sentence choices'
                : 'Build a sentence with choices'}
            </button>
            <fieldset id={id + '-builder'} hidden={!d.builder}>
              <legend>On the days I marked, the shade was…</legend>
              {comparisons.map((c) => (
                <label key={c.id}>
                  <input
                    type="radio"
                    name={id + '-relation'}
                    checked={d.relation === c.id}
                    onChange={() => send({ type: 'relation', choice: c.id })}
                  />
                  {c.label}.
                </label>
              ))}
            </fieldset>
            {!fresh && (
              <button className="fn-primary" onClick={check}>
                {d.phase === 'explain'
                  ? 'Try a new reading'
                  : 'Check my evidence'}
              </button>
            )}
            <p className={d.feedback ? 'fn-cue' : ''} role="status">
              {d.feedback}
            </p>
            {revisionMade(d) && d.before && (
              <div className="fn-history">
                <h3>Before and after</h3>
                <p>
                  <b>First check</b> {artifactText(d.before)}
                </p>
                <p>
                  <b>Now</b> {artifactText(d)}
                </p>
              </div>
            )}
            {fresh && (
              <div className="fn-transfer">
                <fieldset ref={thursday} tabIndex={-1}>
                  <legend>A new day at the schoolyard</legend>
                  <p>
                    Thursday · Shade <b>20°C</b> · Sun <b>20°C</b>
                  </p>
                  <p>What do these readings show?</p>
                  {comparisons.map((c) => (
                    <label key={c.id}>
                      <input
                        type="radio"
                        name={id + '-transfer'}
                        disabled={complete}
                        checked={d.transferChoice === c.id}
                        onChange={() =>
                          send({ type: 'transferChoice', choice: c.id })
                        }
                      />
                      {c.id === 'equal'
                        ? 'The temperatures were the same.'
                        : 'The shade was ' + c.id + '.'}
                    </label>
                  ))}
                </fieldset>
                <label htmlFor={id + '-diff'}>
                  How many degrees apart were they?
                </label>
                <input
                  className="fn-difference"
                  id={id + '-diff'}
                  inputMode="decimal"
                  maxLength={8}
                  disabled={complete}
                  value={d.difference}
                  onChange={(e) =>
                    send({ type: 'difference', text: e.target.value })
                  }
                />{' '}
                °C
                {!complete && (
                  <button
                    className="fn-primary"
                    onClick={() => send({ type: 'checkTransfer' })}
                  >
                    Check the new reading
                  </button>
                )}
                <p role="status">{d.transferFeedback}</p>
              </div>
            )}
            <SaveStatus session={session} status={status} />
          </div>
        </section>
      </div>
      <div className="fn-bottom">
        <p>Local practice investigation.</p>
        <button onClick={onToday}>
          {complete ? 'Return to Today' : 'Take a break'}
        </button>
      </div>
    </section>
  );
}
