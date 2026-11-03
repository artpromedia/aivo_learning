/** @jest-environment jsdom */
import * as React from "react";
import { act } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
const { TextEncoder, TextDecoder } = require("util") as typeof import("util");
if (!globalThis.TextEncoder) Object.assign(globalThis, { TextEncoder });
if (!globalThis.TextDecoder) Object.assign(globalThis, { TextDecoder });
const { renderToString } = require("react-dom/server.node") as typeof import("react-dom/server");
const { KitNativeButton } = require("../../components/stage/kit/kitNativeUi") as typeof import("../../components/stage/kit/kitNativeUi");
const { HearButton } = require("../../components/lessonShellDomainKit") as typeof import("../../components/lessonShellDomainKit");

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@mobile/learnerProfile", () => ({ useLearnerProfile: () => ({ scanning: false, audioFirst: false, scanDelayMs: 5000 }) }));
jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));

it("renders and hydrates owned native controls without any nested-button warning", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  const press = jest.fn();
  const tree = <><KitNativeButton register="prek2" label="Check" testID="check" onPress={press} /><HearButton label="Listen" text="Prompt" readAloud={press} /></>;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(tree));
  expect(container.querySelectorAll("button button")).toHaveLength(0);
  expect(container.querySelectorAll("button")).toHaveLength(2);
  await act(async () => (container.querySelector("button") as HTMLButtonElement).click());
  expect(press).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
  container.innerHTML = renderToString(tree);
  let hydration: ReturnType<typeof hydrateRoot>;
  await act(async () => { hydration = hydrateRoot(container, tree); });
  expect(container.querySelectorAll("button button")).toHaveLength(0);
  const messages = [...error.mock.calls, ...warn.mock.calls].map((call) => call.map(String).join(" ")).join("\n");
  expect(messages).not.toMatch(/<button>.*descendant|button.*cannot.*button|nested.*button|hydration.*mismatch/is);
  await act(async () => hydration!.unmount());
  container.remove();
  error.mockRestore();
  warn.mockRestore();
});
