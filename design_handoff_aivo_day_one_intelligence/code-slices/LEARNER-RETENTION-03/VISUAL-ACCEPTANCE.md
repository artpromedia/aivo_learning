# Visual acceptance

Compare the production render against the approved frames in ../../..:
- Desktop 1440: AIVO Day One.dc.html → matching screen (role switcher).
- Phone 390 / tablet: AIVO Day One Mobile.dc.html frames.
Baselines: capture at 1440 / 1024 / 768 / 390 after typecheck+tests pass; mask receipt ids and clocks per repo convention. A baseline must not pass vacuously against an unavailable state when the frame shows populated data.
