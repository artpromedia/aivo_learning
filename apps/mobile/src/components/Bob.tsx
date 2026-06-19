import * as React from "react";
import { Animated, Easing, AccessibilityInfo, type ImageSourcePropType } from "react-native";

/** Gently bobbing mascot — honors the OS "reduce motion" setting (WCAG 2.2). */
export function Bob({ source, size }: { source: ImageSourcePropType; size: number }) {
  const y = React.useRef(new Animated.Value(0)).current;
  const [reduce, setReduce] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);

  React.useEffect(() => {
    if (reduce) { y.setValue(0); return; }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: -7, duration: 2000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [reduce, y]);

  return (
    <Animated.Image
      source={source}
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: size, height: size, resizeMode: "contain", transform: [{ translateY: y }] }}
    />
  );
}
