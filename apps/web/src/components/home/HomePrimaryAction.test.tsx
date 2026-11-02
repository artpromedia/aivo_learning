/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HomePrimaryAction } from "./HomePrimaryAction";
import { RoleHomeShell } from "./RoleHomeShell";

afterEach(cleanup);

describe("role-home primary action contract", () => {
  it.each([
    ["parent", "loaded"],
    ["parent", "empty"],
    ["parent", "unavailable"],
    ["teacher", "loaded"],
    ["teacher", "empty"],
    ["teacher", "unavailable"],
    ["therapist", "loaded"],
    ["therapist", "empty"],
    ["therapist", "unavailable"],
    ["caregiver", "loaded"],
    ["caregiver", "empty"],
    ["caregiver", "unavailable"],
    ["learner", "loaded"],
    ["learner", "empty"],
    ["learner", "unavailable"],
  ] as const)("%s %s home contains one marked primary action", (role, state) => {
    const { container } = render(
      <RoleHomeShell
        role={role}
        header={<h1>Home</h1>}
        primary={<HomePrimaryAction href="/home">{`${state} ${role} action`}</HomePrimaryAction>}
      />,
    );

    expect(container.querySelectorAll("[data-primary-action]")).toHaveLength(1);
    expect(
      container.querySelector("[data-home-primary] [data-primary-action]"),
    ).not.toBeNull();
  });
});
