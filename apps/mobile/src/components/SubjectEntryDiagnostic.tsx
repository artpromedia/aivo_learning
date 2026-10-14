import * as React from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { useSubjectEntryDiagnostic } from "@/lib/lesson-shell/useSubjectEntryDiagnostic";
import { ScanTarget } from "@mobile/components/SwitchScan";

export function SubjectEntryDiagnostic({ sessionId }: { sessionId: string }) {
  const { entry, error, saving, retry, submit } =
    useSubjectEntryDiagnostic(sessionId);
  const [open, setOpen] = React.useState(false);
  const [work, setWork] = React.useState("");
  const [assistance, setAssistance] = React.useState<
    "independent" | "supported" | "partner_transcribed"
  >("independent");
  const input = React.useRef<TextInput>(null);
  return (
    <View
      style={{ padding: 12, marginVertical: 8 }}
      accessibilityLabel="Optional subject entry check"
    >
      <Text>
        This check does not establish a skill level. You can keep learning with
        support.
      </Text>
      {error && (
        <>
          <Text accessibilityRole="alert">
            Entry check could not be saved or loaded.
          </Text>
          <ScanTarget label="Retry entry check" onActivate={retry}>
            <Pressable accessibilityRole="button" onPress={retry}>
              <Text>Retry</Text>
            </Pressable>
          </ScanTarget>
        </>
      )}
      {entry?.status === "COMPLETED" ? (
        <Text accessibilityRole="alert">
          Work sample saved for review. No grade or diagnosis has been assigned.
        </Text>
      ) : (
        <>
          <ScanTarget
            label="Optional one-task check"
            onActivate={() => setOpen(!open)}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpen(!open)}
            >
              <Text>Optional one-task check</Text>
            </Pressable>
          </ScanTarget>
          {open && entry && (
            <>
              <Text>{entry.objective}</Text>
              <Text>{entry.prompt}</Text>
              <Text>{entry.accommodationRule}</Text>
              <ScanTarget
                label="Work sample or transcription"
                onActivate={() => input.current?.focus()}
              >
                <TextInput
                  ref={input}
                  accessibilityLabel="Work sample or transcription"
                  multiline
                  maxLength={4000}
                  value={work}
                  onChangeText={setWork}
                />
              </ScanTarget>
              {(
                [
                  ["independent", "I responded without help"],
                  ["supported", "I used help"],
                  ["partner_transcribed", "A partner transcribed my response"],
                ] as const
              ).map(([mode, label]) => (
                <ScanTarget
                  key={mode}
                  label={label}
                  onActivate={() => setAssistance(mode)}
                >
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: assistance === mode }}
                    onPress={() => setAssistance(mode)}
                  >
                    <Text>{label}</Text>
                  </Pressable>
                </ScanTarget>
              ))}
              <ScanTarget
                label="Save for review"
                enabled={!saving && !!work.trim()}
                onActivate={() => void submit(work, assistance)}
              >
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || !work.trim()}
                  onPress={() => void submit(work, assistance)}
                >
                  <Text>{saving ? "Saving…" : "Save for review"}</Text>
                </Pressable>
              </ScanTarget>
            </>
          )}
        </>
      )}
    </View>
  );
}
