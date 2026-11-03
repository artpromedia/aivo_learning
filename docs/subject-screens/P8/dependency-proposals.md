# P8 dependency proposals

None.

No new runtime dependency is proposed or added. Native art uses the existing
react-native-svg and InteractiveCanvasNative; movement/beat uses React Native
AccessibilityInfo and guarded Vibration. Web uses existing kits, next-intl and
platform APIs. Existing test harnesses provide interaction and accessibility
checks. Backend integration in backend-notes.md reuses lesson-shell rules and
the existing safety/delivery infrastructure; it is an integration dependency,
not a proposed library, model or generation-prompt change.
