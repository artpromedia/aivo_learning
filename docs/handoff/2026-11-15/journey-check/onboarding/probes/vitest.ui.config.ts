// Probe config for jsdom render probes kept outside the repo.
import base from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/vitest.config.ts";
const b = base as any;
export default {
  ...b,
  root: "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web",
  resolve: { ...b.resolve, alias: { ...b.resolve.alias,
    "@testing-library/react": "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/node_modules/@testing-library/react",
    "next/navigation": "/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/656198f5-6182-5a15-bd87-48c5c3e39aeb/scratchpad/journey-check/onboarding/scripts/stub-next-navigation.ts",
  } },
  test: { ...b.test, globals: true, dir: "/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/656198f5-6182-5a15-bd87-48c5c3e39aeb/scratchpad/journey-check/onboarding/scripts", include: ["**/*.uiprobe.test.ts"], maxWorkers: 2, minWorkers: 1 },
};
