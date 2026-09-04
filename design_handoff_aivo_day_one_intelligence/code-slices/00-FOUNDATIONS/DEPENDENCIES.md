# Dependencies

- Register @aivo/adaptive-states in pnpm-workspace.yaml packages list.
- Merge adaptive.en.json into the existing catalog (namespace roots: states, learner).
- i18n hook assumed next-intl (App Router). If the repo uses another runtime, swap useTranslations imports — keys are runtime-agnostic.
