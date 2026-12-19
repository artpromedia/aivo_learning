import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";

const MOCK_NAV = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    scenario: "populated",
    navigate: MOCK_NAV,
    setScreen: MOCK_NAV,
    currentUser: { userId: "learner-1", role: "learner", tenantId: "t1" },
  }),
  useLearnerApiId: () => "learner-1",
  useSessionUserId: () => "learner-1",
  useRouteIntent: () => null,
}));

jest.mock("@mobile/i18n", () => {
  const en = require("../../../../web/messages/en.json");
  const get = (obj: unknown, p: string): unknown =>
    p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), obj);
  const format = (tpl: string, vars?: Record<string, unknown>) =>
    vars ? tpl.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`)) : tpl;
  return {
    useLocale: () => ({ locale: "en", dir: "ltr", isRTL: false }),
    useTranslations: (ns?: string) => (key: string, vars?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const val = get(en, full);
      return typeof val === "string" ? format(val, vars) : full;
    },
  };
});

import { listTutorShells } from "@aivo/lesson-shell";
import { SubjectsBrowserNative } from "@mobile/components/learner-stage/SubjectsBrowserNative";
import {
  DEFAULT_ACADEMIC_SUBJECTS,
  DEFAULT_SUPPORT_SUBJECTS,
  OPTIONAL_SUBJECTS,
} from "@/components/learner/subjects/catalogue";

function collectText(node: unknown, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    for (const c of node) collectText(c, out);
    return out;
  }
  const children = typeof node === "object" ? (node as { children?: unknown[] | null }).children : null;
  if (children) {
    for (const c of children) collectText(c, out);
  }
  return out;
}

describe("P5 mobile SubjectsBrowserNative", () => {
  test("renders 6+4 default subjects, hides un-enabled optional subjects, and drills subject -> topic -> skill with no tutor names", () => {
    const started: Array<{ subject: string; topicId: string; skillId: string; tutorSlug: string }> = [];
    const view = render(
      <SubjectsBrowserNative onStartSkill={(p) => started.push(p)} />,
    );

    for (const id of [...DEFAULT_ACADEMIC_SUBJECTS, ...DEFAULT_SUPPORT_SUBJECTS]) {
      expect(view.queryByTestId(`subject-tile-${id}`)).toBeTruthy();
    }
    for (const id of OPTIONAL_SUBJECTS) {
      expect(view.queryByTestId(`subject-tile-${id}`)).toBeNull();
    }

    fireEvent.press(view.getByTestId("subject-tile-math"));
    const topicNode = view.getByTestId("subjects-topic-grid");
    expect(topicNode).toBeTruthy();

    const firstTopic = view.getAllByTestId(/^subject-topic-/)[0];
    fireEvent.press(firstTopic);

    const firstStart = view.getAllByTestId(/^start-skill-/)[0];
    fireEvent.press(firstStart);

    expect(started.length).toBe(1);
    expect(started[0].subject).toBe("math");
    expect(started[0].tutorSlug).toBe("nova");

    const text = collectText(view.toJSON()).join(" ");
    for (const shell of listTutorShells()) {
      expect(text).not.toMatch(new RegExp(`\\b${shell.name}\\b`));
    }
  });

  test("shows optional subject only when enabled", () => {
    const view = render(<SubjectsBrowserNative enabledOptionalSubjects={["coding"]} />);
    expect(view.queryByTestId("subject-tile-coding")).toBeTruthy();
    expect(view.queryByTestId("subject-tile-art")).toBeNull();
  });
});
