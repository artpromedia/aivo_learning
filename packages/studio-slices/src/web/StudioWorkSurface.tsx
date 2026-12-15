'use client';

import * as React from 'react';
import {
  CommunicationBoard,
  StudioCommunicationContext,
  symbolWork,
  type StudioChoiceProps,
} from './CommunicationBoard';
import type { Point, SurfaceProps, Work } from '../core/types';
import './Studio.css';
import type { ResponseMode } from '../core/servedLesson';
import {
  inkAllowed,
  writingAllowed,
  manipulatingAllowed,
} from '../core/servedPresentation';

const positions = Array.from(
  { length: 24 },
  (_, index) => 'ABCDEF'[index % 6] + String(Math.floor(index / 6) + 1),
);
const clamp = (value: number) => Math.min(1, Math.max(0, value));

function DefaultChoice({ children, ...props }: StudioChoiceProps) {
  return (
    <label className="aivo-choice">
      <input {...props} />
      {children}
    </label>
  );
}

function Mark({ studio, work, onChange }: SurfaceProps) {
  const { Choice = DefaultChoice } = React.useContext(StudioCommunicationContext);
  return (
    <div className="aivo-options">
      {studio.options.map((option) => (
        <Choice
          key={option.id}
          aria-label={option.label}
          type="checkbox"
          checked={work.selected.includes(option.id)}
          onChange={(event) => {
            const selected = event.currentTarget.checked
              ? [...work.selected, option.id]
              : work.selected.filter((id) => id !== option.id);
            onChange({ ...work, selected });
          }}
        >
          {option.label}
        </Choice>
      ))}
    </div>
  );
}

