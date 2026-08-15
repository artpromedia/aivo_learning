/**
 * ModelOpsConfirmDialog static render (spec 04): opens DISARMED (confirm
 * button disabled), names the 8-char reason floor and where the reason is
 * stored, renders the typed phrase in mono red, the second-approver field,
 * the actor + authority honesty line, the receipt promise, and the roles
 * footer. Interactive arming lives in the pure confirmArmed logic (tested in
 * model-ops-candidates-bakeoffs.test.ts).
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ModelOpsConfirmDialog,
  type ModelOpsConfirmConfig,
} from "@/components/model-ops/ModelOpsConfirmDialog";
import { revokeTypedPhrase } from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";

function renderDialog(overrides: Partial<ModelOpsConfirmConfig> = {}) {
  return renderToStaticMarkup(
    <ModelOpsConfirmDialog
      config={{
        title: "Revoke the base approval of Qwen2.5-72B?",
        tone: "danger",
        impact: ["Campaigns can no longer load it."],
        recovery: ["A fresh two-person approval."],
        pins: [{ label: "candidate", value: "cand-qwen-72b" }],
        typedPhrase: revokeTypedPhrase("cand-qwen-72b"),
        requireSecondApprover: false,
        reasonStoredOn: "the candidate row",
        authorityLine: COPY.modelOps.stepUpGuardedLine,
        rolesCaption: "Platform Administrator, Legal & Compliance, Security Reviewer",
        confirmLabel: "Revoke base",
        onConfirm: () => {},
        ...overrides,
      }}
      operatorName="Amara Fields"
      operatorEmail="amara@aivo.dev"
      onClose={() => {}}
    />,
  );
}

describe("ModelOpsConfirmDialog", () => {
  it("opens disarmed — the confirm button is disabled until the gates pass", () => {
    const html = renderDialog();
    // The LAST button is the confirm; the ghost Cancel is never disabled.
    const confirm = html.slice(html.lastIndexOf("<button"));
    expect(confirm).toContain("disabled");
    expect(confirm).toContain("Revoke base");
  });

  it("names the 8-character reason floor and where the reason is stored", () => {
    const html = renderDialog();
    expect(html).toContain("≥ 8 characters");
    expect(html).toContain("the candidate row");
    expect(html).toContain("the audit event");
  });

  it("renders the typed phrase REVOKE <ID> in mono red", () => {
    const html = renderDialog();
    expect(html).toContain("REVOKE cand-qwen-72b");
    expect(html).toContain("text-red-700");
  });

  it("renders the second-approver field when the two-person rule applies", () => {
    const html = renderDialog({
      typedPhrase: undefined,
      requireSecondApprover: true,
      tone: "neutral",
      confirmLabel: "Approve base",
    });
    expect(html).toContain("Second approver (must be a different operator)");
    expect(html).toContain("not you");
  });

  it("carries the actor line, authority honesty line, receipt promise and roles footer", () => {
    const html = renderDialog();
    expect(html).toContain("Acting as Amara Fields");
    expect(html).toContain("step-up guarded server-side");
    expect(html).toContain("never from an assumption");
    expect(html).toContain(
      "Roles that may perform this: Platform Administrator, Legal &amp; Compliance, Security Reviewer",
    );
  });

  it("renders pins verbatim", () => {
    const html = renderDialog();
    expect(html).toContain("cand-qwen-72b");
  });

  it("renders nothing when config is null", () => {
    const html = renderToStaticMarkup(
      <ModelOpsConfirmDialog
        config={null}
        operatorName="Amara Fields"
        operatorEmail="amara@aivo.dev"
        onClose={() => {}}
      />,
    );
    expect(html).toBe("");
  });
});
