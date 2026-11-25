// @vitest-environment jsdom
import * as React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import assert from "node:assert/strict";
import { it } from "vitest";
import { Provisioning } from "./Provisioning";
import { liveProvisioning } from "./ProvisioningApi";
import {
  parseStaffCsv,
  validateStaffRows,
  usablePreview,
  type ProvisioningGateway,
  type ProvisioningScreen,
} from "./ProvisioningModel";

const campus = { id: "authorized-campus", name: "Assigned School", code: "AC" };
const rows = parseStaffCsv(
  'name,email,school_code\r\n"West, Casey",casey@school.example,AC\r\n',
);
it("parses quoted CSV, physical line numbers, BOM and CRLF", () => {
  assert.deepEqual(rows, [
    {
      line: 2,
      name: "West, Casey",
      email: "casey@school.example",
      school_code: "AC",
    },
  ]);
  const source =
    '\ufeffname,email,school_code\n\n"Lee\nFox",lee@school.example,AC\n';
  assert.equal(parseStaffCsv(source)[0].line, 3);
  assert.throws(
    () => parseStaffCsv('name,email,school_code\n"unclosed'),
    /Close the quoted/,
  );
  assert.throws(
    () => parseStaffCsv("name,email,school_code\nname,email,AC,EXTRA"),
    /three columns/,
  );
});
it("validates every duplicate, rejects a foreign campus and rechecks corrected rows", () => {
  const invalid = [
    rows[0],
    { ...rows[0], line: 3, email: rows[0].email.toUpperCase() },
    { ...rows[0], line: 4, school_code: "SIB", email: "bad" },
  ];
  const issues = validateStaffRows(invalid, [campus]);
  assert.match(issues[0].join(" "), /Repeated/);
  assert.match(issues[1].join(" "), /Repeated/);
  assert.match(issues[2].join(" "), /email/);
  assert.match(issues[2].join(" "), /authorized/);
  assert.deepEqual(validateStaffRows(rows, [campus]), [[]]);
});
it("requires a complete current server receipt for exactly the reviewed CSV lines", () => {
  const receipt = {
    id: "p",
    hash: "hash",
    revision: "r1",
    expiresAt: "2027-01-01T00:00:00Z",
    included: [2],
    issues: [],
  };
  const now = Date.parse("2026-10-01T00:00:00Z");
  assert.equal(usablePreview(receipt, [2], now), true);
  for (const patch of [
    { included: [] },
    { included: [2, 2] },
    { included: [3] },
    { hash: "" },
    { issues: ["Review campus"] },
    { expiresAt: "2026-01-01T00:00:00Z" },
  ]) {
    assert.equal(usablePreview({ ...receipt, ...patch }, [2], now), false);
  }
});
it("declines the legacy validator's counts and never calls the raw-CSV writer", async () => {
  const original = globalThis.fetch,
    calls: string[] = [];
  globalThis.fetch = async (path) => {
    calls.push(String(path));
    return new Response(JSON.stringify({ validRows: 1, errorRows: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await assert.rejects(
      liveProvisioning.previewBatch(
        { screen: "SA2", scopeId: campus.id },
        rows,
        [campus],
      ),
      /scope-bound/,
    );
    assert.equal(calls.length, 1);
    assert.ok(calls[0].endsWith("/validate"));
  } finally {
    globalThis.fetch = original;
  }
});

async function render(
  screen: ProvisioningScreen,
  scopeId: string | null,
  api: Partial<ProvisioningGateway>,
) {
  const node = document.createElement("div");
  document.body.append(node);
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(node);
  const gateway = { ...liveProvisioning, ...api };
  const show = async (s: ProvisioningScreen, id: string | null) => {
    await act(async () => {
      root.render(<Provisioning screen={s} scopeId={id} gateway={gateway} />);
    });
  };
  await show(screen, scopeId);
  return {
    node,
    show,
    close: async () => {
      await act(async () => root.unmount());
      node.remove();
    },
  };
}
it("requires school scope before contacting any school data source", async () => {
  let calls = 0;
  const ui = await render("SA2", null, {
    schoolStaff: async () => {
      calls++;
      return { school: campus, invites: [] };
    },
  });
  try {
    assert.equal(calls, 0);
    assert.match(ui.node.textContent || "", /verified school assignment/);
  } finally {
    await ui.close();
  }
});
it("keeps school invitation and roster reads separate from a confirmed class or completed school setup", async () => {
  const ui = await render("SA2", campus.id, {
    schoolSetup: async () => ({ confirmed: false }),
    schoolStaff: async () => ({ school: campus, invites: [] }),
    classes: async () => [
      { id: "sec", name: "Room 2", grade: "3", learners: 16, instructors: 1 },
    ],
    discrepancies: async () => [],
  });
  try {
    assert.match(ui.node.textContent || "", /Confirm the school terms/);
    assert.match(ui.node.textContent || "", /No invitations/);
    assert.ok(
      !Array.from(ui.node.querySelectorAll("button")).some(
        (b) => b.textContent === "Invite teacher",
      ),
    );
    await ui.show("SA3", campus.id);
    assert.match(ui.node.textContent || "", /Room 2/);
    assert.match(
      ui.node.textContent || "",
      /Teacher-visible readback is unavailable/,
    );
  } finally {
    await ui.close();
  }
});
it("renders school creation, licensing with unknown denominator, and district-level server refusal", async () => {
  const ui = await render("DA4", "d", {
    schools: async () => [campus],
    invitations: async () => ({ rows: [], total: 0, pageSize: 25 }),
    license: async () => ({
      used: 7,
      total: null,
      source: "tenant",
      status: "active",
      ends: null,
    }),
    districtStaff: async () => {
      throw new Error("Your current assignment does not allow this action.");
    },
  });
  try {
    assert.match(ui.node.textContent || "", /School administrator name/);
    await ui.show("DA5", "d");
    assert.match(ui.node.textContent || "", /7 \/ Unspecified/);
    assert.match(ui.node.textContent || "", /does not allow/);
    assert.doesNotMatch(ui.node.textContent || "", /Near capacity/);
  } finally {
    await ui.close();
  }
});
it("drops the previous school's pending response after a campus switch", async () => {
  let complete!: (value: { school: typeof campus; invites: [] }) => void;
  const slow = new Promise<{ school: typeof campus; invites: [] }>(
    (resolve) => {
      complete = resolve;
    },
  );
  const ui = await render("SA2", "first", {
    schoolSetup: async () => ({ confirmed: true }),
    schoolStaff: async (id) =>
      id === "first"
        ? slow
        : { school: { ...campus, name: "Second school" }, invites: [] },
  });
  try {
    await ui.show("SA2", "second");
    await act(async () =>
      complete({ school: { ...campus, name: "First school" }, invites: [] }),
    );
    assert.match(ui.node.textContent || "", /Second school/);
    assert.doesNotMatch(ui.node.textContent || "", /First school/);
  } finally {
    await ui.close();
  }
});

it("requires revalidation after editing a CSV row and prevents a second commit", async () => {
  let writes = 0,
    validations = 0;
  const ui = await render("DA4", "district", {
    schools: async () => [campus],
    invitations: async () => ({ rows: [], pageSize: 25, total: 0 }),
    exampleCsv: "name,email,school_code\nMara,broken,AC",
    previewBatch: async (_s, lines) => {
      validations++;
      return {
        id: "preview",
        hash: "digest",
        revision: "v1",
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        included: lines.map((r) => r.line),
        issues: [],
      };
    },
    commitBatch: async () => {
      writes++;
      return { id: "batch", description: "Accepted for processing" };
    },
  });
  const button = (name: RegExp) => {
    const el = Array.from(ui.node.querySelectorAll("button")).find((b) =>
      name.test(b.textContent || ""),
    );
    assert.ok(el, name.toString());
    return el;
  };
  const click = async (name: RegExp) => {
    await act(async () => button(name).click());
  };
  const edit = async (label: string, value: string) => {
    const el = ui.node.querySelector<HTMLInputElement>(
      `input[aria-label="${label}"]`,
    );
    assert.ok(el);
    const native = Object.getOwnPropertyDescriptor(
      el.ownerDocument.defaultView!.HTMLInputElement.prototype,
      "value",
    )?.set;
    assert.ok(native);
    await act(async () => {
      native.call(el, value);
      el.dispatchEvent(
        new el.ownerDocument.defaultView!.Event("input", { bubbles: true }),
      );
    });
  };
  try {
    await click(/^CSV import$/);
    await click(/Load sample/);
    await click(/^Validate CSV$/);
    assert.equal(button(/^Check corrected/).disabled, true);
    await edit("Line 2 email", "mara@school.example");
    await click(/^Check corrected/);
    assert.equal(button(/^Commit/).disabled, false);
    await edit("Line 2 name", "Mara West");
    assert.equal(button(/^Commit/).disabled, true);
    await click(/^Check corrected/);
    await click(/^Commit/);
    assert.equal(writes, 1);
    assert.equal(validations, 2);
    assert.equal(button(/^Commit/).disabled, true);
  } finally {
    await ui.close();
  }
});
it("keeps a school-admin invitation distinct from failed email delivery", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        invite: {
          id: "i",
          email: "admin@school.example",
          role: "SCHOOL_ADMIN",
          schoolId: "AC",
        },
        emailDelivery: { status: "failed" },
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  try {
    const receipt = await liveProvisioning.invite(
      { screen: "DA4", scopeId: "district" },
      { name: "Ari", email: "admin@school.example", schoolId: "AC" },
      "attempt",
    );
    assert.match(receipt.description, /Email failed/);
    assert.match(receipt.description, /Acceptance is pending/);
  } finally {
    globalThis.fetch = original;
  }
});
