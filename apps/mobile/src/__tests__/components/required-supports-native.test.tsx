import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync } from "fs";
import path from "path";

jest.mock("@/lib/api/profile-visibility", () => ({ requestExpandedExplanation: jest.fn() }));
import { requestExpandedExplanation } from "@/lib/api/profile-visibility";
import {
  AccessBarrierNoticeNative,
  ExpandedExplanationNative,
  RequiredSupportsStripNative,
} from "@mobile/components/requiredSupports";

const FX = path.resolve(__dirname, "../../../../../docs/adaptive-learning/fixtures/profile-visibility-recap");
const fx = (name: string) => JSON.parse(readFileSync(path.join(FX, `${name}.json`), "utf8"));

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

  it("the longer explanation is optional and reads text-first from the server descriptor", async () => {
    (requestExpandedExplanation as jest.Mock).mockResolvedValue({ status: "success", data: fx("explainer.expanded.preview-ready") });
    render(<ExpandedExplanationNative sessionId="sess" purpose="preview" />);
    expect(screen.getByTestId("expanded-offer")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button"));
    });
    expect(screen.getByTestId("expanded-explanation")).toBeTruthy();
    expect(requestExpandedExplanation).toHaveBeenCalledWith("sess", { purpose: "preview" });
  });
});
