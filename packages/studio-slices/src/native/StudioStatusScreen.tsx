import React from 'react';
import { ScrollView, View } from 'react-native';
import { studioStatusCopy, type StudioStatusScreenProps } from '../core/servedStatus';
import { ScreenBrand } from './AivoBrand';
import { StudioHero } from './StudioHero';
import { Action, ui } from './StudioUI';

export type { StudioStatusScreenProps } from '../core/servedStatus';

export function StudioStatusContent({
  status,
  retryable,
  onRetry,
  onBack,
  backLabel = 'Back to Today',
  title,
  message,
  messageRole,
  focusTitle,
  actions,
}: StudioStatusScreenProps) {
  const copy = studioStatusCopy(status);
  return (
    <View style={ui.stack} testID="studio-status-screen">
      <StudioHero
        title={title ?? copy.title}
        subtitle={message ?? copy.message}
        subtitleRole={messageRole === 'alert' ? 'alert' : 'text'}
        focusTitle={focusTitle}
        testID="studio-status-hero"
      />
      {actions?.length ? (
        <View style={ui.row}>
          {actions.map((action) => (
            <Action key={action.label} primary={action.primary} onPress={action.onPress}>
              {action.label}
            </Action>
          ))}
        </View>
      ) : (retryable && onRetry) || onBack ? (
        <View style={ui.row}>
          {retryable && onRetry && (
            <Action primary onPress={onRetry}>
              Try again
            </Action>
          )}
          {onBack && <Action onPress={onBack}>{backLabel}</Action>}
        </View>
      ) : null}
    </View>
  );
}

export function StudioStatusScreen(props: StudioStatusScreenProps) {
  return (
    <ScrollView style={ui.page}>
      <View style={ui.wrap}>
        <ScreenBrand />
        <StudioStatusContent {...props} />
      </View>
    </ScrollView>
  );
}
