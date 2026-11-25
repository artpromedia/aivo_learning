import React, { type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { nativeAssets } from '../reference/nativeAssets';

export function StudioHero({
  title,
  subtitle,
  heroSrc = '/aivo-studios/studio-table.webp',
  subtitleRole,
  testID,
  focusTitle,
  children,
}: {
  title: string;
  subtitle: string;
  heroSrc?: string | null;
  subtitleRole?: 'alert' | 'text';
  testID?: string;
  focusTitle?: boolean;
  children?: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const titleRef = React.useRef<Text>(null);
  React.useEffect(() => {
    if (!focusTitle) return;
    const node = titleRef.current && findNodeHandle(titleRef.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [focusTitle, title]);
  return (
    <View style={[styles.hero, width < 620 && styles.heroStack]} testID={testID}>
      <View style={styles.heroWords}>
        <Text ref={titleRef} accessibilityRole="header" style={styles.heroTitle}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            accessibilityRole={subtitleRole}
            accessibilityLiveRegion={subtitleRole ? 'polite' : undefined}
            style={styles.heroSub}
          >
            {subtitle}
          </Text>
        ) : null}
        {children}
      </View>
      {heroSrc && (
        <Image
          accessible={false}
          source={nativeAssets[heroSrc] ?? { uri: heroSrc }}
          resizeMode="cover"
          style={width < 620 ? styles.heroSmallImage : styles.heroImage}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: '#214c40',
    borderRadius: 21,
    overflow: 'hidden',
    flexDirection: 'row',
    minHeight: 165,
  },
  heroStack: { flexDirection: 'column-reverse' },
  heroWords: { flex: 1, justifyContent: 'center', padding: 22, gap: 8 },
  heroTitle: {
    color: '#fff',
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: -1.1,
  },
  heroSub: { color: '#e3efe2', fontSize: 17, lineHeight: 24 },
  heroImage: { width: '38%', alignSelf: 'stretch' },
  heroSmallImage: { width: '100%', height: 105 },
});
