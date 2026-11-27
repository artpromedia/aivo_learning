import * as React from "react";
import { Pressable, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { Text, TextInput } from "./ApprovedType";
import type { ClientStep } from "@aivo/lesson-shell/client";

interface SubjectResponseProps {
  kind: NonNullable<ClientStep["subjectResponseKind"]>;
  disabled: boolean;
  inputRef?: React.Ref<TextInput>;
  onCheck: (text: string) => Promise<unknown>;
}

export function SubjectResponse({ kind, disabled, onCheck, inputRef }: SubjectResponseProps) {
  const t = useTranslations("subjectResponse");
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const pending = React.useRef(false);
  const rhythm = kind === "rhythm_pattern";
  const locked = disabled || sending;
  const ready = !locked && (rhythm ? /^[01]+$/.test(text) : Boolean(text.trim()));
  async function submit() {
    if (!ready || pending.current) return;
    pending.current = true;
    setSending(true);
    try {
      await onCheck(text);
    } finally {
      pending.current = false;
      setSending(false);
    }
  }
  function button(key: string, act: () => void, unavailable = locked) {
    return <Pressable accessibilityRole="button" accessibilityState={{ disabled: unavailable }} disabled={unavailable}
      style={{ minHeight: 44, padding: 8, justifyContent: "center" }} onPress={act}><Text style={{ color: C.primary }}>{t(key)}</Text></Pressable>;
  }
  return <View style={{ gap: 8 }}>
    <Text>{t(kind)}</Text>
    <TextInput ref={inputRef} accessibilityLabel={t(kind)} value={text} editable={!locked} onChangeText={setText}
      multiline={!rhythm} autoCapitalize="none" autoCorrect={false}
      style={{ minHeight: 48, padding: 8, color: C.ink, borderColor: C.border, borderWidth: 1 }} />
    {rhythm && <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {button("beat", () => setText(value => value + "1"))}
      {button("rest", () => setText(value => value + "0"))}
      {button("undo", () => setText(value => value.slice(0, -1)), locked || !text)}
    </View>}
    {button("submit", () => void submit(), !ready)}
  </View>;
}
