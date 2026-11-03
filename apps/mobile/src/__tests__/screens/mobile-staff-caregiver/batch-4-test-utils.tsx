import * as React from "react";
import { render } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => {
  const state = require("./test-utils");
  const intent = () => ({
    ...state.mockAppState.intent,
    query: state.mockAppState.intent?.query ?? {},
  });
  return {
    useApp: () => state.mockAppState,
    useSessionUserId: () => "user-1",
    useSessionTenantId: () => "tenant-1",
    useRouteIntent: intent,
    useRouteCommand: intent,
  };
});

jest.mock("@mobile/useData", () => ({
  useData: (_loader: unknown, _deps: unknown, initialData: unknown) => ({
    status: "success",
    data: initialData === undefined ? [] : initialData,
    reload: jest.fn(),
  }),
  present: (data: unknown) => ({ status: "success", data }),
}));

jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({
    locale: "en",
    layoutDirection: "ltr",
    nativeName: (locale: string) => locale,
    setLocale: jest.fn(),
    needsRestart: false,
  }),
}));

jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => () => "Unavailable" }));
jest.mock("@mobile/components/LearnerPicker", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    useGuardianLearners: () => require("./test-utils").mockGuardianState,
    LearnerSwitcher: () => null,
    ScopeGate: ({ children }: { children: React.ReactNode }) => React.createElement(View, null, children),
  };
});
jest.mock("@mobile/lib/useThreadLearners", () => ({
  useThreadLearners: () => ({ list: [] }),
}));
jest.mock("@mobile/features/activation-v2/flag", () => ({ activationV2Enabled: () => false }));
jest.mock("@mobile/components/learning-experience/CapabilityLinks", () => ({ LxCapabilityLinks: () => null }));
jest.mock("@mobile/components/NavChromeBits", () => ({ useUnsavedChanges: () => ({}) }));

export function renderBatch4Screen(name: string) {
  const Screen = require(`@mobile/screens/${name}`)[name] as React.ComponentType<{ tablet?: boolean }>;
  return render(React.createElement(Screen, { tablet: false }));
}
