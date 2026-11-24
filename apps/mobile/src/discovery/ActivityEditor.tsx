import * as React from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import {
  Body,
  Button,
  Field,
  H2,
  Option,
  color,
  s,
} from "@mobile/preparation/Parts";
import { TextInput } from "@mobile/components/ApprovedType";
import type {
  DiscoveryActivity,
  DiscoveryAnswer,
  DiscoveryPoint,
} from "@aivo/aivo-intelligence-contracts";
import type { DiscoveryWork } from "@mobile/lib/prelearner/secureDraftChunks";
import { chooseId } from "./work";

type Props = {
  activity: DiscoveryActivity;
  work: DiscoveryWork;
  change: (patch: Partial<DiscoveryWork>) => void;
};
function InkPad({
  strokes,
  save,
}: {
  strokes: DiscoveryPoint[][];
  save: (value: DiscoveryPoint[][]) => void;
}) {
  const [size, setSize] = React.useState({ width: 1, height: 1 });
  const line = React.useRef<DiscoveryPoint[]>([]);
  const [preview, setPreview] = React.useState<DiscoveryPoint[]>([]);
  const count = strokes.reduce((sum, stroke) => sum + stroke.length, 0);
  const point = (e: GestureResponderEvent) => ({
    x: Math.min(1, Math.max(0, e.nativeEvent.locationX / size.width)),
    y: Math.min(1, Math.max(0, e.nativeEvent.locationY / size.height)),
  });
  const finish = () => {
    if (line.current.length) save([...strokes, line.current]);
    line.current = [];
    setPreview([]);
  };
  return (
    <View style={{ gap: 6 }}>
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.pad}
        onLayout={(e) => setSize(e.nativeEvent.layout)}
        onStartShouldSetResponder={() => strokes.length < 128 && count < 4096}
        onResponderGrant={(e) => {
          line.current = [point(e)];
          setPreview(line.current);
        }}
        onResponderMove={(e) => {
          if (line.current.length >= Math.min(512, 4096 - count)) return;
          line.current = [...line.current, point(e)];
          setPreview(line.current);
        }}
        onResponderTerminationRequest={() => false}
        onResponderRelease={finish}
        onResponderTerminate={finish}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${size.width} ${size.height}`}
          >
            {[...strokes, preview]
              .filter((v) => v.length)
              .map((stroke, index) =>
                stroke.length === 1 ? (
                  <Circle
                    key={index}
                    cx={stroke[0].x * size.width}
                    cy={stroke[0].y * size.height}
                    r={2}
                    fill={color.purple}
                  />
                ) : (
                  <Path
                    key={index}
                    d={stroke
                      .map(
                        (p, i) =>
                          `${i ? "L" : "M"}${p.x * size.width} ${p.y * size.height}`,
                      )
                      .join(" ")}
                    stroke={color.purple}
                    strokeWidth={3}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ),
              )}
          </Svg>
        </View>
      </View>
      {strokes.length > 0 && (
        <Button
          label="Undo last stroke"
          act={() => save(strokes.slice(0, -1))}
        />
      )}
      {(strokes.length >= 128 || count >= 4096) && (
        <Body>
          The drawing space is full. You can undo a stroke or describe the rest
          below.
        </Body>
      )}
    </View>
  );
}

export function ActivityEditor({ activity, work, change }: Props) {
  const task = activity.interaction;
  const answer = work.answer;
  const set = (value: DiscoveryAnswer) => change({ answer: value });
  if (task.kind === "choice" || task.kind === "highlight") {
    const items = task.kind === "choice" ? task.options : task.segments;
    const selected = answer?.kind === task.kind ? answer.selected : [];
    return (
      <View style={styles.stack}>
        <Body>
          {task.kind === "highlight"
            ? "Select the parts of the passage you want to use."
            : task.maxSelections === 1
              ? "Choose one response."
              : `Choose ${task.minSelections} to ${task.maxSelections} responses.`}
        </Body>
        {items.map((o) => (
          <Option
            key={o.id}
            label={o.label}
            checked={selected.includes(o.id)}
            radio={task.maxSelections === 1}
            disabled={
              !selected.includes(o.id) &&
              task.maxSelections > 1 &&
              selected.length >= task.maxSelections
            }
            act={() =>
              set({
                kind: task.kind,
                selected: chooseId(selected, o.id, task.maxSelections),
              })
            }
          />
        ))}
      </View>
    );
  }
  if (task.kind === "number" || task.kind === "numberLine") {
    const unit = task.unit ? " " + task.unit : "";
    const value =
      work.numberText.trim() === "" ? null : Number(work.numberText);
    const step = task.kind === "numberLine" ? task.step : 1;
    const move = (direction: number) => {
      const next =
        value == null || !Number.isFinite(value)
          ? task.min
          : value + direction * step;
      change({
        numberText: String(
          Number(Math.max(task.min, Math.min(task.max, next)).toFixed(10)),
        ),
        answer: null,
      });
    };
    return (
      <View style={styles.stack}>
        <Body>
          {`From ${task.min} to ${task.max}${unit}.`}
          {task.kind === "numberLine" ? ` Marks are ${step} apart.` : ""}
        </Body>
        {task.kind === "numberLine" && (
          <View style={styles.track} accessible={false}>
            {value != null && Number.isFinite(value) && (
              <View
                style={[
                  styles.dot,
                  {
                    left: `${Math.max(0, Math.min(100, ((value - task.min) / (task.max - task.min)) * 100))}%`,
                  },
                ]}
              />
            )}
          </View>
        )}
        <Body>Your number{unit}</Body>
        <TextInput
          accessibilityLabel={"Your number" + unit}
          value={work.numberText}
          style={s.input}
          maxLength={40}
          keyboardType="numbers-and-punctuation"
          onChangeText={(text) => change({ numberText: text, answer: null })}
        />
        {task.kind === "numberLine" && (
          <View style={s.row}>
            <Button label={`Move back ${step}`} act={() => move(-1)} />
            <Button label={`Move forward ${step}`} act={() => move(1)} />
          </View>
        )}
      </View>
    );
  }
  if (task.kind === "order") {
    const order = answer?.kind === "order" ? answer.ordered : [];
    const move = (index: number, delta: number) => {
      const next = [...order];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      set({ kind: "order", ordered: next });
    };
    return (
      <View style={styles.stack}>
        <Body>
          Choose each part in the order you mean. You can move or remove any
          part.
        </Body>
        {order.map((id, i) => {
          const label = task.items.find((x) => x.id === id)?.label;
          return (
            <View key={id} style={styles.block}>
              <Body>
                {i + 1}. {label}
              </Body>
              <View style={s.row}>
                <Button
                  label={`Move ${label} earlier`}
                  disabled={i === 0}
                  act={() => move(i, -1)}
                />
                <Button
                  label={`Move ${label} later`}
                  disabled={i === order.length - 1}
                  act={() => move(i, 1)}
                />
                <Button
                  label={`Remove ${label}`}
                  act={() =>
                    set({
                      kind: "order",
                      ordered: order.filter((x) => x !== id),
                    })
                  }
                />
              </View>
            </View>
          );
        })}
        {task.items
          .filter((item) => !order.includes(item.id))
          .map((item) => (
            <Button
              key={item.id}
              label={`Add ${item.label}`}
              act={() => set({ kind: "order", ordered: [...order, item.id] })}
            />
          ))}
      </View>
    );
  }
  if (task.kind === "group") {
    const rows = answer?.kind === "group" ? answer.assignments : [];
    return (
      <View style={styles.stack}>
        <Body>Choose where each part belongs.</Body>
        {task.items.map((item) => (
          <View key={item.id} style={styles.block}>
            <H2>{item.label}</H2>
            {task.groups.map((group) => (
              <Option
                key={group.id}
                radio
                label={group.label}
                checked={rows.some(
                  (row) => row.itemId === item.id && row.groupId === group.id,
                )}
                act={() =>
                  set({
                    kind: "group",
                    assignments: [
                      ...rows.filter((row) => row.itemId !== item.id),
                      { itemId: item.id, groupId: group.id },
                    ],
                  })
                }
              />
            ))}
          </View>
        ))}
      </View>
    );
  }
  if (task.kind === "text")
    return (
      <Field
        label="Your response"
        multiline
        maxLength={task.maxLength}
        value={answer?.kind === "text" ? answer.text : ""}
        onChange={(text) => set({ kind: "text", text })}
      />
    );
  if (task.kind === "draw") {
    const strokes = answer?.kind === "draw" ? answer.strokes : [];
    const description =
      answer?.kind === "draw" ? answer.description : undefined;
    return (
      <View style={styles.stack}>
        <Body>Draw in the space or describe your drawing below.</Body>
        <InkPad
          strokes={strokes}
          save={(next) =>
            set({
              kind: "draw",
              strokes: next,
              ...(description ? { description } : {}),
            })
          }
        />
        <Field
          label={task.alternativePrompt}
          multiline
          value={description ?? ""}
          maxLength={4000}
          onChange={(text) =>
            set({
              kind: "draw",
              strokes,
              ...(text ? { description: text } : {}),
            })
          }
        />
      </View>
    );
  }
  const transcript = answer?.kind === "speech" ? answer.transcript : "";
  const mode = answer?.kind === "speech" ? answer.inputMode : "typed";
  return (
    <View style={styles.stack}>
      <Body>{task.alternativePrompt}</Body>
      <Body small>
        Type, use your keyboard’s dictation, or enter words from your
        communication device. Check the words before sending.
      </Body>
      <Field
        label="Your words"
        multiline
        maxLength={4000}
        value={transcript}
        onChange={(text) =>
          set({
            kind: "speech",
            transcript: text,
            inputMode: mode === "confirmed_transcript" ? "typed" : mode,
          })
        }
      />
      <Option
        label="These are words from my communication device"
        checked={mode === "aac"}
        act={() =>
          set({
            kind: "speech",
            transcript,
            inputMode: mode === "aac" ? "typed" : "aac",
          })
        }
      />
      <Option
        label="I checked my dictated words"
        checked={mode === "confirmed_transcript"}
        act={() =>
          set({
            kind: "speech",
            transcript,
            inputMode:
              mode === "confirmed_transcript"
                ? "typed"
                : "confirmed_transcript",
          })
        }
      />
    </View>
  );
}
const styles = StyleSheet.create({
  stack: { gap: 10 },
  block: {
    borderColor: color.edge,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  pad: {
    height: 200,
    borderWidth: 2,
    borderColor: color.purple,
    borderRadius: 12,
    backgroundColor: "white",
  },
  track: {
    height: 4,
    backgroundColor: color.edge,
    marginHorizontal: 10,
    marginVertical: 12,
  },
  dot: {
    position: "absolute",
    top: -5,
    marginLeft: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: color.purple,
  },
});
