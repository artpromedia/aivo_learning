import { registerRootComponent } from "expo";
import App from "../../../App";
import * as React from "react";

jest.mock("expo", () => ({ registerRootComponent: jest.fn() }));
jest.mock("../../../App", () => ({ __esModule: true, default: function ExistingApp() { return null; } }));
const savedFlag = process.env.EXPO_PUBLIC_DESIGN_GALLERY;
const savedDev = __DEV__;
afterEach(() => {
  if (savedFlag === undefined) delete process.env.EXPO_PUBLIC_DESIGN_GALLERY;
  else process.env.EXPO_PUBLIC_DESIGN_GALLERY = savedFlag;
  Object.defineProperty(globalThis, "__DEV__", { value: savedDev, configurable: true, writable: true });
  jest.clearAllMocks();
});

function registeredRoot(dev: boolean, flag?: string) {
  Object.defineProperty(globalThis, "__DEV__", { value: dev, configurable: true, writable: true });
  if (flag) process.env.EXPO_PUBLIC_DESIGN_GALLERY = flag;
  else delete process.env.EXPO_PUBLIC_DESIGN_GALLERY;
  jest.isolateModules(() => { require("../../../index"); });
  return (registerRootComponent as jest.Mock).mock.calls[0][0];
}

it.each([true, false])("registers the existing App without the gallery flag (dev=%s)", dev => {
  expect(registeredRoot(dev)).toBe(App);
});
it("never registers the gallery in a production bundle even with the flag", () => {
  expect(registeredRoot(false, "adaptive-approvals")).toBe(App);
});
it("synchronously registers a lazy dev gallery without loading its fixture module eagerly", () => {
  const root = registeredRoot(true, "adaptive-approvals");
  expect(root).not.toBe(App);
  const element = root();
  expect(element.type).toBe(React.Suspense);
  expect(element.props.fallback).toBeNull();
  expect(element.props.children.type.$$typeof).toBe(Symbol.for("react.lazy"));
});
