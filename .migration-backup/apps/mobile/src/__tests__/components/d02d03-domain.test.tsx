import * as React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import type { Step } from "@aivo/lesson-shell";
import { answerNotSent } from "@/lib/lesson-shell/answerOutcome";
import {
  DomainTaskPanel,
  FourTrackProgress,
  LanguagePairChips,
} from "@mobile/components/lessonShellDomain";

const t = (k: string, v?: Record<string, string>) => (v ? `${k}:${JSON.stringify(v)}` : k);
const step = (schema: string, payload: Record<string, unknown> = {}, id = "s1") =>
  ({ id, domainTask: { schema, construct: "c1", scored: true, payload } }) as unknown as Step;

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
  it("LING-S surface sends {text} on check", async () => {
    const onRespond = jest.fn();
    render(<DomainTaskPanel step={step("LING-S@v1", { prompt: "Say hola" })} onRespond={onRespond} t={t} />);
    fireEvent.changeText(screen.getByTestId("lingua-answer"), "hola");
    await act(async () => {
      fireEvent.press(screen.getByText("lingua.check"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onRespond).toHaveBeenCalledWith({ text: "hola" });
  });
  it.each([
    ["CAD-BEAT@v1", { beats: 2 }, "cadenceTapTiming"],
    ["CAD-NOTE@v1", { notes: ["A"] }, "cadenceNoteNames"],
    ["MUSE-PROC@v1", { prompt: "Make art" }, "museTypedOnly"],
    ["VIG-HLTH@v1", { topic: "Move" }, "vigorProposed"],
    ["FRG-OUT@v1", { sections: ["Build"] }, "forgeReported"],
    ["FRG-PROC@v1", { steps: ["Build"] }, "forgeReported"],
    ["SPARK-POE@v1", {}, "sparkObsInference"],
  ])("shows the native capability note for %s", (schema, payload, capability) => {
    render(<DomainTaskPanel step={step(schema, payload)} onRespond={jest.fn()} t={t} />);
    expect(screen.getByTestId("d02-capability-note").props.children).toBe(
      `redteamD02.capability.${capability}`,
    );
  });
  it("Echo sends typed text as {message}", async () => {
    const onRespond = jest.fn();
    render(<DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} t={t} />);
    fireEvent.changeText(screen.getByTestId("echo-typed-message"), "I need a break");
    await act(async () => {
      fireEvent.press(screen.getByTestId("d02-submit-button"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onRespond).toHaveBeenCalledWith({ message: "I need a break" });
  });
  it("shows native pending and unconfirmed states while retaining typed input", async () => {
    let resolve: ((value: null) => void) | undefined;
    const onRespond = jest.fn(
      () =>
        new Promise<null>((done) => {
          resolve = done;
        }),
    );
    render(<DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} t={t} />);
    const input = screen.getByTestId("echo-typed-message");
    fireEvent.changeText(input, "Please help");
    await act(async () => {
      fireEvent.press(screen.getByTestId("d02-submit-button"));
    });
    expect(screen.getByTestId("d02-submit-pending")).toBeTruthy();
    expect(screen.getByTestId("d02-submit-button").props.accessibilityState.disabled).toBe(true);
    await act(async () => {
      resolve?.(null);
      await onRespond.mock.results[0].value;
      await Promise.resolve();
    });
    expect(screen.getByTestId("d02-submit-unconfirmed").props.children).toBe("redteamD02.unconfirmed");
    expect(screen.getByTestId("echo-typed-message").props.value).toBe("Please help");
    expect(screen.getByTestId("d02-submit-button").props.accessibilityState.disabled).toBe(false);
  });
  it("shows nothing when a busy answer is not sent", async () => {
    const onRespond = jest.fn().mockResolvedValue(answerNotSent("busy"));
    render(<DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} t={t} />);
    fireEvent.changeText(screen.getByTestId("echo-typed-message"), "Please help");
    await act(async () => {
      fireEvent.press(screen.getByTestId("d02-submit-button"));
      await onRespond.mock.results[0].value;
      await Promise.resolve();
    });
    expect(screen.queryByTestId("d02-submit-unconfirmed")).toBeNull();
    expect(screen.queryByTestId("d02-submit-pending")).toBeNull();
    expect(screen.getByTestId("echo-typed-message").props.value).toBe("Please help");
    expect(screen.getByTestId("d02-submit-button").props.accessibilityState.disabled).toBe(false);
  });
  it("shows unconfirmed when native submission throws", async () => {
    const onRespond = jest.fn().mockRejectedValue(new Error("offline"));
    render(<DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} t={t} />);
    fireEvent.changeText(screen.getByTestId("echo-typed-message"), "Please help");
    await act(async () => {
      fireEvent.press(screen.getByTestId("d02-submit-button"));
      await onRespond.mock.results[0].value.catch(() => undefined);
      await Promise.resolve();
    });
    expect(screen.getByTestId("d02-submit-unconfirmed").props.children).toBe("redteamD02.unconfirmed");
    expect(screen.getByTestId("echo-typed-message").props.value).toBe("Please help");
  });
  it("renders only a server-provided evidence tier", async () => {
    const onRespond = jest.fn().mockResolvedValue({
      result: "correct",
      validity: "valid",
      independence: "independent",
      countsTowardMastery: true,
    });
    render(<DomainTaskPanel step={step("VIG-HLTH@v1", { topic: "Move" })} onRespond={onRespond} t={t} />);
    await act(async () => {
      fireEvent.press(screen.getByText("domain.share"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("d02-evidence-tier").props.children).toBe(
      "redteamD02.evidence.independent",
    );
  });
  it("clears verdict evidence when the task identity changes", async () => {
    const onRespond = jest.fn().mockResolvedValue({
      result: "correct",
      validity: "valid",
      independence: "supported",
      countsTowardMastery: false,
    });
    const r = render(<DomainTaskPanel step={step("VIG-HLTH@v1", { topic: "Move" }, "A")} onRespond={onRespond} t={t} />);
    await act(async () => {
      fireEvent.press(screen.getByText("domain.share"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("d02-evidence-tier").props.children).toBe("redteamD02.evidence.supported");
    r.rerender(<DomainTaskPanel step={step("VIG-HLTH@v1", { topic: "Move" }, "B")} onRespond={onRespond} t={t} />);
    expect(screen.queryByTestId("d02-evidence-tier")).toBeNull();
    expect(screen.queryByTestId("d02-submit-unconfirmed")).toBeNull();
  });
  it("drops a late verdict after the task identity changes", async () => {
    let resolve: ((value: unknown) => void) | undefined;
    const onRespond = jest.fn(() => new Promise((done) => { resolve = done; }));
    const r = render(<DomainTaskPanel step={step("VIG-HLTH@v1", { topic: "Move" }, "A")} onRespond={onRespond} t={t} />);
    await act(async () => {
      fireEvent.press(screen.getByText("domain.share"));
    });
    r.rerender(<DomainTaskPanel step={step("VIG-HLTH@v1", { topic: "Move" }, "B")} onRespond={onRespond} t={t} />);
    await act(async () => {
      resolve?.({ result: "correct", validity: "valid", independence: "independent", countsTowardMastery: true });
      await Promise.resolve();
    });
    expect(screen.queryByTestId("d02-evidence-tier")).toBeNull();
    expect(screen.queryByTestId("d02-submit-unconfirmed")).toBeNull();
  });
  it("Lingua chips + four-track render", () => {
    render(<LanguagePairChips instruction="English" target="Spanish" t={t} />);
    expect(screen.getByTestId("lingua-pair-chips")).toBeTruthy();
    render(<FourTrackProgress tracks={{ listen: 40, read: null, speak: 10, write: null }} t={t} />);
    expect(screen.getByTestId("lingua-four-track")).toBeTruthy();
    expect(screen.getByTestId("track-speak")).toBeTruthy();
  });
});
