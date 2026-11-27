// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { AdaptiveAssignmentsSection } from "./AdaptiveAssignmentsSection";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => ({
  create: vi.fn().mockResolvedValue({ status: "success" }),
  recipients: vi.fn().mockResolvedValue({
    status: "success",
    data: {
      learners: [
        { id: "l1", name: "Mina" },
        { id: "l2", name: "Eli" },
      ],
      groups: [{ id: "g1", name: "Blue", learnerIds: ["l1", "l2"] }],
    },
  }),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({}),
}));
vi.mock("@/components/teacher/ui/TeacherPage", () => ({ TEACHER_INPUT: "input" }));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/api/lesson-shell", () => ({
  listTeacherAssignments: async () => ({ status: "success", data: [] }),
  listAssignmentClasses: async () => ({
    status: "success",
    data: { classes: [{ id: "c1", name: "Room One" }] },
  }),
  listAssignmentRecipients: api.recipients,
  createAssignment: api.create,
  listSkillsForAssignmentPicker: async () => ({
    status: "success",
    data: {
      skills: [
        {
          skillCode: "graph.fractions",
          label: "Fractions",
          frameworkRefs: ["CCSS:3.NF.A.1", "CCSS:3.NF.A.2"],
        },
      ],
    },
  }),
}));

it.each(["class", "learner", "group"])(
  "selects graph content and named %s recipients from the teacher assignments page section",
  async (kind) => {
    api.create.mockClear();
    const node = document.createElement("div");
    document.body.append(node);
    const root = createRoot(node);
    const el = <T extends HTMLElement>(id: string) =>
      node.querySelector<T>(`[data-testid="${id}"]`)!;
    const choose = async (id: string, value: string) => {
      await act(async () => {
        const select = el<HTMLSelectElement>(id);
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };
    try {
      await act(async () => root.render(<AdaptiveAssignmentsSection />));
      await act(async () => el("open-create-adaptive-assignment").click());
      expect(el<HTMLButtonElement>("submit-adaptive-assignment").disabled).toBe(true);
      await choose("adaptive-skill", "graph.fractions");
      await choose("adaptive-standard", "CCSS:3.NF.A.2");
      await choose("adaptive-classroom", "c1");
      await choose("adaptive-target-type", kind);
      if (kind === "learner") await choose("adaptive-learner", "l1");
      if (kind === "group") await choose("adaptive-group", "g1");
      expect(el<HTMLButtonElement>("submit-adaptive-assignment").disabled).toBe(false);
      await act(async () => el("submit-adaptive-assignment").click());
      expect(api.create).toHaveBeenCalledOnce();
      expect(api.create).toHaveBeenCalledWith(
        expect.objectContaining({
          classroomId: "c1",
          targetType: kind,
          learnerIds: kind === "learner" ? ["l1"] : undefined,
          groupId: kind === "group" ? "g1" : undefined,
          title: "Fractions",
          skillCode: "graph.fractions",
          standardCode: "CCSS:3.NF.A.2",
          priorityObjective: true,
        }),
      );
    } finally {
      await act(async () => root.unmount());
      node.remove();
    }
  },
);
