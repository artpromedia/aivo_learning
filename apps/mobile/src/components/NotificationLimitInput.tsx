import * as React from "react";
import { type TextInputProps } from "react-native";
import { TextInput } from "./ApprovedType";

type Props = Pick<TextInputProps, "accessibilityLabel" | "editable" | "keyboardType" | "style"> & {
  value: number;
  onCommit: (value: number) => Promise<boolean>;
};

export function NotificationLimitInput({ value, onCommit, ...inputProps }: Props) {
  const [draft, setDraft] = React.useState(String(value));
  const focusedRef = React.useRef(false);

  React.useEffect(() => {
    if (!focusedRef.current) setDraft(String(value));
  }, [value]);

  const commit = (raw: string) => {
    focusedRef.current = false;
    const parsed = /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : Number.NaN;
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 1440) {
      setDraft(String(value));
      return;
    }
    setDraft(String(parsed));
    if (parsed === value) return;
    void onCommit(parsed).then((saved) => {
      if (!saved) setDraft(String(value));
    });
  };

  return (
    <TextInput
      {...inputProps}
      value={draft}
      onFocus={() => { focusedRef.current = true; }}
      onChangeText={setDraft}
      onEndEditing={({ nativeEvent }) => commit(nativeEvent.text)}
    />
  );
}
