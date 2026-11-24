import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { AivoWordmark } from '../../../../apps/mobile/src/components/AivoWordmark';
import { useBrandProvided } from '../core/brand';

export { BrandProvided, useBrandProvided } from '../core/brand';

export function AivoBrand() {
  return <AivoWordmark testID="aivo-brand-logo" />;
}

export function ScreenBrand() {
  return useBrandProvided() ? null : (
    <View style={styles.brand}>
      <AivoBrand />
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
});
