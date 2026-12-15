import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Option, Point, SurfaceProps, Work } from '../core/types';
import { Action, Field, Notice, StudioActionScanContext, ink, plum, rule, ui } from './StudioUI';

import { StudioSymbolField } from './StudioSymbolField';
import type { ResponseMode } from '../core/servedLesson';
import {
  inkAllowed,
  writingAllowed,
  manipulatingAllowed,
} from '../core/servedPresentation';

const cellIds = Array.from(
  { length: 24 },
  (_, i) => 'ABCDEF'[i % 6] + (Math.floor(i / 6) + 1),
);
const supports: { value: Work['support']; label: string }[] = [
  { value: 'independent', label: 'Independent' },
  { value: 'prompted', label: 'Prompted' },
  { value: 'partner-assisted', label: 'Partner-assisted' },
  { value: 'not-observed', label: 'Not observed' },
];
const nameOf = (id: string, options: Option[]) =>
  options.find((o) => o.id === id)?.label || id;

export function InkPreview({ strokes }: { strokes: Point[][] }) {
  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height="100%"
      viewBox="0 0 1000 500"
      preserveAspectRatio="none"
    >
      {strokes
        .filter((s) => s.length > 0)
        .map((s, i) => {
          const points = s
            .map(
              (p, j) =>
                (j ? 'L' : 'M') +
                (p.x * 1000).toFixed(1) +
                ' ' +
                (p.y * 500).toFixed(1),
            )
            .join(' ');
          return (
            <Path
              key={i}
              d={points + (s.length === 1 ? ' l0.2 0' : '')}
              fill="none"
              stroke={plum}
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
    </Svg>
  );
}
function InkPad({
  work,
  onChange,
  allowDescription,
}: {
  allowDescription: boolean;
  work: Work;
  onChange: (w: Work) => void;
}) {
  const size = useRef({ width: 1, height: 1 }),
    current = useRef<Point[] | null>(null),
    last = useRef(work);
  const [drawing, setDrawing] = useState<Point[]>([]);
  const [cleared, setCleared] = useState<Point[][] | null>(null);
  last.current = work;
  function point(e: GestureResponderEvent) {
    const { locationX, locationY } = e.nativeEvent;
    return {
      x: Math.max(0, Math.min(1, locationX / size.current.width)),
      y: Math.max(0, Math.min(1, locationY / size.current.height)),
    };
  }
  function extend(e: GestureResponderEvent) {
    const line = current.current;
    if (!line) return;
    const p = point(e),
      prev = line[line.length - 1];
    if (!prev || Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y) > 0.0015) {
      line.push(p);
      setDrawing([...line]);
    }
  }
  function reset() {
    current.current = null;
    setDrawing([]);
  }
  return (
    <View style={ui.stack}>
      <Text style={ui.small}>
        Draw with a finger or pen.
        {allowDescription ? ' You can also describe your drawing.' : ''}
      </Text>
      <View
        testID="ink-pad"
        accessibilityRole="image"
        accessibilityLabel={
          'Drawing area, ' +
          work.strokes.length +
          (' ink marks.' +
            (allowDescription ? ' A text alternative follows.' : ''))
        }
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          size.current = {
            width: Math.max(1, width),
            height: Math.max(1, height),
          };
        }}
        style={s.pad}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          current.current = [point(e)];
          setDrawing([...current.current]);
        }}
        onResponderMove={extend}
        onResponderTerminate={reset}
        onResponderRelease={(e) => {
          if (!current.current) return;
          extend(e);
          const stroke = current.current.slice();
          reset();
          setCleared(null);
          onChange({
            ...last.current,
            strokes: [...last.current.strokes, stroke],
          });
        }}
      >
        <InkPreview
          strokes={drawing.length ? [...work.strokes, drawing] : work.strokes}
        />
      </View>
      <View style={ui.row}>
        <Action
          testID="studio-ink-undo"
          disabled={!work.strokes.length && !cleared}
          onPress={() => {
            onChange({
              ...work,
              strokes: cleared || work.strokes.slice(0, -1),
            });
            setCleared(null);
          }}
        >
          Undo ink
        </Action>
        <Action
          testID="studio-ink-clear"
          disabled={!work.strokes.length}
          onPress={() => {
            setCleared(work.strokes);
            onChange({ ...work, strokes: [] });
          }}
        >
          Clear ink
        </Action>
      </View>
    </View>
  );
}
function Board({ studio, work, onChange }: SurfaceProps) {
  const scanAction = useContext(StudioActionScanContext);
  const [piece, setPiece] = useState(studio.options[0]?.id || ''),
    [mode, setMode] = useState<'place' | 'move' | 'remove'>('place');
  const [from, setFrom] = useState(''),
    [message, setMessage] = useState(''),
    [cell, setCell] = useState(0);
  const [history, setHistory] = useState<Work['cells'][]>([]);
  function commit(cells: Work['cells'], msg: string) {
    setHistory((h) => [...h.slice(-19), work.cells]);
    onChange({ ...work, cells });
    setFrom('');
    setMessage(msg);
  }
  function act(id: string) {
    if (mode === 'place') {
      if (!piece || work.cells[id] === piece) return;
      return commit(
        { ...work.cells, [id]: piece },
        'Placed ' + nameOf(piece, studio.options) + ' at ' + id + '.',
      );
    }
    if (mode === 'remove') {
      if (!work.cells[id]) {
        setMessage(id + ' is empty.');
        return;
      }
      const next = { ...work.cells };
      delete next[id];
      return commit(next, 'Cleared ' + id + '.');
    }
    if (!from) {
      if (!work.cells[id]) {
        setMessage('Choose a square containing a piece.');
        return;
      }
      setFrom(id);
      setMessage('Choose an empty destination for ' + id + '.');
      return;
    }
    if (id === from) {
      setFrom('');
      setMessage('Move cancelled.');
      return;
    }
    if (work.cells[id]) {
      setMessage('That square is occupied. Choose an empty square.');
      return;
    }
    const next = { ...work.cells, [id]: work.cells[from] };
    delete next[from];
    commit(next, 'Moved the piece from ' + from + ' to ' + id + '.');
  }
  return (
    <View testID="studio-free-board" style={ui.stack}>
      <Text style={ui.small}>
        Choose a piece, then a square. To move a piece, select its square and an
        empty destination.
      </Text>
      <View style={ui.row}>
        {studio.options.map((o, index) => (
          <Action
            key={o.id}
            testID={`studio-board-piece-${index}`}
            selected={mode === 'place' && piece === o.id}
            label={'Place ' + o.label}
            onPress={() => {
              setPiece(o.id);
              setMode('place');
              setFrom('');
            }}
          >
            {o.label}
          </Action>
        ))}
      </View>
      <View style={ui.row}>
        <Action
          testID="studio-board-mode-move"
          selected={mode === 'move'}
          onPress={() => {
            setMode('move');
            setFrom('');
          }}
        >
          Move a piece
        </Action>
        <Action
          testID="studio-board-mode-remove"
          selected={mode === 'remove'}
          onPress={() => {
            setMode('remove');
            setFrom('');
          }}
        >
          Remove a piece
        </Action>
      </View>
      <View style={s.board}>
        {[0, 1, 2, 3].map((row) => (
          <View key={row} style={s.boardRow}>
            {cellIds.slice(row * 6, row * 6 + 6).map((id) => {
              const v = work.cells[id];
              const label = id + ', ' + (v ? nameOf(v, studio.options) : 'empty square');
              const control = (
                <Pressable
                  key={id}
                  testID={`cell-${id}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: from === id }}
                  onPress={() => act(id)}
                  style={({ pressed }) => [
                    s.cell,
                    !!v && s.cellFull,
                    from === id && s.cellChosen,
                    pressed && ui.pressed,
                  ]}
                >
                  <Text style={s.coord}>{id}</Text>
                  {!!v && (
                    <Text style={s.cellText}>{nameOf(v, studio.options)}</Text>
                  )}
                </Pressable>
              );
              return scanAction ? scanAction(control, label, true) : control;
            })}
          </View>
        ))}
      </View>
      <View style={ui.row}>
        <Action
          testID="studio-board-prev"
          label="Choose previous board square"
          disabled={cell === 0}
          onPress={() => setCell(cell - 1)}
        >
          Previous square
        </Action>
        <Action
          testID="studio-board-use"
          label={'Use square ' + cellIds[cell]}
          onPress={() => act(cellIds[cell])}
        >
          {'Use ' + cellIds[cell]}
        </Action>
        <Action
          testID="studio-board-next"
          label="Choose next board square"
          disabled={cell === 23}
          onPress={() => setCell(cell + 1)}
        >
          Next square
        </Action>
      </View>
      <View style={ui.row}>
        <Action
          testID="studio-board-undo"
          disabled={!history.length}
          onPress={() => {
            onChange({ ...work, cells: history[history.length - 1] });
            setHistory(history.slice(0, -1));
            setFrom('');
            setMessage('Last board edit undone.');
          }}
        >
          Undo board edit
        </Action>
        <Action
          testID="studio-board-clear"
          disabled={!Object.keys(work.cells).length}
          onPress={() => commit({}, 'Board cleared. Undo is available.')}
        >
          Clear board
        </Action>
      </View>
      {!!message && <Notice>{message}</Notice>}
    </View>
  );
}
function Quantity({
  index,
  label,
  value,
  onSet,
}: {
  index: number;
  label: string;
  value: number | undefined;
  onSet: (n: number | undefined) => void;
}) {
  const digits = value === undefined ? '' : String(value);
  return (
    <View style={s.tray}>
      <Text style={ui.label}>{label}</Text>
      <View style={ui.row}>
        <Action
          testID={`studio-model-dec-${index}`}
          label={'Remove one from ' + label}
          disabled={!value}
          onPress={() => onSet(Math.max(0, (value || 0) - 1))}
        >
          −
        </Action>
        <TextInput
          testID={`studio-model-input-${index}`}
          style={s.number}
          accessibilityLabel={label + ' count, zero to one hundred'}
          keyboardType="number-pad"
          value={digits}
          placeholder="0"
          placeholderTextColor="#64776e"
          maxLength={3}
          onChangeText={(v) => {
            if (v === '') onSet(undefined);
            else if (/^\d{1,3}$/.test(v) && Number(v) <= 100) onSet(Number(v));
          }}
        />
        <Action
          testID={`studio-model-inc-${index}`}
          label={'Add one to ' + label}
          disabled={value === 100}
          onPress={() => onSet(Math.min(100, (value || 0) + 1))}
        >
          +
        </Action>
      </View>
      {!!value && (
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={s.dots}
        >
          {Array.from({ length: value }, (_, i) => (
            <View key={i} style={s.dot} />
          ))}
        </View>
      )}
    </View>
  );
}
function StudioResponseField({
  id,
  label,
  value,
  description = false,
  testID,
  studio,
  work,
  onChange,
  inputModes,
}: {
  id: string;
  label: string;
  value: string;
  description?: boolean;
  testID?: string;
  studio: SurfaceProps['studio'];
  work: Work;
  onChange: (work: Work) => void;
  inputModes?: readonly ResponseMode[];
}) {
  const write = (text: string, symbols?: Option[]) =>
    onChange({
      ...work,
      ...(description
        ? { description: text }
        : { fields: { ...work.fields, [id]: text } }),
      ...(symbols ? { aacSymbols: { ...work.aacSymbols, [id]: symbols } } : {}),
    });
  return inputModes?.includes('aac') ? (
    <StudioSymbolField
      testID={testID}
      label={label}
      value={value}
      selected={work.aacSymbols?.[id]}
      options={studio.options}
      maxLength={description ? 2000 : 4000}
      allowTyping={inputModes.includes('type') || inputModes.includes('dictate')}
      onChange={write}
    />
  ) : (
    <Field
      testID={testID}
      label={label}
      value={value}
      onChange={(text) => write(text, work.aacSymbols?.[id] ? [] : undefined)}
    />
  );
}
export function StudioWorkSurface({
  studio,
  work,
  onChange,
  canObserve = false,
  inputModes,
  hideStimulus = false,
}: SurfaceProps & {
  canObserve?: boolean;
  inputModes?: readonly ResponseMode[];
  hideStimulus?: boolean;
}) {
  const [status, setStatus] = useState('');
  useEffect(() => setStatus(''), [studio.id, studio.version]);
  const update = (patch: Partial<Work>) => onChange({ ...work, ...patch });
  const stimulusLines =
    !hideStimulus && Array.isArray(studio.stimulus)
      ? studio.stimulus.filter((line) => typeof line === 'string' && line.trim().length > 0)
      : [];
  const stimulusNode =
    stimulusLines.length > 0 ? (
      <View testID="studio-stimulus" style={s.stimulusCard}>
        {stimulusLines.map((line, index) => (
          <Text key={index} style={s.stimulusLine}>
            {line}
          </Text>
        ))}
      </View>
    ) : null;
  const renderTool = () => {
    switch (studio.tool) {
    case 'mark':
      return (
        <View style={ui.stack}>
          {studio.options.map((o, index) => {
            const selected = work.selected.includes(o.id);
            return (
              <Action
                key={o.id}
                testID={`studio-option-${index}`}
                selected={selected}
                onPress={() =>
                  update({
                    selected: selected
                      ? work.selected.filter((i) => i !== o.id)
                      : [...work.selected, o.id],
                  })
                }
              >
                {o.label}
              </Action>
            );
          })}
        </View>
      );
    case 'order': {
      const sequence = work.ordered;
      const move = (idx: number, delta: number) => {
        const next = [...sequence];
        [next[idx], next[idx + delta]] = [next[idx + delta], next[idx]];
        update({ ordered: next });
        setStatus(
          nameOf(next[idx + delta], studio.options) +
            ' moved to position ' +
            (idx + delta + 1) +
            '.',
        );
      };
      return (
        <View style={ui.stack}>
          <Text style={ui.small}>
            Choose tiles to build the sequence. Adjust their order at any time.
          </Text>
          <View style={ui.row}>
            {studio.options
              .filter((o) => !sequence.includes(o.id))
              .map((o) => (
                <Action
                  key={o.id}
                  testID={`studio-tile-${studio.options.indexOf(o)}`}
                  label={'Add ' + o.label}
                  onPress={() => {
                    update({ ordered: [...sequence, o.id] });
                    setStatus('Added ' + o.label + '.');
                  }}
                >
                  {o.label}
                </Action>
              ))}
          </View>
          {!sequence.length && (
            <Text style={ui.small}>Your sequence is empty.</Text>
          )}
          {sequence.map((id, i) => (
            <View key={id} style={s.tray}>
              <Text style={ui.label}>
                {i + 1}. {nameOf(id, studio.options)}
              </Text>
              <View style={ui.row}>
                <Action
                  testID={`studio-order-earlier-${i}`}
                  label={'Move ' + nameOf(id, studio.options) + ' earlier'}
                  disabled={i === 0}
                  onPress={() => move(i, -1)}
                >
                  Earlier
                </Action>
                <Action
                  testID={`studio-order-later-${i}`}
                  label={'Move ' + nameOf(id, studio.options) + ' later'}
                  disabled={i === sequence.length - 1}
                  onPress={() => move(i, 1)}
                >
                  Later
                </Action>
                <Action
                  testID={`studio-order-remove-${i}`}
                  label={'Remove ' + nameOf(id, studio.options)}
                  onPress={() => {
                    update({ ordered: sequence.filter((v) => v !== id) });
                    setStatus('Removed ' + nameOf(id, studio.options) + '.');
                  }}
                >
                  Remove
                </Action>
              </View>
            </View>
          ))}
          {!!sequence.length && (
            <Action
              testID="studio-order-clear"
              onPress={() => {
                update({ ordered: [] });
                setStatus('Sequence cleared.');
              }}
            >
              Clear sequence
            </Action>
          )}
          {!!status && <Notice>{status}</Notice>}
        </View>
      );
    }
    case 'model':
      return (
        <View style={ui.stack}>
          {studio.options.map((o, index) => (
            <Quantity
              key={o.id}
              index={index}
              label={o.label}
              value={work.quantities[o.id]}
              onSet={(n) => {
                const quantities = { ...work.quantities };
                if (n === undefined) delete quantities[o.id];
                else quantities[o.id] = n;
                update({
                  quantities,
                  recordedCounts: Object.keys(quantities).length > 0,
                });
              }}
            />
          ))}
          <View style={ui.row}>
            <Action
              testID="studio-model-record"
              onPress={() => {
                update({
                  recordedCounts: true,
                  quantities: Object.fromEntries(
                    studio.options.map((o) => [
                      o.id,
                      work.quantities[o.id] || 0,
                    ]),
                  ),
                });
                setStatus('Counts recorded.');
              }}
            >
              Record these counts
            </Action>
            <Action
              testID="studio-model-reset"
              disabled={!work.recordedCounts}
              onPress={() => {
                update({ quantities: {}, recordedCounts: false });
                setStatus('Counts cleared.');
              }}
            >
              Reset counts
            </Action>
          </View>
          {!!status && <Notice>{status}</Notice>}
        </View>
      );
    case 'compose':
      return (
        <View style={ui.stack}>
          {studio.options.map((o, index) => (
            <StudioResponseField
              key={o.id}
              id={o.id}
              label={o.label}
              value={work.fields[o.id] || ''}
              testID={`studio-compose-field-${index}`}
              studio={studio}
              work={work}
              onChange={onChange}
              inputModes={inputModes}
            />
          ))}
        </View>
      );
    case 'board':
    case 'sketch':
      return (
        <View style={ui.stack}>
          {studio.tool === 'sketch' && inkAllowed(inputModes) && (
            <InkPad
              work={work}
              onChange={onChange}
              allowDescription={writingAllowed(inputModes)}
            />
          )}
          {!!studio.options.length && manipulatingAllowed(inputModes) && (
            <Board studio={studio} work={work} onChange={onChange} />
          )}
          {writingAllowed(inputModes) && (
            <StudioResponseField
              id="description"
              label="Describe what you made, or direct the work in words"
              value={work.description}
              description
              testID="studio-sketch-description"
              studio={studio}
              work={work}
              onChange={onChange}
              inputModes={inputModes}
            />
          )}
        </View>
      );
    case 'observe':
      return (
        <View style={ui.stack}>
          <Text style={ui.small}>
            Try the activity away from the screen. You or a partner can add a
            report or leave it unobserved.
          </Text>
          <StudioResponseField
            id="learnerReport"
            label="What I tried or directed (optional)"
            value={work.fields.learnerReport || ''}
            testID="studio-observe-report"
            studio={studio}
            work={work}
            onChange={onChange}
            inputModes={inputModes}
          />
          {canObserve && (
            <>
              <View style={ui.row}>
                {studio.options.map((o, index) => (
                  <Action
                    key={o.id}
                    testID={`studio-observe-option-${index}`}
                    selected={work.observation === o.id}
                    onPress={() =>
                      update({
                        observation: work.observation === o.id ? '' : o.id,
                      })
                    }
                  >
                    {o.label}
                  </Action>
                ))}
              </View>
              <Text style={ui.label}>Support observed</Text>
              <View style={ui.row}>
                {supports.map((x) => (
                  <Action
                    key={x.value}
                    testID={`studio-observe-support-${x.value}`}
                    selected={work.support === x.value}
                    onPress={() =>
                      update({
                        support: work.support === x.value ? '' : x.value,
                      })
                    }
                  >
                    {x.label}
                  </Action>
                ))}
              </View>
              <Field
                testID="studio-observe-note"
                label="Observer note (optional)"
                value={work.description}
                onChange={(description) => update({ description })}
              />
            </>
          )}
        </View>
      );
    }
  };
  if (!stimulusNode) return renderTool();
  return (
    <View style={ui.stack}>
      {stimulusNode}
      {renderTool()}
    </View>
  );
}
const s = StyleSheet.create({
  stimulusCard: {
    borderWidth: 1,
    borderColor: rule,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  stimulusLine: {
    fontSize: 18,
    lineHeight: 26,
    color: ink,
  },
  board: { gap: 2, padding: 3, borderRadius: 10, backgroundColor: '#d8dfd4' },
  boardRow: { flexDirection: 'row', gap: 2 },
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    padding: 3,
    backgroundColor: '#fff',
    borderRadius: 3,
  },
  cellFull: { backgroundColor: '#eee8fa' },
  cellChosen: { borderColor: plum, borderWidth: 2 },
  coord: { fontSize: 11, color: '#53695d' },
  cellText: { fontSize: 12, color: ink, fontWeight: '600' },
  pad: {
    width: '100%',
    height: 200,
    borderWidth: 1,
    borderColor: rule,
    backgroundColor: '#fafbf6',
    borderRadius: 12,
    overflow: 'hidden',
  },
  tray: {
    borderWidth: 1,
    borderColor: rule,
    backgroundColor: '#fafbf8',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: plum },
  number: {
    borderWidth: 1,
    borderColor: '#9bada2',
    borderRadius: 8,
    minHeight: 44,
    minWidth: 58,
    textAlign: 'center',
    fontSize: 18,
    color: ink,
    backgroundColor: 'white',
  },
});
