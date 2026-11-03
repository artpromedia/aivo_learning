# P4 proposed diffs

- The earlier native-adapter proposal is complete: adapters for all 13 P4 kinds are included and wired in this P4 tree. Expo Web screenshots are not a substitute for device-native screenshots.
- Confirm at the API/lesson-shell boundary that `SceneResponse.bandConfig` is preserved end-to-end. If a non-owned API type strips it, thread the field there in a separately authorized change.
- Add missing skill-graph entries only through the normal graph-owner workflow; P4 creates none.
