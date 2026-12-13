// @vitest-environment jsdom
import styles from "./Primitives.module.css";
import { rule } from "./primitiveStyles.test-utils";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Badge,
  Button,
  Card,
  Eyebrow,
  Input,
  Modal,
  Popover,
  Tabs,
  ToastProvider,
  useToast,
} from "./index";

afterEach(cleanup);

function Notify() {
  const { toast } = useToast();
  return <button onClick={() => toast("Saved")}>Notify</button>;
}
const items = [
  { id: "a", label: "First" },
  { id: "b", label: "Second" },
  { id: "c", label: "Third" },
];
const cases = [
  ["Button", <Button key="Button" loading>Send</Button>, "button"],
  ["Card", <Card key="Card" tabIndex={0}>Summary</Card>, "[data-aivo-card]"],
  ["Badge", <Badge key="Badge" tone="success">Saved</Badge>, "span"],
  ["Eyebrow", <Eyebrow key="Eyebrow">Today</Eyebrow>, "p"],
  ["Input", <Input key="Input" aria-label="Name" />, "input"],
  ["Tabs", <Tabs key="Tabs" items={items} value="a" onValueChange={vi.fn()} />, '[role="tab"]'],
  [
    "Modal",
    <Modal key="Modal" open onClose={vi.fn()} title="Confirm">
      Body
    </Modal>,
    '[role="dialog"]',
  ],
  ["Popover", <Popover key="Popover" button="More">Options</Popover>, "button"],
  [
    "Toast",
    <ToastProvider key="ToastProvider">
      <Notify />
    </ToastProvider>,
    '[role="status"] > div',
  ],
] as const;

describe.each(cases)("%s", (name, element, selector) => {
  function mount() {
    render(
      <div dir="rtl" data-learner-shell="">
        {element}
      </div>,
    );
    if (name === "Toast") fireEvent.click(screen.getByText("Notify"));
    const target = document.querySelector(selector)!;
    expect(target.classList.contains(styles.primitive)).toBe(true);
    expect(target.getAttribute("data-primitive")).toBe(name);
    return target;
  }

  it("keeps a system-colour boundary under forced colours", () => {
    expect(rule(mount(), "border-color", "forced-colors: active")).toContain("CanvasText");
  });
  it("suppresses motion on request", () => {
    const target = mount();
    expect(rule(target, "animation", "prefers-reduced-motion: reduce")).toContain("none");
    expect(rule(target, "transition", "prefers-reduced-motion: reduce")).toContain("none");
  });
  it("inherits RTL and uses the learner register without changing content direction", () => {
    const target = mount();
    expect(target.closest("[dir]")?.getAttribute("dir")).toBe("rtl");
    expect(target.closest("[data-learner-shell], [data-primitive-register=learner]")).toBeTruthy();
    expect(rule(target, "text-align")).toContain("start");
  });
  it("keeps the keyboard focus ring, including in forced colours", () => {
    const target = mount();
    expect(rule(target, "outline")).toContain("3px solid var(--access-focus)");
    expect(rule(target, "outline", "forced-colors: active")).toContain("3px solid Highlight");
  });
});

it("reverses horizontal tab keys in RTL and supports Home and End", () => {
  const change = vi.fn();
  render(
    <div dir="rtl">
      <Tabs items={items} value="a" onValueChange={change} />
    </div>,
  );
  const tabs = screen.getAllByRole("tab");
  for (const [key, index] of [
    ["ArrowLeft", 1],
    ["ArrowRight", 2],
    ["Home", 0],
    ["End", 2],
  ] as const) {
    fireEvent.keyDown(tabs[0], { key });
    expect(document.activeElement).toBe(tabs[index]);
    expect(change).toHaveBeenLastCalledWith(items[index].id);
  }
});

it("returns focus after dismissing a popover from its content", () => {
  render(
    <Popover button="More">
      <button role="menuitem">Option</button>
    </Popover>,
  );
  const trigger = screen.getByText("More");
  fireEvent.click(trigger);
  const item = screen.getByRole("menuitem");
  item.focus();
  fireEvent.keyDown(item, { key: "Escape" });
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
});

it("uses the explicit register on the accessible input, controls and portal", () => {
  render(
    <>
      <Input sizeRegister="prek2" aria-label="Word" />
      <Button sizeRegister="adult">Save</Button>
      <Modal open title="Read" sizeRegister="prek2" onClose={vi.fn()} />
    </>,
  );
  expect(
    document
      .querySelector("input")
      ?.closest("[data-primitive-register]")
      ?.getAttribute("data-primitive-register"),
  ).toBe("prek2");
  expect(screen.getByText("Save").closest("button")?.getAttribute("data-primitive-register")).toBe(
    "adult",
  );
  expect(
    screen
      .getByRole("dialog")
      .closest("[data-primitive-register]")
      ?.getAttribute("data-primitive-register"),
  ).toBe("prek2");
});
