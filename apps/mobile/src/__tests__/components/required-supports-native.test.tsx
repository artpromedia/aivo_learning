import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "fs";
import path from "path";

jest.mock("@/lib/api/profile-visibility", () => ({
  requestExpandedExplanation: jest.fn(),
  getExpandedExplanation: jest.fn(),
  explainerMediaHref: (endpoint: string | undefined) =>
    endpoint && /^\/api\/learning\/lesson-shell\/[A-Za-z0-9-]+\/explainer\/media\/[A-Za-z0-9-]+$/.test(endpoint)
      ? `https://app.test/api/bff/learning${endpoint}`
      : null,
}));
import { getExpandedExplanation, requestExpandedExplanation } from "@/lib/api/profile-visibility";
import {
  AccessBarrierNoticeNative,
  ExpandedExplanationNative,
  RequiredSupportsStripNative,
} from "@mobile/components/requiredSupports";

const FX = path.resolve(__dirname, "../../../../../docs/adaptive-learning/fixtures/profile-visibility-recap");
const fx = (name: string) => JSON.parse(readFileSync(path.join(FX, `${name}.json`), "utf8"));

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe("native required supports (server fixtures)", () => {
  it("shows the server label and reports presented", () => {
    const onReport = jest.fn();
    render(<RequiredSupportsStripNative supports={fx("prepare.ready.required-read-aloud")} stepId="s1" onReport={onReport} onRetry={jest.fn()} />);
    expect(screen.getByText(/Words read aloud/)).toBeTruthy();
    expect(onReport).toHaveBeenCalledWith("read_aloud", "presented");
  });

  it("unavailable support offers retry; withdrawn authority hides it and shows the notice", () => {
    const plan = fx("prepare.ready.required-read-aloud");
    const down = { ...plan, supports: plan.supports.map((s: object) => ({ ...s, state: "unavailable" })) };
    const onRetry = jest.fn();
    const { rerender } = render(<RequiredSupportsStripNative supports={down} stepId="s1" onReport={jest.fn()} onRetry={onRetry} />);
    fireEvent.press(screen.getByTestId("required-supports-retry"));
    expect(onRetry).toHaveBeenCalled();
    rerender(<RequiredSupportsStripNative supports={down} stepId="s1" onReport={jest.fn()} onRetry={onRetry} notice="authority_withdrawn" />);
    expect(screen.queryByTestId("required-supports-retry")).toBeNull();
    expect(screen.getByTestId("supports-reconcile-notice")).toBeTruthy();
  });

  it("an access-barrier answer is a calm notice, never a miss", () => {
    const answer = fx("answer.access-barrier");
    render(<AccessBarrierNoticeNative supportKeys={answer.accessBarrier.supportKeys} supports={fx("prepare.ready.required-read-aloud")} />);
    expect(screen.getByTestId("access-barrier-notice")).toBeTruthy();
    expect(screen.queryByText(/incorrect|wrong/i)).toBeNull();
  });

  it("the longer explanation is optional and reads text-first when no ready video exists", async () => {
    (requestExpandedExplanation as jest.Mock).mockResolvedValue({ status: "success", data: fx("explainer.expanded.preview-ready") });
    render(<ExpandedExplanationNative sessionId="sess" purpose="preview" />);
    expect(screen.getByTestId("expanded-offer")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button"));
    });
    expect(screen.getByTestId("expanded-explanation")).toBeTruthy();
    expect(requestExpandedExplanation).toHaveBeenCalledWith("sess", { purpose: "preview" });
  });

  it("AG2: expanded overview plays ready video via expo-video (no autoplay), seeks by section, shows transcript caption fallback, and falls back on error or offline", async () => {
    const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
    const { useNetworkState } = require("expo-network") as { useNetworkState: jest.Mock };
    const origFetch = global.fetch;
    // Simulate a failing VTT fetch so transcript-backed fallbackCues must still render captions.
    global.fetch = jest.fn(async () => ({ ok: false, text: async () => "" })) as unknown as typeof fetch;

    try {
      const base = fx("explainer.expanded.preview-ready");
      const readyVideoDesc = {
        ...base,
        durationSec: 210,
        render: { status: "ready", pending: false, narration: "synthetic_voice" },
        playbackMode: "encoded_video",
        media: [
          {
            kind: "mp4",
            renditionId: "11111111-1111-4111-8111-111111111111",
            endpoint: "/api/learning/lesson-shell/sess/explainer/media/11111111-1111-4111-8111-111111111111",
            durationMs: 210_000,
          },
          {
            kind: "captions",
            renditionId: "33333333-3333-4333-8333-333333333333",
            endpoint: "/api/learning/lesson-shell/sess/explainer/media/33333333-3333-4333-8333-333333333333",
            language: "en",
          },
        ],
      };

      (requestExpandedExplanation as jest.Mock).mockResolvedValue({ status: "success", data: readyVideoDesc });
      const view = render(<ExpandedExplanationNative sessionId="sess" purpose="preview" />);
      await act(async () => {
        fireEvent.press(screen.getByRole("button"));
      });

      expect(screen.getByTestId("expanded-video")).toBeTruthy();
      // P2: captions still render from transcript fallbackCues even when VTT fetch fails.
      expect(screen.getByTestId("explainer-video-captions")).toBeTruthy();

      const player = useVideoPlayer.mock.results[useVideoPlayer.mock.results.length - 1].value as {
        play: jest.Mock;
        currentTime: number;
        __emit: (event: string, payload?: unknown) => void;
      };
      // Zero autoplay audio when opening the expanded overview.
      expect(player.play).not.toHaveBeenCalled();

      // Tapping a later section seeks the video to that section's startMs.
      if (base.sections?.length > 1) {
        fireEvent.press(screen.getByText(base.sections[1].title));
        expect(player.currentTime).toBe(base.sections[1].startMs / 1000);
      }

      // Playback error falls back immediately to sections + transcript text.
      act(() => {
        player.__emit("statusChange", { status: "error", error: { message: "network drop" } });
      });
      expect(screen.queryByTestId("expanded-video")).toBeNull();
      expect(screen.getByTestId("expanded-render-state")).toBeTruthy();
      view.unmount();

      // Offline falls back to text/sections without mounting expo-video.
      useVideoPlayer.mockClear();
      useNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });
      try {
        render(<ExpandedExplanationNative sessionId="sess" purpose="preview" />);
        await act(async () => {
          fireEvent.press(screen.getByRole("button"));
        });
        expect(screen.queryByTestId("expanded-video")).toBeNull();
        expect(useVideoPlayer).not.toHaveBeenCalled();
        expect(screen.getByTestId("expanded-render-state")).toBeTruthy();
      } finally {
        useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });
      }
    } finally {
      global.fetch = origFetch;
    }
  });

  it("AG2 P2: retries a failed pending-render poll and mounts video once a subsequent poll succeeds", async () => {
    jest.useFakeTimers();
    const base = fx("explainer.expanded.preview-ready");
    const pendingDesc = {
      ...base,
      render: { status: "running", pending: true, narration: null },
      media: [],
    };
    const readyDesc = {
      ...base,
      durationSec: 210,
      render: { status: "ready", pending: false, narration: "synthetic_voice" },
      playbackMode: "encoded_video",
      media: [
        {
          kind: "mp4",
          renditionId: "11111111-1111-4111-8111-111111111111",
          endpoint: "/api/learning/lesson-shell/sess/explainer/media/11111111-1111-4111-8111-111111111111",
          durationMs: 210_000,
        },
      ],
    };

    (requestExpandedExplanation as jest.Mock).mockResolvedValue({ status: "success", data: pendingDesc });
    (getExpandedExplanation as jest.Mock)
      .mockResolvedValueOnce({ status: "error", error: { code: "TRANSIENT" } })
      .mockResolvedValueOnce({ status: "success", data: readyDesc });

    render(<ExpandedExplanationNative sessionId="sess" purpose="preview" />);
    await act(async () => {
      fireEvent.press(screen.getByRole("button"));
    });
    expect(screen.getByTestId("expanded-render-state")).toBeTruthy();

    // First poll fails transiently; effect must schedule a retry instead of stalling.
    await act(async () => {
      jest.advanceTimersByTime(4000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getExpandedExplanation).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("expanded-video")).toBeNull();

    // Second poll succeeds and mounts the native video player.
    await act(async () => {
      jest.advanceTimersByTime(4000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getExpandedExplanation).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("expanded-video")).toBeTruthy();
  });

  it("AG2 P2: discards an obsolete overview response if sessionId or purpose changes mid-flight", async () => {
    let resolveStale!: (val: unknown) => void;
    const stalePromise = new Promise((resolve) => {
      resolveStale = resolve;
    });
    (requestExpandedExplanation as jest.Mock).mockReturnValueOnce(stalePromise);

    const view = render(<ExpandedExplanationNative sessionId="sess-old" purpose="preview" />);
    fireEvent.press(screen.getByRole("button"));

    // Navigate to a new session while the previous request is still in flight.
    view.rerender(<ExpandedExplanationNative sessionId="sess-new" purpose="preview" />);
    expect(screen.getByTestId("expanded-offer")).toBeTruthy();

    // Old request resolves after session change — must be discarded.
    await act(async () => {
      resolveStale({ status: "success", data: fx("explainer.expanded.preview-ready") });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.queryByTestId("expanded-explanation")).toBeNull();
    expect(screen.getByTestId("expanded-offer")).toBeTruthy();
  });

  it("AG2 P2: chunks multi-sentence transcript blocks into readable fallback captions", async () => {
    const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
    const origFetch = global.fetch;
    global.fetch = jest.fn(async () => ({ ok: false, text: async () => "" })) as unknown as typeof fetch;

    try {
      const base = fx("explainer.expanded.preview-ready");
      const longParagraph =
        "Fractions name equal parts of one whole bar. Compare halves and fourths by checking the size of each piece. Fewer equal pieces means each piece is bigger.";
      const readyDesc = {
        ...base,
        durationSec: 60,
        render: { status: "ready", pending: false, narration: "synthetic_voice" },
        playbackMode: "encoded_video",
        transcript: [{ sceneId: "s1", label: "Intro", startMs: 0, text: longParagraph }],
        media: [
          {
            kind: "mp4",
            renditionId: "11111111-1111-4111-8111-111111111111",
            endpoint: "/api/learning/lesson-shell/sess/explainer/media/11111111-1111-4111-8111-111111111111",
            durationMs: 60_000,
          },
        ],
      };

      (requestExpandedExplanation as jest.Mock).mockResolvedValue({ status: "success", data: readyDesc });
      render(<ExpandedExplanationNative sessionId="sess" purpose="preview" />);
      await act(async () => {
        fireEvent.press(screen.getByRole("button"));
      });

      const collectText = (node: unknown): string => {
        if (typeof node === "string") return node;
        if (Array.isArray(node)) return node.map(collectText).join(" ");
        if (node && typeof node === "object" && "children" in node) {
          return collectText((node as { children: unknown }).children);
        }
        return "";
      };

      const captionBox = screen.getByTestId("explainer-video-captions");
      const firstCaptionText = collectText(captionBox).replace(/\s+/g, " ").trim();
      expect(firstCaptionText).toContain("Fractions name equal parts of one whole bar.");
      // Must NOT dump the entire multi-sentence paragraph into the caption overlay at once.
      expect(firstCaptionText).not.toContain("Fewer equal pieces means each piece is bigger.");

      // Advancing playhead advances to the later caption chunk.
      const player = useVideoPlayer.mock.results[useVideoPlayer.mock.results.length - 1].value as {
        __emit: (event: string, payload?: unknown) => void;
      };
      act(() => {
        player.__emit("timeUpdate", { currentTime: 50 });
      });
      const lateCaptionText = collectText(screen.getByTestId("explainer-video-captions")).replace(/\s+/g, " ").trim();
      expect(lateCaptionText).toContain("Fewer equal pieces means each piece is bigger.");
    } finally {
      global.fetch = origFetch;
    }
  });
});

