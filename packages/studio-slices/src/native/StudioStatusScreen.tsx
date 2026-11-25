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
}: StudioStatusScreenProps) {
  const copy = studioStatusCopy(status);
  return (
    <View style={ui.stack} testID="studio-status-screen">
      <StudioHero
        title={copy.title}
        subtitle={copy.message}
        subtitleRole={status === 'error' ? 'alert' : 'text'}
        testID="studio-status-hero"
      />
      {(retryable && onRetry) || onBack ? (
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
