import React, { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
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
import { Action, Field, Notice, ui } from './StudioUI';

function Angle({ target }: { target: number }) {
  const [v, setV] = useState(0),
    [scale, setScale] = useState<AngleScale>('outer');
  const probe = point(probePosition(v, scale), 117),
    ray = point(target, 132);
  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.label}>
        Explore the protractor
      </Text>
      <View
        style={{ width: '100%', maxWidth: 560, aspectRatio: 320 / 156 }}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Svg width="100%" height="100%" viewBox="0 0 320 156">
          <Path
            d="M30 141 A130 130 0 0 1 290 141 Z"
            fill="#faf9f5"
            stroke="#789286"
          />
          {ticks.map((t) => (
            <G key={t.d}>
              <Line
                x1={t.start.x}
                y1={t.start.y}
                x2={t.end.x}
                y2={t.end.y}
                stroke="#486157"
                strokeWidth={t.d % 10 === 0 ? 1 : 0.5}
              />
              {t.d % 10 === 0 && (
                <>
                  <SvgText
                    x={t.outer.x}
                    y={t.outer.y + 2}
                    fontSize={6}
                    textAnchor="middle"
                    fill="#154b3f"
                  >
                    {t.d}
                  </SvgText>
                  <SvgText
                    x={t.inner.x}
                    y={t.inner.y + 2}
                    fontSize={6}
                    textAnchor="middle"
                    fill="#6044ad"
                  >
                    {180 - t.d}
                  </SvgText>
                </>
              )}
            </G>
          ))}
          <Path
            d={'M30 141 L160 141 L' + ray.x + ' ' + ray.y}
            fill="none"
            stroke="#183d36"
            strokeWidth={2}
          />
          <Line
            x1={160}
            y1={141}
            x2={probe.x}
            y2={probe.y}
            stroke="#704eac"
            strokeWidth={2}
            strokeDasharray="3 2"
          />
          <Circle cx={160} cy={141} r={2} fill="#183d36" />
        </Svg>
      </View>
      <Text style={ui.body}>
        One ray points left. The second rises to the right. Move the dashed
        probe until it meets the second ray.
      </Text>
      <Text style={ui.label}>Scale to explore</Text>
      <View style={ui.row}>
        {(['outer', 'inner'] as const).map((s) => (
          <Action
            key={s}
            selected={scale === s}
            onPress={() => {
              setScale(s);
              setV(0);
            }}
          >
            {s === 'outer' ? 'Outer · zero at left' : 'Inner · zero at right'}
          </Action>
        ))}
      </View>
      <View style={ui.row}>
        {[-10, -1, 1, 10].map((n) => (
          <Action
            key={n}
            label={
              'Move probe ' +
              (n > 0 ? 'forward ' : 'back ') +
              Math.abs(n) +
              ' degrees'
            }
            onPress={() => setV((old) => Math.min(180, Math.max(0, old + n)))}
          >
            {(n > 0 ? '+' : '') + n + '°'}
          </Action>
        ))}
      </View>
      <Notice>{probeSummary(v, scale, target)}</Notice>
    </View>
  );
}
function Rain({
  spec,
  work,
  onChange,
}: { spec: Extract<Instrument, { kind: 'rainfall' }> } & InstrumentProps) {
  const { bars, maximum, summary } = rainfallView(spec, work);
  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.label}>
        My rainfall chart
      </Text>
      <Text style={ui.body}>
        Your readings in inches, on a scale from 0 to {maximum}.
      </Text>
      <View
        style={ui.stack}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {bars.map((b) => (
          <View
            key={b.season}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Text style={[ui.small, { flex: 1 }]}>{b.season}</Text>
            <View
              style={{
                flex: 2,
                height: 12,
                backgroundColor: '#eef2ee',
                borderRadius: 3,
              }}
            >
              <View
                style={{
                  width: `${(100 * b.value) / maximum}%`,
                  height: '100%',
                  backgroundColor: '#655295',
                  borderRadius: 3,
                }}
              />
            </View>
            <Text style={[ui.small, { minWidth: 26 }]}>{b.value}</Text>
          </View>
        ))}
      </View>
      <Text style={ui.small}>{summary}</Text>
      <Field
        label="What changes across the seasons? Compare two readings."
        value={work.fields.seasonalComparison || ''}
        onChange={(text) =>
          onChange({
            ...work,
            fields: { ...work.fields, seasonalComparison: text },
          })
        }
      />
    </View>
  );
}
function Melody({
  spec,
  work,
  playAudio,
  stopAudio,
}: { spec: Extract<Instrument, { kind: 'melody' }> } & InstrumentProps) {
  const player = useLearnerMelody(spec, work, playAudio, stopAudio);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') player.halt();
    });
    return () => sub.remove();
  }, [player.halt]);
  return (
    <View style={ui.card}>
      <Text accessibilityRole="header" style={ui.label}>
        Hear your work
      </Text>
      <Text style={ui.body}>
        {spec.mode === 'names'
          ? 'Write four notes in your revision field. Play the original opening followed by your own ending.'
          : 'Enter four scale degrees for each line. Play either line in equal quarter notes.'}
      </Text>
      <View style={ui.row}>
        {spec.parts.map((part) => (
          <Action key={part.field} onPress={() => void player.audition(part)}>
            {'Play ' + part.label}
          </Action>
        ))}
        <Action onPress={player.stop}>Stop my playback</Action>
      </View>
      {!!player.message && <Notice>{player.message}</Notice>}
    </View>
  );
}
function Evidence({
  spec,
  studio,
  work,
  onChange,
}: { spec: Extract<Instrument, { kind: 'evidence' }> } & InstrumentProps) {
  const [open, setOpen] = useState(false);
  const e = useSourceEvidence(studio, spec, work, onChange);
  return (
    <View style={ui.card}>
      <Action selected={open} onPress={() => setOpen(!open)}>
        {(open ? 'Close source evidence' : 'Mark source evidence') +
          (e.marks.length ? ' (' + e.marks.length + ')' : '')}
      </Action>
      {open && (
        <>
          <Text style={ui.label}>Choose a source line</Text>
          <View style={ui.row}>
            {e.lines.map((l, i) => (
              <Action
                key={i}
                label={'Line ' + (i + 1) + '. ' + l.text}
                selected={i === e.index}
                onPress={() => e.selectLine(i)}
              >
                {'Line ' + (i + 1)}
              </Action>
            ))}
          </View>
          {e.line && (
            <>
              <Text selectable style={ui.body}>
                {e.line.text}
              </Text>
              <Field
                label="Exact words (optional)"
                value={e.phrase}
                onChange={(s) => e.setPhrase(s)}
              />
              <Text style={ui.small}>
                Copy or type words from this line. Leave the field empty to mark
                the whole line.
              </Text>
              {e.occurrences.length > 1 && (
                <>
                  <Text style={ui.label}>Which occurrence?</Text>
                  <View style={ui.row}>
                    {e.occurrences.map((v, i) => (
                      <Action
                        key={v}
                        selected={e.at === v || (i === 0 && e.at < 0)}
                        onPress={() => e.setPhrase(e.phrase, v)}
                      >
                        {'Occurrence ' + (i + 1)}
                      </Action>
                    ))}
                  </View>
                </>
              )}
              <Action onPress={e.add}>Add to my evidence</Action>
            </>
          )}
          {!!e.status && <Notice>{e.status}</Notice>}
          {e.marks.map((m, i) => (
            <View
              key={m.sourceIndex + ':' + m.start + ':' + m.end}
              style={ui.stack}
            >
              <Text style={ui.body}>
                {'Line ' + e.lineNumber(m) + ' · “' + m.quote + '”'}
              </Text>
              <Field
                label={'My note about passage ' + (i + 1)}
                value={m.note}
                onChange={(s) => e.note(i, s)}
              />
              <Action onPress={() => e.remove(i)}>
                {'Remove passage ' + (i + 1)}
              </Action>
            </View>
          ))}
        </>
      )}
    </View>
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
