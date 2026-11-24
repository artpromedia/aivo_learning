import { ScreenBrand } from './AivoBrand';
import * as React from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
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
import { nativeAssets } from '../reference/nativeAssets';

function Button({
  label,
  press,
  disabled = false,
  selected,
  primary = false,
  spoken,
}: {
  label: string;
  press: () => void;
  disabled?: boolean;
  selected?: boolean;
  primary?: boolean;
  spoken?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken || label}
      accessibilityState={{
        disabled,
        ...(selected === undefined ? {} : { selected }),
      }}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [
        s.button,
        selected && s.selected,
        primary && s.primary,
        pressed && s.pressed,
        disabled && s.disabled,
      ]}
    >
      <Text style={[s.buttonText, primary && s.onPrimary]}>{label}</Text>
    </Pressable>
  );
}
function Banner() {
  return (
    <View style={s.banner}>
      <Image
        source={nativeAssets['/aivo-studios/schoolyard.webp']}
        style={s.heroArt}
        resizeMode="cover"
        accessible={false}
      />
      <View style={s.heroCopy}>
        <Text style={s.heroKicker}>{FIELD_SCOPE}</Text>
        <Text accessibilityRole="header" style={s.heroTitle}>
          {FIELD_TITLE}
        </Text>
      </View>
    </View>
  );
}
function Nav({
  onToday,
  onHomework,
  onExit,
}: { onToday?: () => void } & Pick<SharedFieldProps, 'onHomework' | 'onExit'>) {
  return (
    <View style={s.row}>
      {onToday && <Button label="Today" press={onToday} />}
      {onHomework && <Button label="Homework helper" press={onHomework} />}
      {onExit && <Button label="All learning studios" press={onExit} />}
    </View>
  );
}
function Status({
  session,
  status,
}: {
  session: FieldNotesController;
  status: SaveState;
}) {
  return (
    <View style={s.block}>
      <Text style={s.muted}>{saveText[status]}</Text>
      {(status === 'save-error' || status === 'load-error') && (
        <Button label="Try again" press={session.retry} />
      )}
    </View>
  );
}
function Result({ text }: { text: string }) {
  const previous = React.useRef(text);
  React.useEffect(() => {
    if (Platform.OS === 'ios' && text && text !== previous.current)
      AccessibilityInfo.announceForAccessibility(text);
    previous.current = text;
  }, [text]);
  return text ? (
    <Text accessibilityLiveRegion="polite" style={s.cue}>
      {text}
    </Text>
  ) : null;
}
export function TodayScreen({
  session,
  onOpenLesson,
  onExit,
  onHomework,
}: TodayScreenProps) {
  const { draft: d, status } = React.useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const t = todayState(d),
    busy = status === 'loading' || status === 'load-error';
  return (
    <ScrollView contentContainerStyle={s.page}>
      <ScreenBrand />
      <Nav onHomework={onHomework} onExit={onExit} />
      <Text accessibilityRole="header" style={s.title}>
        Today
      </Text>
      <Banner />
      <View style={s.card}>
        {busy ? (
          <Status session={session} status={status} />
        ) : (
          <>
            <Text style={s.body}>{t.prompt}</Text>
            <Button primary label={t.action} press={onOpenLesson} />
            <Text accessibilityRole="header" style={s.h2}>
              {t.title}
            </Text>
            <Text style={s.body}>
              {d.days.length
                ? 'Marked: ' + dayText(d.days) + '.'
                : 'Mark the readings that support your thinking.'}
            </Text>
            {Boolean(d.note) && <Text style={s.body}>{d.note}</Text>}
            {d.hints > 0 && (
              <Text style={s.muted}>
                You opened a hint during the investigation.
              </Text>
            )}
            {(status === 'saving' || status === 'save-error') && (
              <Status session={session} status={status} />
            )}
          </>
        )}
      </View>
      <Text style={s.muted}>Local practice investigation.</Text>
    </ScrollView>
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
  const { width, fontScale } = useWindowDimensions(),
    wide = width >= 860 && fontScale <= 1.5;
  const note = React.useRef<TextInput>(null),
    transferTitle = React.useRef<React.ComponentRef<typeof Text>>(null);
  const [notice, setNotice] = React.useState('');
  const send = session.dispatch,
    complete = d.phase === 'complete',
    fresh = complete || d.phase === 'transfer';
  const previousPhase = React.useRef(d.phase);
  React.useEffect(() => {
    if (
      d.phase === 'transfer' &&
      previousPhase.current === 'explain' &&
      transferTitle.current
    ) {
      const target = findNodeHandle(transferTitle.current);
      if (target != null) AccessibilityInfo.setAccessibilityFocus(target);
    }
    previousPhase.current = d.phase;
  }, [d.phase]);
  function check() {
    send({ type: 'check' });
    const next = session.getSnapshot().draft;
    if (d.phase === 'explain' && next.phase === 'explain' && !next.note.trim())
      note.current?.focus();
  }
  function toggleDay(day: (typeof readings)[number]['id']) {
    send({ type: 'day', day });
    setNotice(
      (dayText(session.getSnapshot().draft.days) || 'No days') + ' marked.',
    );
  }
  if (status === 'loading' || status === 'load-error')
    return (
      <View style={s.page}>
        <ScreenBrand />
        <Nav onToday={onToday} onExit={onExit} onHomework={onHomework} />
        <Status session={session} status={status} />
      </View>
    );
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={s.page}
    >
      <ScreenBrand />
      <Nav onToday={onToday} onExit={onExit} onHomework={onHomework} />
      <Banner />
      <View style={[s.layout, wide && s.wide]}>
        <View style={[s.card, wide && s.grow]}>
          <Text accessibilityRole="header" style={s.h2}>
            Schoolyard temperatures
          </Text>
          <Text style={s.body}>
            Mark two days when the shade was cooler than the sun.
          </Text>
          <View style={s.row}>
            {(['graph', 'table'] as const).map((v) => (
              <Button
                key={v}
                label={v === 'graph' ? 'Graph' : 'Table'}
                selected={d.view === v}
                press={() => send({ type: 'view', view: v })}
              />
            ))}
          </View>
          {d.view === 'graph' ? (
            <View>
              <Text style={s.muted}>Temperature (°C) · Shade, then sun</Text>
              <View style={s.chart}>
                <View
                  style={s.axis}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                >
                  {[30, 20, 10, 0].map((value) => (
                    <Text key={value} style={s.axisValue}>
                      {value}
                    </Text>
                  ))}
                </View>
                {readings.map((r) => (
                  <Pressable
                    key={r.id}
                    accessibilityRole="togglebutton"
                    accessibilityLabel={dayLabel(r)}
                    accessibilityState={{ checked: d.days.includes(r.id) }}
                    onPress={() => toggleDay(r.id)}
                    style={({ pressed }) => [s.graphDay, pressed && s.pressed]}
                  >
                    <View
                      style={s.bars}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    >
                      {(['shade', 'sun'] as const).map((kind) => (
                        <View
                          key={kind}
                          style={[s.barUnit, { height: (r[kind] / 30) * 108 }]}
                        >
                          <Text allowFontScaling={false} style={s.barValue}>
                            {r[kind]}°
                          </Text>
                          <View
                            style={[s.bar, kind === 'shade' ? s.shade : s.sun]}
                          />
                        </View>
                      ))}
                    </View>
                    <Text
                      style={[s.dayName, d.days.includes(r.id) && s.selected]}
                    >
                      {d.days.includes(r.id) ? '☑' : '☐'} {r.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <View style={s.block}>
              <Text style={s.muted}>Day · Shade · Sun (°C)</Text>
              {readings.map((r) => (
                <Button
                  key={r.id}
                  label={r.name + '   ' + r.shade + '°   ' + r.sun + '°'}
                  spoken={dayLabel(r)}
                  selected={d.days.includes(r.id)}
                  press={() => toggleDay(r.id)}
                />
              ))}
            </View>
          )}
          <View style={s.row}>
            <Button
              label={
                !d.hints
                  ? 'Give me a hint'
                  : d.hints < hints.length
                    ? 'Give me another hint'
                    : 'Read the hint again'
              }
              press={() => send({ type: 'hint' })}
            />
            <Button
              label="Undo mark"
              disabled={!d.undo.length}
              press={() => {
                send({ type: 'undo' });
                setNotice(
                  'Mark undone. ' +
                    (dayText(session.getSnapshot().draft.days) || 'No days') +
                    ' selected.',
                );
              }}
            />
          </View>
          <Result text={d.hints ? hints[d.hints - 1] : ''} />
          {Boolean(notice) && (
            <Text accessibilityLiveRegion="polite" style={s.muted}>
              {notice}
            </Text>
          )}
        </View>
        <View style={[s.noteCard, wide && s.grow]}>
          <Text accessibilityRole="header" style={s.noteHeading}>
            My field notes
          </Text>
          <View style={s.noteBody}>
            <Text style={s.label}>My evidence</Text>
            <Text style={s.muted}>
              {dayText(d.days) || 'No days marked yet.'}
            </Text>
            <Text style={s.label}>What did you notice?</Text>
            <TextInput
              accessibilityLabel="What did you notice?"
              ref={note}
              style={[s.input, s.multiline]}
              multiline
              textAlignVertical="top"
              maxLength={FIELD_NOTE_LIMIT}
              placeholder="I noticed that…"
              placeholderTextColor="#626463"
              value={d.note}
              onChangeText={(text) => send({ type: 'note', text })}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: d.builder }}
              onPress={() => send({ type: 'builder' })}
              style={s.button}
            >
              <Text style={s.buttonText}>
                {d.builder
                  ? 'Close sentence choices'
                  : 'Build a sentence with choices'}
              </Text>
            </Pressable>
            {d.builder && (
              <View style={s.block}>
                <Text style={s.label}>
                  On the days I marked, the shade was…
                </Text>
                {comparisons.map((c) => (
                  <Button
                    key={c.id}
                    label={c.label + '.'}
                    selected={d.relation === c.id}
                    press={() => send({ type: 'relation', choice: c.id })}
                  />
                ))}
              </View>
            )}
            {!fresh && (
              <Button
                primary
                label={
                  d.phase === 'explain'
                    ? 'Try a new reading'
                    : 'Check my evidence'
                }
                press={check}
              />
            )}
            <Result text={d.feedback} />
            {revisionMade(d) && d.before && (
              <View style={s.history}>
                <Text accessibilityRole="header" style={s.label}>
                  Before and after
                </Text>
                <Text style={s.body}>
                  First check · {artifactText(d.before)}
                </Text>
                <Text style={s.body}>Now · {artifactText(d)}</Text>
              </View>
            )}
            {fresh && (
              <View style={s.transfer}>
                <Text
                  ref={transferTitle}
                  accessible
                  accessibilityRole="header"
                  style={s.h2}
                >
                  A new day at the schoolyard
                </Text>
                <Text style={s.body}>Thursday · Shade 20°C · Sun 20°C</Text>
                <Text style={s.label}>What do these readings show?</Text>
                {comparisons.map((c) => (
                  <Button
                    key={c.id}
                    label={
                      c.id === 'equal'
                        ? 'The temperatures were the same.'
                        : 'The shade was ' + c.id + '.'
                    }
                    disabled={complete}
                    selected={d.transferChoice === c.id}
                    press={() => send({ type: 'transferChoice', choice: c.id })}
                  />
                ))}
                <Text style={s.label}>How many degrees apart were they?</Text>
                <TextInput
                  style={s.input}
                  accessibilityLabel="Difference in degrees Celsius"
                  keyboardType="decimal-pad"
                  maxLength={8}
                  editable={!complete}
                  value={d.difference}
                  onChangeText={(text) => send({ type: 'difference', text })}
                />
                {!complete && (
                  <Button
                    primary
                    label="Check the new reading"
                    press={() => send({ type: 'checkTransfer' })}
                  />
                )}
                <Result text={d.transferFeedback} />
              </View>
            )}
            <Status session={session} status={status} />
          </View>
        </View>
      </View>
      <Button
        label={complete ? 'Return to Today' : 'Take a break'}
        press={onToday}
      />
      <Text style={s.muted}>Local practice investigation.</Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
    backgroundColor: '#f8f8f5',
    flexGrow: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  block: { gap: 6 },
  layout: { gap: 14 },
  wide: { flexDirection: 'row', alignItems: 'flex-start' },
  grow: { flex: 1 },
  banner: {
    backgroundColor: '#193f38',
    minHeight: 160,
    borderRadius: 17,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  heroArt: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: '54%',
    height: '100%',
  },
  heroCopy: {
    width: '67%',
    backgroundColor: '#193f38',
    padding: 16,
    borderTopRightRadius: 17,
    borderBottomRightRadius: 17,
    gap: 7,
  },
  heroKicker: { color: '#e2f3e7', fontSize: 13, fontWeight: '600' },
  heroTitle: { color: '#fff', fontSize: 26, fontWeight: '700' },
  title: { fontSize: 30, fontWeight: '700', color: '#262638' },
  card: {
    backgroundColor: 'white',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#d8d9d4',
    padding: 15,
    gap: 12,
  },
  noteCard: {
    backgroundColor: 'white',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#d8d9d4',
    overflow: 'hidden',
  },
  noteHeading: {
    backgroundColor: '#efeaf6',
    padding: 15,
    color: '#3e3450',
    fontWeight: '700',
    fontSize: 21,
  },
  noteBody: { padding: 15, gap: 9 },
  h2: { fontSize: 21, fontWeight: '600', color: '#262638' },
  label: { fontWeight: '600', fontSize: 16, color: '#282d30' },
  body: { fontSize: 16, color: '#292e31' },
  muted: { fontSize: 14, color: '#515b59' },
  button: {
    borderWidth: 1,
    borderColor: '#9aa59e',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  buttonText: { color: '#433653', fontSize: 15, fontWeight: '600' },
  selected: { backgroundColor: '#e9e2f3', color: '#3d2f57' },
  primary: { backgroundColor: '#5b419b', borderColor: '#5b419b' },
  onPrimary: { color: 'white' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.75 },
  cue: {
    backgroundColor: '#eef4ed',
    color: '#263f33',
    padding: 10,
    borderRadius: 8,
    fontSize: 15,
  },
  history: { backgroundColor: '#f3eef7', gap: 4, padding: 10, borderRadius: 8 },
  transfer: {
    backgroundColor: '#fbf4e6',
    gap: 7,
    padding: 11,
    borderRadius: 9,
  },
  input: {
    backgroundColor: '#fdfdfa',
    color: '#262638',
    borderWidth: 1,
    borderColor: '#9899a0',
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    minHeight: 44,
  },
  multiline: { minHeight: 84 },
  chart: { flexDirection: 'row', marginTop: 25, gap: 3 },
  axis: { width: 24, height: 108, justifyContent: 'space-between' },
  axisValue: { fontSize: 10, color: '#515b59' },
  graphDay: { flex: 1, minWidth: 0 },
  bars: {
    height: 108,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#929e97',
  },
  barUnit: { width: '29%', maxWidth: 32 },
  barValue: {
    position: 'absolute',
    top: -18,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 12,
    color: '#24342d',
    fontWeight: '600',
  },
  bar: { flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  shade: { backgroundColor: '#488978' },
  sun: { backgroundColor: '#d9983e' },
  dayName: {
    fontSize: 12,
    minHeight: 36,
    paddingTop: 5,
    textAlign: 'center',
    color: '#27352e',
  },
});
