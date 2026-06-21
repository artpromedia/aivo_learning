import * as React from "react";
import { Animated, Easing, AccessibilityInfo, type ImageSourcePropType } from "react-native";
import { useLearnerProfile } from "@mobile/learnerProfile";

/** Gently bobbing mascot — honors the OS "reduce motion" setting (WCAG 2.2) and the learner's
 *  functioning-level motion budget (no bob at the highest-support level). */
export function Bob({ source, size }: { source: ImageSourcePropType; size: number }) {
  const y = React.useRef(new Animated.Value(0)).current;
  const [osReduce, setOsReduce] = React.useState(false);
  const { a11y } = useLearnerProfile();
  const reduce = osReduce || a11y.reduceMotion;

  React.useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setOsReduce(v));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setOsReduce);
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
