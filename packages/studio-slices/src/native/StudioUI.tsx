import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
} from 'react-native';

export const ink = '#183d36';
export const muted = '#485d57';
export const plum = '#6044ad';
export const rule = '#d6ded4';

export type StudioActionScanWrapper = (
  control: React.ReactElement<PressableProps>,
  label: string,
  enabled: boolean,
) => React.ReactNode;
export const StudioActionScanContext = React.createContext<StudioActionScanWrapper | null>(null);

type ActionProps = {
  children: string;
  onPress: () => void;
  selected?: boolean;
  primary?: boolean;
  disabled?: boolean;
  label?: string;
  testID?: string;
};
export function Action({
  children,
  onPress,
  selected,
  primary,
  disabled,
  label,
  testID,
}: ActionProps) {
  const scanAction = React.useContext(StudioActionScanContext);
  const accessibleLabel = label || children;
  const control = (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      {...(Platform.OS === 'web' && selected !== undefined
        ? { 'aria-pressed': selected }
        : {})}
      accessibilityLabel={accessibleLabel}
      accessibilityState={{
        disabled,
        ...(selected === undefined ? {} : { selected }),
      }}
      testID={testID}
      style={({ pressed }) => [
        ui.action,
        selected && ui.chosen,
        primary && ui.primary,
        pressed && !disabled && ui.pressed,
        disabled && ui.disabled,
      ]}
    >
      <Text
        style={[
          ui.actionText,
          selected && ui.chosenText,
          primary && ui.primaryText,
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
  return scanAction ? scanAction(control, accessibleLabel, !disabled) : control;
}
export function Field({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  testID?: string;
}) {
  return (
    <View style={ui.field}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        multiline
        textAlignVertical="top"
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        testID={testID}
        style={ui.input}
        underlineColorAndroid="transparent"
      />
    </View>
  );
}
export function Notice({ children }: { children: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={ui.notice}>
      {children}
    </Text>
  );
}
export const ui = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f5f7f0' },
  wrap: {
    width: '100%',
    maxWidth: 1192,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 20,
    gap: 15,
  },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  spread: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stack: { gap: 10 },
  card: {
    backgroundColor: '#fff',
    borderColor: rule,
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 32, fontWeight: '700', letterSpacing: -1.2, color: ink },
  h2: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, color: ink },
  label: { fontSize: 16, fontWeight: '700', color: ink },
  body: { fontSize: 18, color: ink, lineHeight: 27 },
  small: { fontSize: 14, color: muted, lineHeight: 21 },
  field: { gap: 6 },
  input: {
    backgroundColor: '#fff',
    borderColor: '#91a299',
    borderWidth: 1,
    borderRadius: 11,
    minHeight: 82,
    fontSize: 18,
    padding: 12,
    color: ink,
  },
  action: {
    minHeight: 64,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#b9c7bd',
    backgroundColor: '#fff',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  actionText: { fontSize: 15, color: ink, fontWeight: '600' },
  chosen: { backgroundColor: '#f0eafb', borderColor: plum },
  chosenText: { color: '#4c338e' },
  primary: { backgroundColor: ink, borderColor: ink },
  primaryText: { color: 'white' },
  pressed: { opacity: 0.76 },
  disabled: { opacity: 0.45 },
  notice: {
    fontSize: 15,
    color: '#334e43',
    lineHeight: 22,
    backgroundColor: '#eef2ea',
    padding: 10,
    borderRadius: 9,
  },
});
