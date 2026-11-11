/**
 * Native guardian signing + family requests (ParentIepFamilyActions): the
 * signature binds to EXACTLY the served contentHash and only reports success
 * after a re-read shows the receipt; a request keeps one clientRequestId
 * across retries and a reply sends expectedVersion.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ scenario: "populated" }) }));

const mockStatus = jest.fn();
const mockSign = jest.fn();
const mockList = jest.fn();
const mockCreate = jest.fn();
const mockGet = jest.fn();
const mockTransition = jest.fn();
jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getFamilySignatureStatus: (...a: unknown[]) => mockStatus(...a),
  listFamilyRequests: (...a: unknown[]) => mockList(...a),
  createFamilyRequest: (...a: unknown[]) => mockCreate(...a),
  getFamilyRequest: (...a: unknown[]) => mockGet(...a),
  transitionFamilyRequest: (...a: unknown[]) => mockTransition(...a),
  isOpenFamilyRequestState: (s: string) => !["closed", "withdrawn"].includes(s),
  newClientRequestId: (p: string) => `${p}-key-${Math.random()}`,
}));
jest.mock("@/components/staff-iep/decide/canonicalWire", () => ({
  createVersionSignature: (...a: unknown[]) => mockSign(...a),
}));

import { FamilySignatureCard, FamilyRequestsCard } from "@mobile/screens/ParentIepFamilyActions";

const HASH = "a".repeat(64);
const STATUS = {
  versionId: "v1", versionNumber: 3, versionState: "in_review", contentHash: HASH, relationship: "guardian",
  signerRole: "parent_guardian", signatureRequired: true, signable: true, notSignableReason: null, signed: false,
  mySignatures: [] as unknown[], asOf: "2026-08-25T16:00:00.000Z",
};
const REQUEST = {
  id: "req-1", reference: "FR-ABCD2345", learnerId: "l1", planId: "p1", versionId: "v1", topic: "service",
  concern: "More speech minutes?", evidence: "", state: "acknowledged", version: 2, requesterRelationship: "guardian",
  routed: true, acknowledgedAt: null, respondedAt: null, withdrawnAt: null, closedAt: null,
  createdAt: "2026-09-01T10:00:00.000Z", updatedAt: "2026-09-01T10:00:00.000Z",
};
const ok = (data: unknown) => Promise.resolve({ status: "success", data });

beforeEach(() => {
  for (const m of [mockStatus, mockSign, mockList, mockCreate, mockGet, mockTransition]) m.mockReset();
});

describe("FamilySignatureCard", () => {
  it("binds to the served hash, omits consentEstablishing, and confirms by re-read", async () => {
    mockStatus.mockReturnValueOnce(ok(STATUS)).mockReturnValue(
      ok({ ...STATUS, signed: true, signable: false, mySignatures: [{ id: "sig-1", signerRole: "parent_guardian", intent: "agreement", signatureKind: "typed", consentEstablishing: false, signedAt: "2026-08-25T17:00:00.000Z", validity: "valid", versionHash: HASH }] }),
    );
    mockSign.mockReturnValue(ok({ id: "sig-1" }));
    render(<FamilySignatureCard versionId="v1" offline={false} />);
    const boxes = await screen.findAllByRole("checkbox");
    boxes.forEach((b) => fireEvent.press(b));
    fireEvent.changeText(screen.getByLabelText("Type your full name to sign"), "Rosa Diaz");
    fireEvent.press(screen.getByText("Sign my line"));
    await waitFor(() => expect(screen.getByText(/Signed and recorded/)).toBeTruthy());
    const [versionId, body] = mockSign.mock.calls[0] as [string, Record<string, unknown>];
    expect(versionId).toBe("v1");
    expect(body.versionHash).toBe(HASH);
    expect(body).not.toHaveProperty("consentEstablishing");
    expect(mockStatus).toHaveBeenCalledTimes(3);
  });

  it("re-reads on a hash mismatch instead of claiming success", async () => {
    mockStatus.mockReturnValue(ok(STATUS));
    mockSign.mockReturnValue(Promise.resolve({ status: "error", error: { code: "version_hash_mismatch", message: "x" } }));
    render(<FamilySignatureCard versionId="v1" offline={false} />);
    (await screen.findAllByRole("checkbox")).forEach((b) => fireEvent.press(b));
    fireEvent.changeText(screen.getByLabelText("Type your full name to sign"), "Rosa Diaz");
    fireEvent.press(screen.getByText("Sign my line"));
    await waitFor(() => expect(mockStatus.mock.calls.length).toBeGreaterThan(1));
    expect(screen.queryByText(/Signed and recorded/)).toBeNull();
  });
});

describe("FamilyRequestsCard", () => {
  it("keeps one clientRequestId across a failed send and its retry", async () => {
    mockList.mockReturnValue(ok({ requests: [] }));
    mockCreate
      .mockReturnValueOnce(Promise.resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } }))
      .mockReturnValueOnce(ok({ request: REQUEST, history: [] }));
    mockGet.mockReturnValue(ok({ request: REQUEST, history: [] }));
    render(<FamilyRequestsCard learnerId="l1" versionId="v1" offline={false} />);
    fireEvent.press(await screen.findByText("Services"));
    fireEvent.changeText(screen.getByLabelText("Your concern"), "More speech minutes?");
    fireEvent.press(screen.getByText("Send to the school"));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    fireEvent.press(await screen.findByText("Send to the school"));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(2));
    const k1 = (mockCreate.mock.calls[0][1] as { clientRequestId: string }).clientRequestId;
    const k2 = (mockCreate.mock.calls[1][1] as { clientRequestId: string }).clientRequestId;
    expect(k1).toBe(k2);
    expect(mockCreate.mock.calls[0][1]).toMatchObject({ topic: "service", versionId: "v1" });
  });

  it("replies with expectedVersion on a persisted request", async () => {
    mockList.mockReturnValue(ok({ requests: [REQUEST] }));
    mockGet.mockReturnValue(ok({ request: REQUEST, history: [{ seq: 1, kind: "submitted", actorSide: "family", body: null, createdAt: REQUEST.createdAt }] }));
    mockTransition.mockReturnValue(ok({ request: { ...REQUEST, version: 3 }, history: [] }));
    render(<FamilyRequestsCard learnerId="l1" versionId="v1" offline={false} />);
    fireEvent.press(await screen.findByText(/FR-ABCD2345/));
    fireEvent.changeText(await screen.findByLabelText("Add a reply"), "Thanks");
    fireEvent.press(screen.getByText("Send reply"));
    await waitFor(() => expect(mockTransition).toHaveBeenCalled());
    const [id, action, input] = mockTransition.mock.calls[0] as [string, string, Record<string, unknown>];
    expect([id, action]).toEqual(["req-1", "reply"]);
    expect(input).toMatchObject({ body: "Thanks", expectedVersion: 2 });
  });
});
