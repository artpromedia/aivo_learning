import * as React from "react";
import { render } from "@testing-library/react-native";

type RenderOptions = {
  translations?: Record<string, string>;
  useData?: (fetcher: unknown, deps: unknown, empty: unknown) => unknown;
  routeParams?: Record<string, unknown>;
  navigate?: (...args: unknown[]) => unknown;
};

let activeOptions: RenderOptions = {};
const protectedSession = {
  status: "unavailable",
  isProtected: false,
  protected: false,
  reason: "unavailable",
  complete: jest.fn(),
  exit: jest.fn(),
};

export function renderMobileScreen(modulePath: string, exportName: string, props: Record<string, unknown> = {}, options: RenderOptions = {}) {
  activeOptions = options;
  jest.doMock("@mobile/AppContext", () => {
    // A mock either way, so tests can assert calls; an options.navigate also runs.
    const actions = {
      setScreen: jest.fn(),
      navigate: jest.fn((...args: unknown[]) => activeOptions.navigate?.(...args)),
      goBack: jest.fn(() => true),
      setToast: jest.fn(),
      registerNavGuard: jest.fn(() => jest.fn()),
    };
    return {
      useApp: () => ({
        ...actions,
        role: "learner",
        scenario: "populated",
        currentUser: { userId: "learner-1", role: "learner", firstName: "Alex", name: "Alex" },
        activeLearnerId: "learner-1",
      }),
      useSessionUserId: () => "learner-1",
      useLearnerApiId: () => "learner-1",
      useRouteIntent: (screen: string) => ({
        screen,
        params: { itemId: "classwork-item-1", assignmentId: "homework-1", sessionId: "entry-check-1", ...activeOptions.routeParams },
        query: {},
      }),
      useRouteCommand: () => jest.fn(),
    };
  });
  jest.doMock("@mobile/useData", () => ({
    useData: (fetcher: unknown, deps: unknown, empty: unknown) =>
      activeOptions.useData?.(fetcher, deps, empty) ?? {
        status: "loading",
        data: empty,
        reload: jest.fn(),
      },
  }));
  jest.doMock("@mobile/i18n", () => ({
    useTranslations: (namespace: string) => {
      const translate = ((key: string, values?: Record<string, string | number>) => {
        const message = activeOptions.translations?.[`${namespace}.${key}`] ?? key;
        return message.replace(/\{(\w+)\}/g, (_match, name: string) => String(values?.[name] ?? `{${name}}`));
      }) as ((key: string, values?: Record<string, string | number>) => string) & { raw: () => string[] };
      translate.raw = () => [];
      return translate;
    },
    useLocale: () => "en",
  }));
  jest.doMock("@mobile/learnerProfile", () => ({
    useLearnerProfile: () => ({
      theme: {
        text: "ink",
        textMuted: "muted",
        card: "surface",
        cardBorder: "border",
        surface: "surface",
        accent: "accent",
        primary: "primary",
        background: "background",
      },
      a11y: { hitTarget: 48, bodyFont: 16, headingFont: 24 },
    }),
  }));
  jest.doMock("@mobile/useLearnerNames", () => ({ useLearnerNames: () => (id: string) => id }));
  jest.doMock("@mobile/lib/useErrorText", () => ({
    useErrorText: () => (_error: unknown, fallback: string) => fallback,
    useSupportRefText: () => (error: { ref?: string } | null | undefined) =>
      error?.ref ? `Support ref: ${error.ref}` : null,
  }));
  jest.doMock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
  jest.doMock("@mobile/presentationResolution", () => ({
    useLearnerPresentationResolution: () => ({
      state: "safe_unknown",
      presentation: { mode: "standard", profile: "standard" },
      vars: { ctaHeight: 48, gap: 16, bodyFont: 16, headingFont: 24 },
    }),
  }));
  jest.doMock("@mobile/focus/useProtectedSession", () => ({
    useProtectedSession: () => protectedSession,
  }));
  jest.doMock("@mobile/focus/FocusDeviceAgentProvider", () => ({
    useFocusAgent: () => ({ state: "unavailable", capabilities: [], enabled: false }),
  }));
  jest.doMock("@mobile/components/learning-experience/PortfolioEntries", () => ({
    PortfolioEntries: () => null,
  }));
  jest.doMock("@mobile/components/learning-experience/ui", () => {
    const RN = require("react-native");
    return {
      Page: ({ children }: { children?: React.ReactNode }) => React.createElement(RN.View, null, children),
      Heading: ({ children }: { children?: React.ReactNode }) => React.createElement(RN.Text, null, children),
      Notice: ({ children }: { children?: React.ReactNode }) => React.createElement(RN.Text, null, children),
      Button: ({ label }: { label: string }) => React.createElement(RN.Text, null, label),
      lxStyles: { body: {}, card: {}, notice: {} },
    };
  });

  const Screen = require(modulePath)[exportName] as React.ComponentType<Record<string, unknown>>;
  return render(
    <Screen
      onBack={jest.fn()}
      onDone={jest.fn()}
      onComplete={jest.fn()}
      onLearner={jest.fn()}
      token="test-token"
      plan={{}}
      tablet={false}
      {...props}
    />,
  );
}

export function expectEmojiFree(tree: unknown) {
  expect(tree).not.toBeNull();
  expect(JSON.stringify(tree)).not.toMatch(/\p{Extended_Pictographic}/u);
}
