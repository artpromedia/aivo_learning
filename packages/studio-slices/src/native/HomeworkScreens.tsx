import { BrandProvided, ScreenBrand } from './AivoBrand';
import * as React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import {
  allowedHomeworkPreview,
  type HomeworkMedia,
  type HomeworkScreenProps,
  type HWPoint,
} from '../core/homework';
import { useHomework, type HomeworkPanelProps } from '../core/useHomework';

function Button({
  title,
  onPress,
  primary = false,
  disabled = false,
  selected,
}: {
  title: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        (primary || selected) && styles.primary,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, (primary || selected) && styles.white]}>
        {title}
      </Text>
    </Pressable>
  );
}
function Picture({ media }: { media?: HomeworkMedia }) {
  if (!media) return null;
  return allowedHomeworkPreview(media.previewUri) ? (
    <Image
      accessible
      accessibilityLabel={media.label}
      source={{ uri: media.previewUri }}
      resizeMode="contain"
      style={styles.photo}
    />
  ) : (
    <Text style={styles.note}>{media.label}</Text>
  );
}
function Drawing({
  lines,
  onStroke,
}: {
  lines: HWPoint[][];
  onStroke: (line: HWPoint[]) => void;
}) {
  const size = React.useRef({ width: 1, height: 1 }),
    stroke = React.useRef<HWPoint[]>([]),
    [preview, show] = React.useState<HWPoint[]>([]);
  const pos = (event: GestureResponderEvent) => ({
    x: Math.max(
      0,
      Math.min(1, event.nativeEvent.locationX / size.current.width),
    ),
    y: Math.max(
      0,
      Math.min(1, event.nativeEvent.locationY / size.current.height),
    ),
  });
  const reset = () => {
    stroke.current = [];
    show([]);
  };
  return (
    <View
      accessible
      accessibilityLabel="Optional drawing pad. Type or dictate a description in the step field for an equivalent response."
      style={styles.pad}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        size.current = {
          width: Math.max(width, 1),
          height: Math.max(height, 1),
        };
      }}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        stroke.current = [pos(e)];
        show(stroke.current);
      }}
      onResponderMove={(e) => {
        stroke.current = [...stroke.current, pos(e)];
        show(stroke.current);
      }}
      onResponderRelease={() => {
        if (stroke.current.length) onStroke(stroke.current);
        reset();
      }}
      onResponderTerminate={reset}
    >
      <View
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 500 140"
          preserveAspectRatio="none"
        >
          {[...lines, preview].map((line, i) =>
            line.length === 1 ? (
              <Circle
                key={i}
                cx={line[0].x * 500}
                cy={line[0].y * 140}
                r={1.6}
                fill="#6044ad"
              />
            ) : (
              <Polyline
                key={i}
                points={line.map((p) => p.x * 500 + ',' + p.y * 140).join(' ')}
                stroke="#6044ad"
                strokeWidth={3}
                strokeLinecap="round"
                fill="none"
              />
            ),
          )}
        </Svg>
      </View>
    </View>
  );
}
function Layout({ children }: { children: React.ReactNode }) {
  const wide = useWindowDimensions().width >= 760;
  return (
    <>
      <ScreenBrand />
      <View style={[styles.layout, wide && styles.wide]}>{children}</View>
    </>
  );
}
export function HomeworkIntakeScreen({
  controller: c,
  view: { session: s, status, busy },
}: HomeworkPanelProps) {
  return (
    <Layout>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.h2}>
          Bring one question
        </Text>
        <Text style={styles.fieldLabel}>Question to confirm</Text>
        <TextInput
          accessibilityLabel="Question to confirm"
          multiline
          value={s.draft}
          onChangeText={c.writeQuestion}
          placeholder="Type the question or correct its transcription."
          placeholderTextColor="#5d5b6b"
          style={styles.input}
        />
        <View style={styles.actions}>
          {c.ports.capturePhoto && (
            <Button
              title="Add an assignment photo"
              onPress={() => void c.photo('assignment')}
              disabled={busy}
            />
          )}
          <Button
            title="This is my question"
            onPress={() => void c.confirm()}
            primary
            disabled={busy}
          />
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {busy ? 'Preparing question…' : status}
        </Text>
      </View>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.h2}>
          Original for comparison
        </Text>
        <Picture media={s.source.photo} />
        <Text style={styles.quote}>
          {s.source.original ||
            'Your original wording will stay here once you confirm.'}
        </Text>
      </View>
    </Layout>
  );
}
export function HomeworkWorkbenchScreen({
  controller: c,
  view: { session: s, status, busy, cue },
}: HomeworkPanelProps) {
  const [ask, setAsk] = React.useState(''),
    [draw, setDraw] = React.useState(false),
    step = c.selectedStep;
  const send = () => {
    if (!ask.trim() || busy) return;
    void c.coach('ask', ask);
    setAsk('');
  };
  React.useEffect(() => setAsk(''), [step.id]);
  if (s.phase !== 'work' || !s.confirmed) return null;
  return (
    <Layout>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.h2}>
          My work
        </Text>
        <Text style={styles.quote}>{s.confirmed?.text}</Text>
        <View style={styles.actions}>
          {s.steps.map((x, i) => (
            <Button
              key={x.id}
              title={'Step ' + (i + 1)}
              selected={s.selected === x.id}
              onPress={() => c.select(x.id)}
            />
          ))}
        </View>
        <Text style={styles.fieldLabel}>
          Show what you tried in your own way
        </Text>
        <TextInput
          accessibilityLabel="Show what you tried in your own way"
          value={step.text}
          onChangeText={c.writeStep}
          multiline
          style={styles.input}
        />
        {step.prior && step.prior.revision !== step.revision && (
          <View>
            <Text style={styles.fieldLabel}>Earlier checked work</Text>
            <Text style={styles.note}>
              {step.prior.text || 'Non-text work'} · {step.prior.ink.length}{' '}
              drawn marks
            </Text>
            <Picture media={step.prior.photo} />
          </View>
        )}
        <View style={styles.actions}>
          <Button
            title={draw ? 'Close drawing pad' : 'Draw your step'}
            onPress={() => setDraw(!draw)}
          />
          {c.ports.capturePhoto && (
            <Button
              title="Add a work photo"
              disabled={busy}
              onPress={() => void c.photo('work')}
            />
          )}
        </View>
        {draw && (
          <View key={step.id}>
            <Drawing lines={step.ink} onStroke={c.addStroke} />
            <Button
              title="Undo last mark"
              disabled={!step.ink.length}
              onPress={c.undoStroke}
            />
          </View>
        )}
        <Picture media={step.photo} />
        <View style={styles.actions}>
          <Button
            title="Check this step"
            onPress={() => void c.coach('check')}
            disabled={busy}
            primary
          />
          <Button title="Add a step" onPress={c.addStep} />
          <Button title="Edit question" onPress={c.editQuestion} />
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {busy ? 'Working…' : status}
        </Text>
      </View>
      <View style={[styles.panel, styles.coach]}>
        <Text accessibilityRole="header" style={styles.h2}>
          Your coach
        </Text>
        <Text accessibilityLiveRegion="polite" style={styles.cue}>
          {cue}
        </Text>
        <View style={styles.actions}>
          <Button
            title="Give me a hint"
            disabled={busy}
            onPress={() => void c.coach('hint')}
          />
          {s.hintLevel > 0 && (
            <Text style={styles.note}>Hint {s.hintLevel} of 3</Text>
          )}
        </View>
        <Text style={styles.fieldLabel}>Ask about your step</Text>
        <TextInput
          accessibilityLabel="Ask about your step"
          value={ask}
          onChangeText={setAsk}
          maxLength={320}
          onSubmitEditing={send}
          returnKeyType="send"
          style={[styles.input, styles.shortInput]}
        />
        <Button title="Ask" disabled={busy || !ask.trim()} onPress={send} />
      </View>
    </Layout>
  );
}
export function HomeworkScreen(props: HomeworkScreenProps = {}) {
  const panel = useHomework(props);
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.frame}
    >
      <ScreenBrand />
      <Text style={styles.note}>
        {props.ports?.requestCue
          ? 'Connected homework helper'
          : 'Interactive preview · local coaching cues'}
      </Text>
      <Text accessibilityRole="header" style={styles.h1}>
        Homework helper
      </Text>
      <BrandProvided>
        {panel.view.session.phase === 'intake' ? (
          <HomeworkIntakeScreen {...panel} />
        ) : (
          <HomeworkWorkbenchScreen
            {...panel}
            key={panel.view.session.confirmed?.itemId}
          />
        )}
      </BrandProvided>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  frame: { padding: 18, backgroundColor: '#f8f7f3', gap: 10, flexGrow: 1 },
  layout: { gap: 12, alignItems: 'stretch' },
  wide: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#dbd8e2',
    borderRadius: 16,
    backgroundColor: 'white',
    padding: 17,
    gap: 9,
  },
  h1: { fontSize: 32, fontWeight: '700', color: '#28263b' },
  h2: { fontSize: 20, fontWeight: '700', color: '#28263b' },
  note: { color: '#555369', fontSize: 14 },
  fieldLabel: { color: '#28263b', fontWeight: '600', fontSize: 16 },
  quote: {
    color: '#342c42',
    backgroundColor: '#f4f1f8',
    borderLeftWidth: 3,
    borderLeftColor: '#a497ba',
    padding: 10,
    fontSize: 17,
  },
  actions: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  button: {
    alignSelf: 'flex-start',
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderColor: '#b0a9bb',
    borderWidth: 1,
    backgroundColor: 'white',
  },
  buttonText: { color: '#382e50', fontSize: 15, fontWeight: '600' },
  primary: { backgroundColor: '#6044ad', borderColor: '#6044ad' },
  white: { color: 'white' },
  disabled: { opacity: 0.55 },
  input: {
    minHeight: 86,
    color: '#28263b',
    fontSize: 17,
    padding: 10,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#a9a3b2',
    backgroundColor: 'white',
    borderRadius: 8,
  },
  shortInput: { minHeight: 44 },
  coach: { backgroundColor: '#f2f8f5', borderColor: '#bcd7cf' },
  cue: {
    fontSize: 18,
    color: '#24483f',
    borderLeftWidth: 3,
    borderLeftColor: '#22685d',
    paddingLeft: 10,
  },
  photo: { width: '100%', height: 180 },
  pad: {
    height: 140,
    width: '100%',
    backgroundColor: '#fcfbff',
    borderWidth: 1,
    borderColor: '#a79eae',
    borderRadius: 8,
    overflow: 'hidden',
  },
});
