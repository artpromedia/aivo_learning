import * as React from 'react';
import {
  instrumentFor,
  point,
  probePosition,
  probeSummary,
  rainfallView,
  ticks,
  useLearnerMelody,
  useSourceEvidence,
} from '../reference/special';
import type {
  AngleScale,
  Instrument,
  InstrumentProps,
} from '../reference/special';

const captionStyle = { display: 'block', margin: '8px 0', color: '#304940' };
function Panel({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <section
      aria-label={title}
      style={{
        border: '1px solid #cbd7d1',
        padding: '12px',
        borderRadius: 12,
        marginBlock: 12,
      }}
    >
      <h4 style={{ margin: '0 0 8px', color: '#183d36' }}>{title}</h4>
      {children}
    </section>
  );
}
function Angle({ target }: { target: number }) {
  const [v, setV] = React.useState(0),
    [scale, setScale] = React.useState<AngleScale>('outer');
  const probe = point(probePosition(v, scale), 117),
    ray = point(target, 132);
  return (
    <Panel title="Explore the protractor">
      <svg
        viewBox="0 0 320 156"
        style={{ width: '100%', maxWidth: 560 }}
        aria-hidden="true"
      >
        <path
          d="M30 141 A130 130 0 0 1 290 141 Z"
          fill="#faf9f5"
          stroke="#789286"
        />
        {ticks.map((t) => (
          <g key={t.d}>
            <line
              x1={t.start.x}
              y1={t.start.y}
              x2={t.end.x}
              y2={t.end.y}
              stroke="#486157"
              strokeWidth={t.d % 10 === 0 ? 1 : 0.5}
            />
            {t.d % 10 === 0 && (
              <>
                <text
                  x={t.outer.x}
                  y={t.outer.y + 2}
                  fontSize="6"
                  textAnchor="middle"
                  fill="#154b3f"
                >
                  {t.d}
                </text>
                <text
                  x={t.inner.x}
                  y={t.inner.y + 2}
                  fontSize="6"
                  textAnchor="middle"
                  fill="#6044ad"
                >
                  {180 - t.d}
                </text>
              </>
            )}
          </g>
        ))}
        <path
          d={'M30 141 L160 141 L' + ray.x + ' ' + ray.y}
          fill="none"
          stroke="#183d36"
          strokeWidth="2"
        />
        <line
          x1="160"
          y1="141"
          x2={probe.x}
          y2={probe.y}
          stroke="#704eac"
          strokeWidth="2"
          strokeDasharray="3 2"
        />
        <circle cx="160" cy="141" r="2" fill="#183d36" />
      </svg>
      <p style={captionStyle}>
        One ray points left. The second rises to the right. Move the dashed
        probe until it meets the second ray.
      </p>
      <label className="aivo-field">
        Scale to explore
        <select
          value={scale}
          onChange={(e) => {
            setScale(e.target.value as AngleScale);
            setV(0);
          }}
        >
          <option value="outer">Outer · zero at left</option>
          <option value="inner">Inner · zero at right</option>
        </select>
      </label>
      <label className="aivo-field">
        Probe angle
        <input
          type="range"
          min={0}
          max={180}
          step={1}
          value={v}
          aria-valuetext={v + ' degrees'}
          onChange={(e) => setV(Number(e.target.value))}
        />
      </label>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {[-10, -1, 1, 10].map((n) => (
          <button
            className="aivo-btn"
            type="button"
            key={n}
            onClick={() => setV((old) => Math.min(180, Math.max(0, old + n)))}
            aria-label={
              'Move probe ' +
              (n > 0 ? 'forward ' : 'back ') +
              Math.abs(n) +
              ' degrees'
            }
          >
            {n > 0 ? '+' : ''}
            {n}°
          </button>
        ))}
      </div>
      <p role="status">{probeSummary(v, scale, target)}</p>
    </Panel>
  );
}
function Rain({
  spec,
  work,
  onChange,
}: { spec: Extract<Instrument, { kind: 'rainfall' }> } & InstrumentProps) {
  const { bars, maximum, summary } = rainfallView(spec, work);
  return (
    <Panel title="My rainfall chart">
      <p style={captionStyle}>
        Your readings in inches, on a scale from 0 to {maximum}.
      </p>
      <div aria-hidden="true">
        {bars.map((b) => (
          <div
            key={b.season}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(65px,auto) minmax(40px,1fr) 34px',
              gap: 8,
              alignItems: 'center',
            }}
          >
            <span>{b.season}</span>
            <span
              style={{ background: '#eef2ee', height: 12, borderRadius: 3 }}
            >
              <span
                style={{
                  display: 'block',
                  height: '100%',
                  width: (b.value / maximum) * 100 + '%',
                  background: '#655295',
                  borderRadius: 3,
                }}
              />
            </span>
            <span>{b.value}</span>
          </div>
        ))}
      </div>
      <p>{summary}</p>
      <label className="aivo-field">
        What changes across the seasons? Compare two readings.
        <textarea
          rows={2}
          value={work.fields.seasonalComparison || ''}
          onChange={(e) =>
            onChange({
              ...work,
              fields: {
                ...work.fields,
                seasonalComparison: e.currentTarget.value,
              },
            })
          }
        />
      </label>
    </Panel>
  );
}
function Melody({
  spec,
  work,
  playAudio,
  stopAudio,
}: { spec: Extract<Instrument, { kind: 'melody' }> } & InstrumentProps) {
  const active = React.useRef<HTMLAudioElement | null>(null);
  const stop = React.useCallback(() => {
    if (active.current) {
      active.current.pause();
      active.current = null;
    }
    stopAudio?.();
  }, [stopAudio]);
  const play = React.useCallback(
    async (uri: string) => {
      if (playAudio) return playAudio(uri);
      const sound = new Audio(uri);
      active.current = sound;
      await sound.play();
    },
    [playAudio],
  );
  const player = useLearnerMelody(spec, work, play, stop);
  React.useEffect(() => {
    const hide = () => {
      if (document.hidden) player.halt();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [player.halt]);
  return (
    <Panel title="Hear your work">
      <p>
        {spec.mode === 'names'
          ? 'Write four notes in your revision field. Play the original opening followed by your own ending.'
          : 'Enter four scale degrees for each line. Play either line in equal quarter notes.'}
      </p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {spec.parts.map((part) => (
          <button
            type="button"
            className="aivo-btn"
            key={part.field}
            onClick={() => void player.audition(part)}
          >
            Play {part.label}
          </button>
        ))}
        <button type="button" className="aivo-btn" onClick={player.stop}>
          Stop my playback
        </button>
      </div>
      <p role="status">{player.message}</p>
    </Panel>
  );
}
function Evidence({
  spec,
  studio,
  work,
  onChange,
}: { spec: Extract<Instrument, { kind: 'evidence' }> } & InstrumentProps) {
  const e = useSourceEvidence(studio, spec, work, onChange),
    source = React.useRef<HTMLQuoteElement | null>(null);
  function captureSelection() {
    const selection = window.getSelection();
    if (
      !selection ||
      !selection.rangeCount ||
      selection.isCollapsed ||
      !source.current
    )
      return;
    const range = selection.getRangeAt(0),
      raw = range.toString(),
      words = raw.trim();
    if (
      words &&
      range.startContainer === source.current.firstChild &&
      range.endContainer === range.startContainer
    )
      e.setPhrase(words, range.startOffset + raw.indexOf(words));
  }
  return (
    <details
      style={{
        marginBlock: 12,
        padding: 12,
        border: '1px solid #cbd7d1',
        borderRadius: 12,
      }}
    >
      <summary style={{ cursor: 'pointer', paddingBlock: 8, fontWeight: 650 }}>
        Mark source evidence{e.marks.length ? ' (' + e.marks.length + ')' : ''}
      </summary>
      <label className="aivo-field">
        Source line
        <select
          value={e.index}
          onChange={(event) => e.selectLine(Number(event.currentTarget.value))}
        >
          <option value={-1}>Choose a source line</option>
          {e.lines.map((l, i) => (
            <option key={i} value={i}>
              Line {i + 1} · {l.text}
            </option>
          ))}
        </select>
      </label>
      {e.line && (
        <>
          <blockquote
            ref={source}
            onPointerUp={captureSelection}
            onKeyUp={captureSelection}
            tabIndex={0}
          >
            {e.line.text}
          </blockquote>
          <label className="aivo-field">
            Exact words (optional)
            <input
              value={e.phrase}
              onChange={(event) => e.setPhrase(event.currentTarget.value)}
            />
          </label>
          <p>
            Highlight or type words from this line. Leave the field empty to
            mark the whole line.
          </p>
          {e.occurrences.length > 1 && (
            <label className="aivo-field">
              Which occurrence?
              <select
                value={e.at < 0 ? e.occurrences[0] : e.at}
                onChange={(event) =>
                  e.setPhrase(e.phrase, Number(event.currentTarget.value))
                }
              >
                {e.occurrences.map((v, i) => (
                  <option key={v} value={v}>
                    Occurrence {i + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="aivo-btn" onClick={e.add}>
            Add to my evidence
          </button>
        </>
      )}
      <p role="status">{e.status}</p>
      {e.marks.map((m, i) => (
        <div key={m.sourceIndex + ':' + m.start + ':' + m.end}>
          <p>
            Line {e.lineNumber(m)} · “{m.quote}”
          </p>
          <label className="aivo-field">
            My note about passage {i + 1}
            <textarea
              rows={2}
              value={m.note}
              onChange={(event) => e.note(i, event.currentTarget.value)}
            />
          </label>
          <button
            className="aivo-btn"
            type="button"
            onClick={() => e.remove(i)}
          >
            Remove passage {i + 1}
          </button>
        </div>
      ))}
    </details>
  );
}
export function StudioInstrument(props: InstrumentProps) {
  const spec = instrumentFor(props.studio);
  if (spec?.kind === 'evidence') return <Evidence {...props} spec={spec} />;
  if (spec?.kind === 'protractor') return <Angle target={spec.outerDegrees} />;
  if (spec?.kind === 'rainfall') return <Rain {...props} spec={spec} />;
  if (spec?.kind === 'melody') return <Melody {...props} spec={spec} />;
  return null;
}
