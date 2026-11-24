import * as React from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Image,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "@mobile/components/ApprovedType";
import { color, s } from "@mobile/preparation/Parts";

/** The app shell owns scrolling and safe areas. Only the heading takes focus on transition. */
export function Surface({
  section,
  title,
  children,
  screenId,
}: {
  screenId?: string;
  section: string;
  title: string;
  children: React.ReactNode;
}) {
  const heading = React.useRef<React.ElementRef<typeof Text>>(null);
  React.useEffect(() => {
    const id = requestAnimationFrame(() => {
      const handle = findNodeHandle(heading.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    });
    return () => cancelAnimationFrame(id);
  }, [title]);
  return (
    <View style={styles.surface} testID={screenId}>
      <View style={styles.brand}>
        <Image
          source={require("../../assets/preparation/aivo-logo.png")}
          resizeMode="contain"
          accessibilityLabel="Aivo Learning"
          style={s.logo}
        />
        <Text style={s.label}>{section}</Text>
      </View>
      <Text ref={heading} accessible accessibilityRole="header" style={s.h1}>
        {title}
      </Text>
      {children}
    </View>
  );
}
export function Notice({ children }: { children: string }) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={s.body}
    >
      {children}
    </Text>
  );
}
const styles = StyleSheet.create({
  surface: {
    width: "100%",
    maxWidth: 860,
    alignSelf: "center",
    padding: 18,
    gap: 14,
    paddingBottom: 34,
    backgroundColor: color.wash,
  },
  brand: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
});
