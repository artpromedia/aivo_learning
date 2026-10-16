import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import type { Step } from "@aivo/lesson-shell";
import {
  DomainTaskPanel,
  FourTrackProgress,
  LanguagePairChips,
} from "@mobile/components/lessonShellDomain";

const t = (k: string, v?: Record<string, string>) => (v ? `${k}:${JSON.stringify(v)}` : k);
const step = (schema: string, payload: Record<string, unknown> = {}) =>
  ({ domainTask: { schema, construct: "c1", scored: true, payload } }) as unknown as Step;

describe("mobile DomainTaskPanel (D02/D03)", () => {
  it("renders nothing without domainTask", () => {
    const r = render(<DomainTaskPanel step={{ id: "s1" } as unknown as Step} onRespond={jest.fn()} t={t} />);
    expect(r.queryByTestId("domain-generic")).toBeNull();
    expect(r.queryByTestId("lingua-surface")).toBeNull();
  });
  it("unknown schema → honest generic fallback", () => {
    render(<DomainTaskPanel step={step("NOPE@v1")} onRespond={jest.fn()} t={t} />);
    expect(screen.getByTestId("domain-generic")).toBeTruthy();
  });
  it("LING-S surface sends {text} on check", () => {
    const onRespond = jest.fn();
    render(<DomainTaskPanel step={step("LING-S@v1", { prompt: "Say hola" })} onRespond={onRespond} t={t} />);
    fireEvent.changeText(screen.getByTestId("lingua-answer"), "hola");
    fireEvent.press(screen.getByText("lingua.check"));
    expect(onRespond).toHaveBeenCalledWith({ text: "hola" });
  });
  it("Lingua chips + four-track render", () => {
    render(<LanguagePairChips instruction="English" target="Spanish" t={t} />);
    expect(screen.getByTestId("lingua-pair-chips")).toBeTruthy();
    render(<FourTrackProgress tracks={{ listen: 40, read: null, speak: 10, write: null }} t={t} />);
    expect(screen.getByTestId("lingua-four-track")).toBeTruthy();
    expect(screen.getByTestId("track-speak")).toBeTruthy();
  });
});
