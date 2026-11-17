// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { WorkspaceDraft } from "@aivo/tutor-surface-protocol";
import messages from "../../../../messages/en.json";

const recognition = vi.hoisted(() => ({ value: { start: vi.fn(), stop: vi.fn(), cancel: vi.fn(), listening: false, supported: true, eligible: true, permissionDenied: false }, transcript: null as null | ((text: string) => void) }));
vi.mock("@/lib/useSpeech", () => ({ useSpeechRecognition: (onTranscript: (text: string) => void) => { recognition.transcript = onTranscript; return recognition.value; } }));
import { StageSpeechAlternatives } from "./StageSpeechAlternatives";

const stage = { sessionId: "s", problemId: "say", revision: 1 };
function Harness({ consented = true, initial = null as WorkspaceDraft | null, onDraft = vi.fn(), dictatedRef = { current: null as string | null } }) {
  const [draft, setDraft] = React.useState<WorkspaceDraft | null>(initial);
  return <NextIntlClientProvider locale="en" messages={{ stageAudio: messages.stageAudio }}><StageSpeechAlternatives stage={stage} surfaceId="say:speech" locale="es-ES" draft={draft} consented={consented} onDraft={(next) => { onDraft(next); setDraft(next); }} dictatedRef={dictatedRef} /></NextIntlClientProvider>;
}

describe("stage speech alternatives", () => {
  afterEach(() => { cleanup(); recognition.value = { ...recognition.value, listening: false, supported: true, eligible: true, permissionDenied: false }; });
  it("typed text becomes a text draft on the speech surface", () => {
    const onDraft = vi.fn();
    render(<Harness onDraft={onDraft} />);
    fireEvent.change(screen.getByLabelText("Type what you said"), { target: { value: "hola" } });
    expect(onDraft).toHaveBeenLastCalledWith({ kind: "text", surfaceId: "say:speech", value: "hola" });
  });
  it("self-attestation is the reserved selection and is announced, never a recording", () => {
    const onDraft = vi.fn();
    render(<Harness onDraft={onDraft} />);
    fireEvent.click(screen.getByRole("button", { name: "I said it out loud" }));
    expect(onDraft).toHaveBeenLastCalledWith({ kind: "selection", surfaceId: "say:speech", ids: ["said-aloud"] });
    expect(screen.getByRole("status").textContent).toBe("You said it out loud. Tap Submit when you're ready.");
  });
  it("talk to type starts only from its own button and fills editable text marked as dictation", async () => {
    const dictatedRef = { current: null as string | null };
    render(<Harness dictatedRef={dictatedRef} />);
    expect(recognition.value.start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Talk to type" }));
    expect(recognition.value.start).toHaveBeenCalledTimes(1);
    await act(async () => { recognition.transcript?.("  hola amigo "); });
    expect((screen.getByLabelText("Type what you said") as HTMLTextAreaElement).value).toBe("hola amigo");
    expect(dictatedRef.current).toBe("hola amigo");
    expect(screen.getByRole("status").textContent).toContain("It isn't a recording check.");
    fireEvent.change(screen.getByLabelText("Type what you said"), { target: { value: "hola amiga" } });
    expect(dictatedRef.current).toBeNull();
  });
  it("without consent, talk to type is honestly unavailable and typing/tapping remain", () => {
    render(<Harness consented={false} />);
    expect(screen.queryByRole("button", { name: "Talk to type" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Talk to type isn't available here. You can type or tap instead.");
    expect(screen.getByRole("button", { name: "I said it out loud" })).toBeTruthy();
  });
  it("a denied microphone is reported only from the browser's own denial", () => {
    recognition.value = { ...recognition.value, permissionDenied: true };
    render(<Harness />);
    expect(screen.getByRole("status").textContent).toBe("The microphone is turned off, so talk to type can't listen.");
  });
});
