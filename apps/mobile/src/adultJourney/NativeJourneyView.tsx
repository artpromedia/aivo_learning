import * as React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../components/ApprovedType';
import { ACCESS, AccessSurface, access } from '../components/auth/accessStyles';
import { MobileButton } from '../components/mobile-foundation';
import { C, FONT, radiusCard } from '../theme';
import { useTranslations } from '../i18n';
import type { Action, Control, Item, ScreenModel, Values } from '@aivo/adult-journeys';

export interface JourneyViewProps {
  model: ScreenModel;
  values: Values;
  busy: boolean;
  setValue: (key: string, value: string) => void;
  run: (action: Action) => void;
}

function ActionButton({
  control,
  busy,
  run,
}: Pick<JourneyViewProps, 'busy' | 'run'> & { control: Control }) {
  const { label, action, tone } = control;
  const disabled = busy || !!control.disabled;
  const invitation = React.useContext(AccessSurface);
  if (invitation && action.kind === 'command' &&
      (action.name === 'invitations.accept' || action.name === 'invitations.decline')) {
    return <MobileButton label={label} disabled={disabled} onPress={() => run(action)} />;
  }
  return (
    <Pressable
      accessibilityRole={tone === 'link' ? 'link' : 'button'}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => run(action)}
      style={({ pressed }) => [
        s.button,
        tone === 'primary' && s.primary,
        tone === 'danger' && s.danger,
        tone === 'link' && s.link,
        (disabled || pressed) && s.dim,
      ]}
    >
      <Text style={[s.buttonLabel, tone === 'primary' && s.primaryText, tone === 'danger' && s.dangerText]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Field({ item, values, busy, setValue, run }: Omit<JourneyViewProps, 'model'> & { item: Item }) {
  switch (item.kind) {
    case 'text':
      return <Text style={[s.copy, item.muted && s.muted]}>{item.text}</Text>;
    case 'badge':
      return (
        <View style={[s.badge, item.tone === 'error' && s.danger]}>
          <Text style={[s.label, item.tone === 'error' && s.dangerText]}>{item.text}</Text>
        </View>
      );
    case 'row':
      return (
        <View style={s.row}>
          <View style={s.rowCopy}>
            <Text style={s.label}>{item.label}</Text>
            <Text selectable style={s.copy}>
              {item.value}
            </Text>
          </View>
          {item.control && <ActionButton control={item.control} busy={busy} run={run} />}
        </View>
      );
    case 'controls':
      return (
        <View style={s.controls}>
          {item.controls.map((control, i) => (
            <ActionButton key={control.label + '-' + i} control={control} busy={busy} run={run} />
          ))}
        </View>
      );
    case 'input': {
      const label = item.required ? item.label + ' (required)' : item.label;
      return (
        <View style={s.field}>
          <Text nativeID={item.key + '-label'} style={s.label}>
            {label}
          </Text>
          {item.hint && <Text style={[s.copy, s.muted]}>{item.hint}</Text>}
          <TextInput
            accessibilityLabel={label}
            accessibilityLabelledBy={item.key + '-label'}
            accessibilityHint={item.hint}
            accessibilityState={{ disabled: busy }}
            editable={!busy}
            maxLength={item.maxLength}
            value={values[item.key] ?? item.value ?? ''}
            onChangeText={(value) => setValue(item.key, value)}
            autoCapitalize={item.inputType === 'email' ? 'none' : 'sentences'}
            autoCorrect={item.inputType !== 'email'}
            keyboardType={
              item.inputType === 'email'
                ? 'email-address'
                : item.inputType === 'number'
                  ? 'numeric'
                  : 'default'
            }
            multiline={item.inputType === 'multiline'}
            style={[s.input, item.inputType === 'multiline' && s.multi]}
          />
        </View>
      );
    }
    case 'select': {
      const label = item.required ? item.label + ' (required)' : item.label;
      const selected = values[item.key] ?? item.value;
      return (
        <View style={s.field} accessibilityRole="radiogroup" accessibilityLabel={label}>
          <Text style={s.label}>{label}</Text>
          {item.options.map((option) => {
            const checked = option.value === selected;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked, disabled: busy }}
                disabled={busy}
                onPress={() => setValue(item.key, option.value)}
                style={[s.choice, checked && s.selected]}
              >
                <Text importantForAccessibility="no" accessibilityElementsHidden style={s.indicator}>
                  {checked ? '●' : '○'}
                </Text>
                <Text style={s.choiceText}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      );
    }
    case 'check': {
      const checked = values[item.key] === undefined ? !!item.checked : values[item.key] === 'true';
      return (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked, disabled: busy }}
          accessibilityLabel={item.label}
          disabled={busy}
          onPress={() => setValue(item.key, String(!checked))}
          style={[s.choice, checked && s.selected]}
        >
          <Text importantForAccessibility="no" accessibilityElementsHidden style={s.indicator}>
            {checked ? '☑' : '☐'}
          </Text>
          <Text style={s.choiceText}>{item.label}</Text>
        </Pressable>
      );
    }
  }
}

export function NativeJourneyView(props: JourneyViewProps) {
  const { model, busy } = props;
  const { width, fontScale } = useWindowDimensions();
  const invitation = model.id === 'INV5' || model.id === 'INV6';
  const wide = !invitation && width >= 920 && fontScale <= 1.35;
  const scope = useTranslations('mobile.pages.accessScope');
  const [accepting, setAccepting] = React.useState(false);
  React.useEffect(() => { if (!busy) setAccepting(false); }, [busy]);
  const run = (action: Action) => {
    setAccepting(action.kind === 'command' && action.name === 'invitations.accept');
    props.run(action);
  };
  const t = useTranslations('mobileAdultJourney');
  return (
    <AccessSurface.Provider value={invitation}>
    <View style={[s.page, invitation && s.invitation]} testID={`adult-journey-${model.id}`} accessibilityState={{ busy }}>
      <View style={s.heading}>
        <Text accessibilityRole="header" style={invitation ? access.title : s.title}>
          {model.title}
        </Text>
        {model.description && <Text style={invitation ? access.body : s.intro}>{model.description}</Text>}
      </View>
      {model.notice && (
        <Text accessibilityLiveRegion="polite" style={s.notice}>
          {model.notice}
        </Text>
      )}
      {busy && (
        <ActivityIndicator
          color={invitation ? ACCESS.accent : C.primary}
          accessibilityRole="progressbar"
          accessibilityLabel={invitation && accepting ? scope('accepting') : t('updatingWorkspace')}
        />
      )}
      {busy && invitation && accepting && <Text accessibilityLiveRegion="polite" style={access.note}>{scope('accepting')}</Text>}
      <View style={[s.panels, wide && s.columns]}>
        {model.panels.map((panel, i) => (
          <View
            key={panel.title + '-' + i}
            style={[
              invitation ? access.card : s.panel,
              wide && s.half,
              panel.variant === 'hero' && s.hero,
              wide && panel.variant === 'hero' && s.full,
            ]}
          >
            <Text accessibilityRole="header" style={s.panelTitle}>
              {panel.title}
            </Text>
            {panel.items.map((item, j) => (
              <Field
                key={'key' in item ? item.key : item.kind + '-' + j}
                item={item}
                values={props.values}
                busy={busy}
                setValue={props.setValue}
                run={invitation ? run : props.run}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
    </AccessSurface.Provider>
  );
}

const s = StyleSheet.create({
  invitation: { alignSelf: 'center', maxWidth: 482, width: '100%' },
  page: { gap: 16, paddingBottom: 16 },
  heading: { gap: 6 },
  title: { fontSize: 30, color: C.slateInk, fontFamily: FONT.heading, fontWeight: '700' },
  intro: { fontSize: 17, color: C.slateMuted, fontFamily: FONT.adultRegular },
  panels: { gap: 14 },
  columns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  panel: {
    padding: 18,
    borderRadius: radiusCard,
    backgroundColor: C.card,
    borderColor: C.slateBorder,
    borderWidth: 1,
    gap: 14,
    minWidth: 0,
  },
  half: { flexGrow: 1, flexBasis: '45%', minWidth: 240 },
  hero: { backgroundColor: C.primaryWash3 },
  full: { flexBasis: '100%' },
  panelTitle: { fontFamily: FONT.heading, color: C.slateInk, fontSize: 21, fontWeight: '700' },
  label: { color: C.slateInk, fontSize: 15, fontFamily: FONT.adultBold },
  copy: { color: C.slateInk, fontSize: 16, fontFamily: FONT.adultRegular },
  muted: { color: C.slateMuted },
  notice: {
    fontSize: 16,
    color: C.slateInk,
    padding: 14,
    backgroundColor: C.primaryWash3,
    borderRadius: 8,
  },
  row: { gap: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', paddingVertical: 5 },
  rowCopy: { flexGrow: 1, flexBasis: 160, gap: 3, minWidth: 0 },
  field: { gap: 7 },
  input: {
    minHeight: 48,
    borderColor: C.slateMuted,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: C.slateInk,
    backgroundColor: C.card,
    fontSize: 16,
  },
  multi: { minHeight: 102, textAlignVertical: 'top' },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: C.primaryWash3,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 8,
  },
  controls: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.primary,
    backgroundColor: C.card,
  },
  buttonLabel: { fontSize: 16, fontFamily: FONT.adultBold, color: C.primary, flexShrink: 1 },
  primary: { backgroundColor: C.primary },
  primaryText: { color: C.card },
  danger: { borderColor: C.dangerInk },
  dangerText: { color: C.dangerInk },
  link: { borderColor: 'transparent', paddingHorizontal: 4 },
  dim: { opacity: 0.6 },
  choice: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.slateBorder,
    backgroundColor: C.card,
  },
  selected: { borderColor: C.primary, backgroundColor: C.primaryWash3 },
  indicator: { fontSize: 22, color: C.primary },
  choiceText: { fontSize: 16, color: C.slateInk, flexShrink: 1, fontFamily: FONT.adultRegular },
});
