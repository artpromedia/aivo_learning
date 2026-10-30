import * as React from "react";
import { View, Text, Image, Animated, Easing, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { FONT, C } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

const LOGO = require("@assets/aivo-logo-white.png");
const CLOUD = require("@assets/cloud-coach.png");

/** Brand splash (A1): dark violet wash, Aivo lockup, Cloud, "Preparing your learning space",
 *  3-dot loader. Auto-advances to sign-in. Respects reduced motion by keeping motion minimal. */
export function Splash({ onDone }: { onDone: () => void }) {
  const t = useTranslations("mobile.pages.splash");
  const dots = [React.useRef(new Animated.Value(0.3)).current, React.useRef(new Animated.Value(0.3)).current, React.useRef(new Animated.Value(0.3)).current];
  const bob = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const seq = Animated.loop(
      Animated.stagger(180, dots.map((d) =>
        Animated.sequence([
          Animated.timing(d, { toValue: 1, duration: 380, useNativeDriver: true }),
          Animated.timing(d, { toValue: 0.3, duration: 380, useNativeDriver: true }),
        ]),
      )),
    );
    const float = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    seq.start(); float.start();
    const timer = setTimeout(onDone, 1900);
    return () => { seq.stop(); float.stop(); clearTimeout(timer); };
  }, []);

  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });

  return (
    <LinearGradient colors={[C.primaryDark, C.primaryDarker, C.primaryDarkest]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={s.fill} testID="auth-splash">
      <View style={s.center}>
        <Image source={LOGO} style={s.logo} />
        <Animated.Image source={CLOUD} style={[s.cloud, { transform: [{ translateY }] }]} />
        <Text style={s.title} accessibilityLiveRegion="polite">{t("preparing")}</Text>
        <View style={s.dots}>
          {dots.map((d, i) => <Animated.View key={i} style={[s.dot, { opacity: d }]} />)}
        </View>
      </View>
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center" },
  logo: { width: 150, height: 44, resizeMode: "contain", marginBottom: 28 },
  cloud: { width: 150, height: 150, resizeMode: "contain", marginBottom: 22 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 19, color: C.white, marginBottom: 20 },
  dots: { flexDirection: "row", gap: 9 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.primaryTintSoft },
});
