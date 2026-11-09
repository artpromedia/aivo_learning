// @vitest-environment jsdom
import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { createTranslator } from "next-intl";
import Gallery from "../AdaptiveApprovalsGallery";
import { catalogs } from "../catalogs";
import { captureCases, mayDecide, roles, states, suggestionTypes, fixture } from "../specimens";
import { designSystemVisible } from "../../visibility";

vi.mock("next/image", () => ({ default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img alt={props.alt} src={props.src} /> }));
afterEach(cleanup);
describe("provisional adaptive approval gallery", () => {
  it("keeps the production gate closed unless explicitly enabled", () => {
    expect(designSystemVisible({ NODE_ENV: "production" })).toBe(false);
    expect(designSystemVisible({ NODE_ENV: "production", AIVO_SHOW_DESIGN_SYSTEM: "1" })).toBe(true);
  });
  it("bounds every role and policy combination", () => {
    for (const role of roles) for (const delegation of [false, true]) for (const type of suggestionTypes) {
      expect(mayDecide(role, delegation, "pending", type)).toBe(role === "parent" || (role === "teacher" && delegation && type === "delivery_level_change"));
      for (const state of ["iep", "consent", "expired", "elsewhere", "offline", "stale"] as const)
        expect(mayDecide(role, delegation, state, type)).toBe(false);
    }
  });
  it("does not issue a receipt before confirmed fixture states", () => {
    expect(fixture("accommodation_add", "pending", false).appliedReceipt).toBeNull();
    expect(fixture("accommodation_add", "applied", false).appliedReceipt?.effective).toBe("next_lesson");
  });
  it.each(["list", "history", "notifications", "careTeam"] as const)("names %s recovery for the current screen, not suggestion detail", group => {
    render(<Gallery screen={group} state="denied" />);
    const t = createTranslator({ locale: "en", messages: catalogs.en, namespace: "demo.adaptiveApprovals" });
    const panel = within(screen.getByTestId("approval-screen"));
    expect(panel.getAllByRole("heading", { name: t(group) })).toHaveLength(2);
    expect(panel.queryByRole("heading", { name: t("detail") })).toBeNull();
  });
  it("has matching translated string leaves in all ten catalogs for the gallery and parent-suggestion keys", () => {
    function leaves(value: unknown, prefix = ""): Record<string, string> {
      if (typeof value === "string") return { [prefix]: value };
      return Object.assign({}, ...Object.entries(value as object).map(([k, v]) => leaves(v, prefix ? prefix + "." + k : k)));
    }
    type Catalog = { demo: { adaptiveApprovals: object }; mobile: { pages: { parentSuggestions: object } } };
    const scoped = (m: Catalog) => ({ demo: { adaptiveApprovals: m.demo.adaptiveApprovals }, mobile: { pages: { parentSuggestions: m.mobile.pages.parentSuggestions } } });
    const en = leaves(scoped(catalogs.en));
    for (const [locale, messages] of Object.entries(catalogs)) {
      const own = scoped(messages);
      const flat = leaves(own);
      expect(Object.keys(flat)).toEqual(Object.keys(en));
      const t = createTranslator({ locale, messages: own });
      const echo = (value: string) => Object.fromEntries([...value.matchAll(/\{(\w+)\}/g)].map(([, name]) => [name, `{${name}}`]));
      for (const key of Object.keys(flat)) expect(t(key as Parameters<typeof t>[0], echo(flat[key]) as Parameters<typeof t>[1])).toBe(flat[key]);
      for (const state of states) expect(flat["demo.adaptiveApprovals.states." + state]).toBeTruthy();
      for (const type of suggestionTypes) expect(flat["demo.adaptiveApprovals.types." + type + ".why"]).toBeTruthy();
    }
  });
  it.each(captureCases)("renders $id without missing messages", value => {
    render(<Gallery {...value} />);
    expect(screen.getByTestId("approval-screen")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/demo\.adaptiveApprovals|undefined|\[object Object\]/);
  });
  it("requires confirmation before approving and does not claim application", () => {
    render(<Gallery screen="detail" />);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(screen.queryByText("Confirmed receipt")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirm decision" }));
    expect(screen.getByText("Confirmed receipt")).toBeTruthy();
    expect(screen.queryByText("Changes start from the next lesson.")).toBeNull();
  });
  it.each(["Approve", "Amend", "Decline", "Not now", "Undo approval"])("restores keyboard focus to the remounted %s trigger on Cancel", label => {
    render(<Gallery screen="detail" state={label === "Undo approval" ? "approved" : "pending"} />);
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Confirm decision" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: label }));
  });
  it("supports amend, decline, defer and confirmed undo without a network call", () => {
    for (const label of ["Amend", "Decline", "Not now", "Undo approval"]) {
      cleanup(); render(<Gallery screen="detail" state={label === "Undo approval" ? "approved" : "pending"} />);
      fireEvent.click(screen.getByRole("button", { name: label }));
      if (label === "Amend") fireEvent.change(screen.getByLabelText("Your proposed change"), { target: { value: "Optional visual cue" } });
      fireEvent.click(screen.getByRole("button", { name: "Confirm decision" }));
      expect(screen.getByText("Confirmed receipt")).toBeTruthy();
    }
  });
  it("keeps parent approval required after a delegated teacher decision", () => {
    render(<Gallery screen="detail" role="teacher" delegation type="delivery_level_change" />);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm decision" }));
    expect(screen.getAllByText(/Parent · waiting/).length).toBeGreaterThan(0);
    expect(screen.queryByText("Confirmed receipt")).toBeNull();
  });
  it("opens notification targets and a truthful IEP handoff", () => {
    render(<Gallery screen="notifications" />);
    fireEvent.click(screen.getAllByRole("button", { name: "Review suggestion" })[2]);
    expect(screen.getAllByText(/Another adult already decided/).length).toBeGreaterThan(0);
    cleanup(); render(<Gallery screen="detail" state="iep" />);
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open the IEP handoff" }));
    expect(screen.getByText(/B4 must provide/)).toBeTruthy();
  });
  it("records synthetic care-team contributions with no profile receipt", () => {
    render(<Gallery screen="careTeam" role="therapist" />);
    fireEvent.change(screen.getByLabelText("Your comment"), { target: { value: "Visual examples helped participation." } });
    fireEvent.click(screen.getByRole("button", { name: "Send for review" }));
    expect(within(screen.getByTestId("approval-screen")).getByText(/durable fixture receipt/)).toBeTruthy();
    expect(screen.queryByText("Changes start from the next lesson.")).toBeNull();
  });
});
