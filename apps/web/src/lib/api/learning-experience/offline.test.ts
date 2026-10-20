import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./transport", () => ({
  learningRead: vi.fn(),
}));

import { getOfflineCatalog } from "./offline";
import { learningRead } from "./transport";

describe("offline learning client", () => {
  beforeEach(() => vi.mocked(learningRead).mockReset());

  it("reads the learning-svc catalog route with an encoded learner id", async () => {
    vi.mocked(learningRead).mockResolvedValue({ status: "success", data: {} as never });
    await getOfflineCatalog("learner/a");
    expect(learningRead).toHaveBeenCalledWith("/api/learning/offline/catalog?learnerId=learner%2Fa");
  });
});
