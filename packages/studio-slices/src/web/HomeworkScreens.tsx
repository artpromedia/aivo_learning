import { BrandProvided, ScreenBrand } from './AivoBrand';
import * as React from 'react';
import {
  allowedHomeworkPreview,
  type HomeworkMedia,
  type HomeworkScreenProps,
  type HWPoint,
} from '../core/homework';
import { useHomework, type HomeworkPanelProps } from '../core/useHomework';
import './Homework.css';

function Picture({ media }: { media?: HomeworkMedia }) {
  if (!media) return null;
  return allowedHomeworkPreview(media.previewUri) ? (
    <img className="hw-photo" alt={media.label} src={media.previewUri} />
  ) : (
    <p className="hw-note">{media.label}</p>
  );
}
function Ink({
  lines,
  commit,
}: {
  lines: HWPoint[][];
  commit: (pts: HWPoint[]) => void;
}) {
  const pending = React.useRef<HWPoint[] | null>(null);
  const active = React.useRef<number | null>(null);
  const [path, setPath] = React.useState<HWPoint[]>([]);
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fit = (n: number) => Math.max(0, Math.min(1, n));
    return {
      x: fit((e.clientX - r.left) / Math.max(1, r.width)),
      y: fit((e.clientY - r.top) / Math.max(1, r.height)),
    };
  };
  const finish = (e: React.PointerEvent<SVGSVGElement>) => {
    if (active.current !== e.pointerId) return;
    const stroke = pending.current;
    pending.current = null;
    active.current = null;
    setPath([]);
    if (stroke) commit(stroke);
  };
  return (
    <svg
      viewBox="0 0 500 140"
      preserveAspectRatio="none"
      role="img"
      aria-label="Optional drawing pad. You may describe the same step in the text field."
      className="hw-pad"
      onPointerDown={(e) => {
        if (active.current !== null) return;
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        pending.current = [point(e)];
        setPath(pending.current);
      }}
      onPointerMove={(e) => {
        if (active.current === e.pointerId && pending.current) {
          pending.current = [...pending.current, point(e)];
          setPath(pending.current);
        }
      }}
      onPointerUp={finish}
      onPointerCancel={() => {
        pending.current = null;
        active.current = null;
        setPath([]);
      }}
    >
      {[...lines, path].map((line, i) =>
        line.length === 1 ? (
          <circle
            key={i}
            cx={line[0].x * 500}
            cy={line[0].y * 140}
            r="1.5"
            fill="#6044ad"
          />
        ) : (
          <polyline
            key={i}
            fill="none"
            stroke="#6044ad"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={line.map((p) => p.x * 500 + ',' + p.y * 140).join(' ')}
          />
        ),
      )}
    </svg>
  );
}
export function HomeworkIntakeScreen({
  controller: c,
  view: { session: s, busy, status },
}: HomeworkPanelProps) {
  const label = React.useId();
  return (
    <>
      <ScreenBrand />
      <div className="hw-grid">
        <section className="hw-card">
          <h2>Bring one question</h2>
          <label htmlFor={label}>Question to confirm</label>
          <textarea
            id={label}
            value={s.draft}
            onChange={(e) => c.writeQuestion(e.target.value)}
            placeholder="Type the assignment, or correct its transcription."
          />
          <div className="hw-actions">
            {c.ports.capturePhoto && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void c.photo('assignment')}
              >
                Add an assignment photo
              </button>
            )}
            <button
              type="button"
              className="hw-main"
              disabled={busy}
              onClick={() => void c.confirm()}
            >
              This is my question
            </button>
          </div>
          <p role="status" className="hw-note">
            {busy ? 'Preparing question…' : status}
          </p>
        </section>
        <aside className="hw-card">
          <h2>Original for comparison</h2>
          <Picture media={s.source.photo} />
          <blockquote>
            {s.source.original ||
              'The original wording will stay here once you confirm.'}
          </blockquote>
        </aside>
      </div>
    </>
  );
}
export function HomeworkWorkbenchScreen({
  controller: c,
  view: { session: s, busy, cue, status },
}: HomeworkPanelProps) {
  const step = c.selectedStep,
    [ask, setAsk] = React.useState(''),
    label = React.useId();
  const last = step.prior;
  React.useEffect(() => setAsk(''), [step.id]);
  if (s.phase !== 'work' || !s.confirmed) return null;
  return (
    <>
      <ScreenBrand />
      <div className="hw-grid">
        <section className="hw-card">
          <h2>My work</h2>
          <blockquote>{s.confirmed?.text}</blockquote>
          <div
            className="hw-actions"
            role="group"
            aria-label="Select a work step"
          >
            {s.steps.map((st, i) => (
              <button
                type="button"
                aria-pressed={st.id === s.selected}
                key={st.id}
                onClick={() => c.select(st.id)}
              >
                Step {i + 1}
              </button>
            ))}
          </div>
          <label htmlFor={label}>Show what you tried in your own way</label>
          <textarea
            id={label}
            value={step.text}
            onChange={(e) => c.writeStep(e.target.value)}
          />
          {last && last.revision !== step.revision && (
            <details>
              <summary>Earlier checked work</summary>
              <p>
                {last.text || 'Non-text work'} · {last.ink.length} drawn marks
              </p>
              <Picture media={last.photo} />
            </details>
          )}
          <details key={step.id}>
            <summary>Draw or attach work</summary>
            <Ink lines={step.ink} commit={c.addStroke} />
            <div className="hw-actions">
              <button
                type="button"
                disabled={!step.ink.length}
                onClick={c.undoStroke}
              >
                Undo last mark
              </button>
              {c.ports.capturePhoto && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void c.photo('work')}
                >
                  Add a work photo
                </button>
              )}
            </div>
            <Picture media={step.photo} />
            <p className="hw-note">
              You can describe a mark in the step field.
            </p>
          </details>
          <div className="hw-actions">
            <button
              type="button"
              className="hw-main"
              disabled={busy}
              onClick={() => void c.coach('check')}
            >
              Check this step
            </button>
            <button type="button" onClick={c.addStep}>
              Add a step
            </button>
            <button type="button" onClick={c.editQuestion}>
              Edit question
            </button>
          </div>
          <p role="status" className="hw-note">
            {busy ? 'Working…' : status}
          </p>
        </section>
        <aside className="hw-card hw-coach">
          <h2>Your coach</h2>
          <p aria-live="polite" className="hw-cue">
            {cue}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void c.coach('hint')}
          >
            Give me a hint
          </button>
          {s.hintLevel > 0 && (
            <span className="hw-note"> Hint {s.hintLevel} of 3</span>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void c.coach('ask', ask);
              setAsk('');
            }}
          >
            <label htmlFor={label + '-ask'}>Ask about your step</label>
            <input
              id={label + '-ask'}
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              maxLength={320}
            />
            <button type="submit" disabled={busy || !ask.trim()}>
              Ask
            </button>
          </form>
        </aside>
      </div>
    </>
  );
}
export function HomeworkScreen(props: HomeworkScreenProps = {}) {
  const panel = useHomework(props),
    title = React.useRef<HTMLHeadingElement>(null),
    last = React.useRef(panel.view.session.phase);
  React.useEffect(() => {
    if (last.current !== panel.view.session.phase) {
      title.current?.focus();
      last.current = panel.view.session.phase;
    }
  }, [panel.view.session.phase]);
  return (
    <main className="aivo-homework">
      <ScreenBrand />
      <header>
        <p className="hw-note">
          {props.ports?.requestCue
            ? 'Connected homework helper'
            : 'Interactive preview · local coaching cues'}
        </p>
        <h1 ref={title} tabIndex={-1}>
          Homework helper
        </h1>
      </header>
      <BrandProvided>
        {panel.view.session.phase === 'intake' ? (
          <HomeworkIntakeScreen {...panel} />
        ) : (
          <HomeworkWorkbenchScreen
            key={panel.view.session.confirmed?.itemId}
            {...panel}
          />
        )}
      </BrandProvided>
    </main>
  );
}