function Order({ studio, work, onChange }: SurfaceProps) {
  const { Button = 'button' } = React.useContext(StudioCommunicationContext);
  const [notice, setNotice] = React.useState('');
  const bankButton = React.useRef(new Map<string, HTMLButtonElement>());
  const rowLabel = React.useRef(new Map<string, HTMLSpanElement>());
  const focusAfterEdit = React.useRef<{ id: string; bank: boolean } | null>(
    null,
  );
  React.useEffect(() => {
    const next = focusAfterEdit.current;
    if (!next) return;
    (next.bank
      ? bankButton.current.get(next.id)
      : rowLabel.current.get(next.id)
    )?.focus();
    focusAfterEdit.current = null;
  }, [work.ordered]);
  function move(index: number, delta: number) {
    const next = [...work.ordered],
      id = next[index];
    next.splice(index, 1);
    next.splice(index + delta, 0, id);
    focusAfterEdit.current = { id, bank: false };
    onChange({ ...work, ordered: next });
    setNotice(`Moved to place ${index + delta + 1}.`);
  }
  return (
    <>
      <p className="aivo-help">Choose a piece to add it to your sequence.</p>
      <div className="aivo-controls">
        {studio.options.map((option) => (
          <Button
            type="button"
            key={option.id}
            ref={(el) => {
              if (el) bankButton.current.set(option.id, el);
              else bankButton.current.delete(option.id);
            }}
            disabled={work.ordered.includes(option.id)}
            onClick={() => {
              focusAfterEdit.current = { id: option.id, bank: false };
              onChange({ ...work, ordered: [...work.ordered, option.id] });
              setNotice(
                `${option.label} added in place ${work.ordered.length + 1}.`,
              );
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {work.ordered.length ? (
        <ol className="aivo-sequence" aria-label="Your sequence">
          {work.ordered.map((id, index) => {
            const label =
              studio.options.find((option) => option.id === id)?.label ?? id;
            return (
              <li key={id}>
                <span
                  tabIndex={-1}
                  ref={(el) => {
                    if (el) rowLabel.current.set(id, el);
                    else rowLabel.current.delete(id);
                  }}
                >
                  {label}
                </span>
                <div className="aivo-controls">
                  <Button
                    type="button"
                    disabled={index === 0}
                    aria-label={`Move ${label} earlier`}
                    onClick={() => move(index, -1)}
                  >
                    Earlier
                  </Button>
                  <Button
                    type="button"
                    disabled={index === work.ordered.length - 1}
                    aria-label={`Move ${label} later`}
                    onClick={() => move(index, 1)}
                  >
                    Later
                  </Button>
                  <Button
                    type="button"
                    aria-label={`Remove ${label}`}
                    onClick={() => {
                      focusAfterEdit.current = { id, bank: true };
                      onChange({
                        ...work,
                        ordered: work.ordered.filter((token) => token !== id),
                      });
                      setNotice(`${label} returned to the pieces.`);
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="aivo-help">Your sequence is empty.</p>
      )}
      <span role="status" className="aivo-live">
        {notice}
      </span>
    </>
  );
}

function Model({ studio, work, onChange }: SurfaceProps) {
  function setQuantity(id: string, value: number) {
    onChange({
      ...work,
      quantities: { ...work.quantities, [id]: value },
      recordedCounts: false,
    });
  }
  return (
    <>
      {studio.options.map((option) => {
        const value = work.quantities[option.id] ?? 0;
        return (
          <fieldset className="aivo-counter" key={option.id}>
            <legend>{option.label}</legend>
            <div className="aivo-controls">
              <button
                type="button"
                aria-label={`Subtract one ${option.label}`}
                disabled={value <= 0}
                onClick={() => setQuantity(option.id, value - 1)}
              >
                −
              </button>
              <output aria-label={`${option.label} count`}>{value}</output>
              <button
                type="button"
                aria-label={`Add one ${option.label}`}
                disabled={value >= 100}
                onClick={() => setQuantity(option.id, value + 1)}
              >
                +
              </button>
            </div>
            {value > 0 && (
              <div className="aivo-count-dots" aria-hidden="true">
                {Array.from({ length: value }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
            )}
          </fieldset>
        );
      })}
      <div className="aivo-controls">
        <button
          type="button"
          disabled={work.recordedCounts}
          onClick={() => onChange({ ...work, recordedCounts: true })}
        >
          Record these counts
        </button>
        <button
          type="button"
          disabled={
            !work.recordedCounts &&
            !Object.values(work.quantities).some(Boolean)
          }
          onClick={() =>
            onChange({ ...work, quantities: {}, recordedCounts: false })
          }
        >
          Reset counts
        </button>
      </div>
      <p className="aivo-live" role="status">
        {work.recordedCounts ? 'Counts recorded.' : ''}
      </p>
    </>
  );
}

function Compose({ studio, work, onChange, inputModes }: WebSurfaceProps) {
  const { aac } = React.useContext(StudioCommunicationContext);
  const showBoard = inputModes ? inputModes.includes('aac') : aac;
  return (
    <>
      {studio.options.map((option) => (
        <div key={option.id}><label className="aivo-field">
          {option.label}
          <textarea
            rows={3}
            value={work.fields[option.id] ?? ''}
            onChange={(event) =>
              onChange({
                ...work,
                aacSymbols: { ...work.aacSymbols, [option.id]: [] },
                fields: {
                  ...work.fields,
                  [option.id]: event.currentTarget.value,
                },
              })
            }
          />
        </label>
          {showBoard && <CommunicationBoard fringe={studio.options} sequence={work.aacSymbols?.[option.id] ?? []}
            onChange={sequence => onChange(symbolWork(work, option.id, sequence))} />}
        </div>
      ))}
    </>
  );
}

function Board({ studio, work, onChange }: SurfaceProps) {
  const [mode, setMode] = React.useState<'place' | 'move' | 'remove'>('place');
  const [piece, setPiece] = React.useState(studio.options[0]?.id ?? '');
  const [source, setSource] = React.useState('');
  const [focusIndex, setFocusIndex] = React.useState(0);
  const [notice, setNotice] = React.useState('');
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);
  const name = (id: string) =>
    studio.options.find((option) => option.id === id)?.label ?? id;
  function apply(cell: string) {
    const cells = { ...work.cells },
      existing = cells[cell];
    if (mode === 'place') {
      if (!piece) return;
      if (existing) {
        setNotice(
          `${cell} already holds ${name(existing)}. Move or remove that piece first.`,
        );
        return;
      }
      cells[cell] = piece;
      setNotice(`${name(piece)} placed at ${cell}.`);
    } else if (mode === 'remove') {
      if (!existing) {
        setNotice(`${cell} is already empty.`);
        return;
      }
      delete cells[cell];
      setNotice(`${name(existing)} removed from ${cell}.`);
    } else if (!source || !cells[source]) {
      if (!existing) {
        setSource('');
        setNotice('Choose a square containing a piece to move.');
        return;
      }
      setSource(cell);
      setNotice(
        `${name(existing)} at ${cell} selected. Choose an empty destination.`,
      );
      return;
    } else {
      if (cell === source) {
        setSource('');
        setNotice('Move cancelled.');
        return;
      }
      if (existing) {
        setNotice(`${cell} is occupied. Choose an empty destination.`);
        return;
      }
      cells[cell] = cells[source];
      delete cells[source];
      setNotice(`${name(cells[cell])} moved from ${source} to ${cell}.`);
      setSource('');
    }
    onChange({ ...work, cells });
  }
  function navigate(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const column = index % 6;
    let next = index;
    switch (event.key) {
      case 'ArrowLeft':
        if (column) next -= 1;
        break;
      case 'ArrowRight':
        if (column < 5) next += 1;
        break;
      case 'ArrowUp':
        if (index >= 6) next -= 6;
        break;
      case 'ArrowDown':
        if (index < 18) next += 6;
        break;
      case 'Home':
        next = event.ctrlKey ? 0 : index - column;
        break;
      case 'End':
        next = event.ctrlKey ? 23 : index + 5 - column;
        break;
      default:
        return;
    }
    event.preventDefault();
    setFocusIndex(next);
    buttons.current[next]?.focus();
  }
  return (
    <div>
      <div className="aivo-controls" role="group" aria-label="Board action">
        {(['place', 'move', 'remove'] as const).map((action) => (
          <button
            type="button"
            key={action}
            aria-pressed={mode === action}
            onClick={() => {
              setMode(action);
              setSource('');
              setNotice('');
            }}
          >
            {action[0].toUpperCase() + action.slice(1)}
          </button>
        ))}
      </div>
      {mode === 'place' && (
        <label className="aivo-field">
          Piece to place
          <select
            value={piece}
            onChange={(event) => setPiece(event.currentTarget.value)}
          >
            {studio.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="aivo-help">
        {mode === 'place'
          ? 'Choose a piece, then an empty square.'
          : mode === 'remove'
            ? 'Choose a square to clear.'
            : source
              ? `Choose where to move the piece from ${source}.`
              : 'Choose the piece to move, then its new square.'}{' '}
        Use the arrow keys to visit squares.
      </p>
      <div
        className="aivo-board"
        role="group"
        aria-label="Six columns and four rows"
      >
        {positions.map((cell, index) => (
          <button
            key={cell}
            type="button"
            className="aivo-cell"
            data-filled={Boolean(work.cells[cell])}
            aria-pressed={source === cell}
            aria-label={`${cell}, ${work.cells[cell] ? name(work.cells[cell]) : 'empty square'}`}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            tabIndex={focusIndex === index ? 0 : -1}
            onFocus={() => setFocusIndex(index)}
            onKeyDown={(event) => navigate(event, index)}
            onClick={() => apply(cell)}
          >
            <small>{cell}</small>
            {work.cells[cell] && <span>{name(work.cells[cell])}</span>}
          </button>
        ))}
      </div>
      <div className="aivo-controls">
        <label className="aivo-field">
          Square by name
          <select
            value={focusIndex}
            onChange={(event) =>
              setFocusIndex(Number(event.currentTarget.value))
            }
          >
            {positions.map((cell, index) => (
              <option key={cell} value={index}>
                {cell}
                {work.cells[cell] ? ` · ${name(work.cells[cell])}` : ''}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => apply(positions[focusIndex])}>
          Use {positions[focusIndex]}
        </button>
      </div>
      <p role="status" className="aivo-live">
        {notice}
      </p>
    </div>
  );
}

function Ink({
  work,
  onChange,
  allowDescription,
}: SurfaceProps & { allowDescription: boolean }) {
  const active = React.useRef<{ pointer: number; points: Point[] } | null>(
    null,
  );
  const [draft, setDraft] = React.useState<Point[]>([]);
  const descId = React.useId();
  function position(event: React.PointerEvent<SVGSVGElement>): Point | null {
    const rect = event.currentTarget.getBoundingClientRect();
    return rect.width && rect.height
      ? {
          x: clamp((event.clientX - rect.left) / rect.width),
          y: clamp((event.clientY - rect.top) / rect.height),
        }
      : null;
  }
  function append(event: React.PointerEvent<SVGSVGElement>) {
    const line = active.current,
      point = position(event);
    if (!line || line.pointer !== event.pointerId || !point) return;
    const last = line.points[line.points.length - 1];
    if (last.x !== point.x || last.y !== point.y) line.points.push(point);
  }
  function stop(event: React.PointerEvent<SVGSVGElement>) {
    if (active.current?.pointer !== event.pointerId) return;
    active.current = null;
    setDraft([]);
  }
  const lines = draft.length ? [...work.strokes, draft] : work.strokes;
  return (
    <>
      <p id={descId} className="aivo-help">
        Draw with a finger, pen or mouse.
        {allowDescription ? ' You can also describe the drawing below.' : ''}
      </p>
      <svg
        className="aivo-pad"
        viewBox="0 0 1000 500"
        preserveAspectRatio="none"
        role="img"
        aria-label="Drawing pad"
        aria-describedby={descId}
        style={{ touchAction: 'none' }}
        onPointerDown={(event) => {
          if (active.current || event.button !== 0) return;
          const point = position(event);
          if (!point) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture?.(event.pointerId);
          active.current = { pointer: event.pointerId, points: [point] };
          setDraft([point]);
        }}
        onPointerMove={(event) => {
          if (active.current?.pointer !== event.pointerId) return;
          append(event);
          setDraft([...active.current.points]);
        }}
        onPointerUp={(event) => {
          if (active.current?.pointer !== event.pointerId) return;
          append(event);
          const captured = [...active.current.points];
          stop(event);
          onChange({ ...work, strokes: [...work.strokes, captured] });
        }}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
      >
        {lines.map((stroke, index) =>
          stroke.length === 1 ? (
            <circle
              key={index}
              cx={stroke[0].x * 1000}
              cy={stroke[0].y * 500}
              r="4"
              fill="currentColor"
            />
          ) : (
            <polyline
              key={index}
              points={stroke
                .map((point) => `${point.x * 1000},${point.y * 500}`)
                .join(' ')}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ),
        )}
      </svg>
      <button
        type="button"
        disabled={!work.strokes.length}
        onClick={() =>
          onChange({ ...work, strokes: work.strokes.slice(0, -1) })
        }
      >
        Undo last stroke
      </button>
    </>
  );
}

type WebSurfaceProps = SurfaceProps & {
  canObserve?: boolean;
  inputModes?: readonly ResponseMode[];
};
function Observe({
  studio,
  work,
  onChange,
  canObserve = false,
  inputModes,
}: WebSurfaceProps) {
  const observerDirected =
    /^(partner\s*:|an? (?:authorized )?(?:adult|partner) (?:records|watches))|record the fresh demonstration/i.test(
      studio.label,
    );
  const { aac } = React.useContext(StudioCommunicationContext);
  const selfReport = work.fields.learnerReport ?? '';
  const report = (value: string) =>
    onChange({ ...work, fields: { ...work.fields, learnerReport: value } });
  return (
    <>
      <p className="aivo-help">
        Try the activity with your partner. Your partner can record what they
        see.
      </p>
      {observerDirected ? (
        <label className="aivo-field">
          What would you like to share about your turn?
          <textarea
            rows={2}
            value={selfReport}
            onChange={(event) => report(event.currentTarget.value)}
          />
        </label>
      ) : (
        <label className="aivo-field">
          How did you take part?
          <select
            value={selfReport}
            onChange={(event) => report(event.currentTarget.value)}
          >
            <option value="">Choose if you wish</option>
            {studio.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {(inputModes?.includes('aac') || (!inputModes && aac)) && <CommunicationBoard fringe={studio.options}
        sequence={work.aacSymbols?.learnerReport ?? []} onChange={sequence => onChange(symbolWork(work, 'learnerReport', sequence))} />}
      {canObserve && (
        <details className="aivo-observer">
          <summary>Observer notes</summary>
          <label className="aivo-field">
            What did you observe?
            <select
              value={work.observation}
              onChange={(event) =>
                onChange({ ...work, observation: event.currentTarget.value })
              }
            >
              <option value="">Choose an observation</option>
              {studio.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="aivo-field">
            Support observed
            <select
              value={work.support}
              onChange={(event) =>
                onChange({
                  ...work,
                  support: event.currentTarget.value as Work['support'],
                })
              }
            >
              <option value="">Choose a status</option>
              <option value="independent">Independent</option>
              <option value="prompted">Prompted</option>
              <option value="partner-assisted">Partner-assisted</option>
              <option value="not-observed">Not observed</option>
            </select>
          </label>
          <label className="aivo-field">
            Observer note (optional)
            <textarea
              rows={2}
              value={work.description}
              onChange={(event) =>
                onChange({ ...work, description: event.currentTarget.value })
              }
            />
          </label>
        </details>
      )}
    </>
  );
}

export function StudioWorkSurface(props: WebSurfaceProps) {
  const { studio, work, onChange } = props;
  const { aac } = React.useContext(StudioCommunicationContext);
  const heading = React.useId();
  let surface: React.ReactNode;
  switch (studio.tool) {
    case 'mark':
      surface = <Mark {...props} />;
      break;
    case 'order':
      surface = <Order {...props} />;
      break;
    case 'model':
      surface = <Model {...props} />;
      break;
    case 'compose':
      surface = <Compose {...props} />;
      break;
    case 'observe':
      surface = <Observe {...props} />;
      break;
    case 'board':
    case 'sketch':
      surface = (
        <>
          {studio.tool === 'sketch' && inkAllowed(props.inputModes) && (
            <Ink
              {...props}
              allowDescription={writingAllowed(props.inputModes)}
            />
          )}
          {studio.options.length > 0 &&
            manipulatingAllowed(props.inputModes) &&
            (studio.tool === 'board' ? (
              <Board {...props} />
            ) : (
              <details>
                <summary>Place pieces by square</summary>
                <Board {...props} />
              </details>
            ))}
          {(props.inputModes?.includes('aac') || (!props.inputModes && aac)) && <CommunicationBoard fringe={studio.options}
            sequence={work.aacSymbols?.description ?? []} onChange={sequence => {
              const next = symbolWork({ ...work, fields: { ...work.fields, description: work.description } }, 'description', sequence);
              onChange({ ...next, description: next.fields.description });
            }} />}
          {writingAllowed(props.inputModes) && (
            <label className="aivo-field">
              Describe your work or give directions in words
              <textarea
                rows={3}
                value={work.description}
                onChange={(event) =>
                  onChange({ ...work, description: event.currentTarget.value })
                }
              />
            </label>
          )}
        </>
      );
      break;
  }
  return (
    <section
      className="aivo-surface"
      aria-labelledby={heading}
      data-tool={studio.tool}
    >
      <h3 id={heading}>{studio.label}</h3>
      {surface}
    </section>
  );
}
