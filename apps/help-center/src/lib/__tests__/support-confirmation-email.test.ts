import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sendConfirmationEmail } from "../support";

const record = {
  requestId: "AIVO-HC-1A2B3C4D",
  name: "Jordan Lee",
  email: "jordan@example.com",
  subject: "Help adding a learner",
};

describe("sendConfirmationEmail", () => {
  const env = { ...process.env };
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    process.env.COMMS_SVC_URL = "http://comms.test/";
    process.env.INTERNAL_SERVICE_TOKEN = "internal-test-token";
    fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: "queued", messageId: "m-1" }), { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...env };
  });

  it("posts the support-ack shape to the internal route with the internal key", async () => {
    await sendConfirmationEmail(record);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://comms.test/api/comms/internal/support-ack");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-internal-key"]).toBe("internal-test-token");
    expect(headers.authorization).toBeUndefined();
    expect(JSON.parse(String(init.body))).toEqual({
      to: "jordan@example.com",
      requestId: "AIVO-HC-1A2B3C4D",
      name: "Jordan Lee",
      subject: "Help adding a learner",
    });
  });

  it("never calls the locked /api/comms/send relay", async () => {
    await sendConfirmationEmail(record);
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).not.toContain("/api/comms/send");
  });

  it("does not throw when comms-svc rejects the request", async () => {
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 403 }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(sendConfirmationEmail(record)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("skips the call when COMMS_SVC_URL is unset", async () => {
    delete process.env.COMMS_SVC_URL;
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await sendConfirmationEmail(record);
    expect(fetchMock).not.toHaveBeenCalled();
    info.mockRestore();
  });
});
