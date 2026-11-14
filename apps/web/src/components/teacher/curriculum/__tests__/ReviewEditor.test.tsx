// @vitest-environment jsdom
/**
 * Review editor revision safety (CONTRACT.md §1, SG05 / SC02): what is on
 * screen is what gets saved, checked and published; a stale or failed write
 * never publishes unseen content; nothing resolves a conflict for the teacher.
 */
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";

const getDetail = vi.fn();
const saveContent = vi.fn();
const validateRevision = vi.fn();
const publishRevision = vi.fn();
const getSource = vi.fn();
vi.mock("@/lib/api/teacher-curriculum", async (original) => ({
  ...(await original<typeof import("@/lib/api/teacher-curriculum")>()),
  getTeacherCurriculumDetail: (...a: unknown[]) => getDetail(...a),
  saveCurriculumContent: (...a: unknown[]) => saveContent(...a),
  validateCurriculumRevision: (...a: unknown[]) => validateRevision(...a),
  publishCurriculumRevision: (...a: unknown[]) => publishRevision(...a),
  getObjectiveSource: (...a: unknown[]) => getSource(...a),
}));
const listTargets = vi.fn();
const legacyMeta = vi.fn();
const legacyUnits = vi.fn();
vi.mock("@/lib/api", () => ({
  listAssignableCurriculumTargets: (...a: unknown[]) => listTargets(...a),
  updateCurriculumVersionMeta: (...a: unknown[]) => legacyMeta(...a),
  saveCurriculumVersionUnits: (...a: unknown[]) => legacyUnits(...a),
}));

import { ReviewEditor } from "../ReviewEditor";
import { localDraftKey } from "../draft-model";
import {
  button,
  click,
  conflictResult,
  deferred,
  detailOf,
  dialog,
  failure,
  flush,
  ok,
  pageText,
  rev,
  typeInto,
  wireDetail,
  wireObjective,
  wireUnit,
  wireVersion,
  withToasts,
} from "./harness";

let view: IntlRender | null = null;
const onBack = vi.fn();
const onPublished = vi.fn();

const mount = async (wire: Record<string, unknown> = wireDetail()) => {
  view = await renderWithIntl(withToasts(<ReviewEditor detail={detailOf(wire)} onBack={onBack} onPublished={onPublished} />));
  await flush();
};
const root = () => view!.container;
const titleInput = () => root().querySelector("#review-version-title") as HTMLInputElement;
const goal = () => root().querySelector("textarea") as HTMLTextAreaElement;
const state = () => root().querySelector("[data-review-state]")!.getAttribute("data-review-state");
const unsaved = () => root().querySelector("[data-unsaved-edits]")?.getAttribute("data-unsaved-edits") ?? null;
const savedRevision = () => root().querySelector("[data-saved-revision]")?.getAttribute("data-saved-revision") ?? null;
const saveBtn = () => button("Save", root())!;
const checkBtn = () => (button("Save & check", root()) ?? button("Verify standards", root()))!;
const publishBtn = () => button("Publish", root())!;
const conflictPanel = () => root().querySelector('[data-state-id="conflict"]') as HTMLElement | null;

/** The save response for whatever the editor sent: same content, next revision. */
const savedAs = (number: number, title = "Grade 4 math revised", goalText = "Solve multi-step word problems") =>
  ok({
    revision: rev(number),
    validatedRevision: null,
    version: detailOf(wireDetail({ version: wireVersion({ title }) })).version,
    units: detailOf(wireDetail({ units: [wireUnit("u1", "Word problems", [wireObjective("o1", goalText, { standards: [{ id: "o1-s", code: "4.OA.A.3", framework: null, validationStatus: "pending", validationEvidence: {} }] })])] })).units,
    standardsReopened: 1,
  });

beforeEach(() => {
  window.localStorage.clear();
  for (const fn of [getDetail, saveContent, validateRevision, publishRevision, getSource, listTargets, legacyMeta, legacyUnits, onBack, onPublished]) fn.mockReset();
  listTargets.mockResolvedValue(ok({ learners: [{ id: "l1", name: "Maya", gradeLevel: "4" }], classrooms: [{ id: "c1", name: "4B", gradeLevel: "4" }] }));
});
afterEach(() => {
  view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("clean draft", () => {
  it("has nothing to save, offers the check, and can publish the saved revision", async () => {
    await mount();
    expect(savedRevision()).toBe("7");
    expect(unsaved()).toBeNull();
    expect(saveBtn().disabled).toBe(true);
    expect(button("Verify standards", root())!.disabled).toBe(false);
    expect(publishBtn().disabled).toBe(false);
    expect(pageText()).toContain("Standards checked on rev 7");
    expect(view!.intlErrors).toEqual([]);
  });

  it("says the standards were not checked on this revision when validatedRevision is older", async () => {
    await mount(wireDetail({ validatedRevision: 5 }));
    expect(pageText()).toContain("Standards not checked on rev 7 yet");
  });
});

describe("unsaved edits", () => {
  it("counts entries, names the saved revision and turns Publish off", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    expect(unsaved()).toBe("1");
    expect(pageText()).toContain("1 unsaved edit. The saved copy is rev 7.");
    await typeInto(goal(), "Solve two-step word problems with all four operations");
    expect(unsaved()).toBe("2");
    expect(pageText()).toContain("2 unsaved edits.");
    expect(publishBtn().disabled).toBe(true);
    expect(document.getElementById(publishBtn().getAttribute("aria-describedby")!)!.textContent).toBe("Save your edits first");
    expect(saveBtn().disabled).toBe(false);
    expect(button("Save & check", root())).not.toBeNull();
    // Publish cannot be opened while dirty, even by a scripted click.
    await click(publishBtn());
    expect(dialog()).toBeNull();
    expect(publishRevision).not.toHaveBeenCalled();
  });

  it("marks an edited goal's statuses as describing the saved copy", async () => {
    await mount(wireDetail({ units: [wireUnit("u1", "Word problems", [wireObjective("o1", "Solve", { catalogueStatus: "valid", skillMatchStatus: "matched" })])] }));
    expect(root().querySelector("[data-catalogue-status]")).not.toBeNull();
    await typeInto(goal(), "Solve differently");
    expect(root().querySelector("[data-catalogue-status]")).toBeNull();
    expect(pageText()).toContain("Edited — save to check it again");
  });

  it("keeps a copy on this device under curriculum-draft:{versionId}:{revision.id} and drops it once clean", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    const stored = JSON.parse(window.localStorage.getItem(localDraftKey("v1", "rev-7"))!);
    expect(stored.title).toBe("Grade 4 math revised");
    expect(stored.baseRevision.number).toBe(7);
    expect(pageText()).toContain("They are also kept on this device until you save.");
    await typeInto(titleInput(), "Grade 4 math");
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).toBeNull();
  });
});

describe("save", () => {
  it("sends exactly what is on screen with expectedRevision and takes the snapshot from the response", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValue(savedAs(8));
    await click(saveBtn());
    expect(saveContent).toHaveBeenCalledTimes(1);
    const [versionId, body] = saveContent.mock.calls[0];
    expect(versionId).toBe("v1");
    expect(body.expectedRevision).toBe(7);
    expect(body.title).toBe("Grade 4 math revised");
    expect(body.units[0]).toMatchObject({ id: "u1", title: "Word problems", orderIndex: 0 });
    expect(body.units[0].objectives[0]).toMatchObject({ id: "o1", text: "Solve multi-step word problems", standards: ["4.OA.A.3"] });
    // No refetch: the saved copy on screen is the save response.
    expect(getDetail).not.toHaveBeenCalled();
    expect(savedRevision()).toBe("8");
    expect(unsaved()).toBeNull();
    expect(pageText()).toContain("Standards not checked on rev 8 yet");
    expect(publishBtn().disabled).toBe(false);
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).toBeNull();
  });

  it("keeps typing that continued while the save was in flight as new unsaved edits", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    const pending = deferred<unknown>();
    saveContent.mockReturnValue(pending.promise);
    await click(saveBtn());
    expect(state()).toBe("dirty");
    expect(publishBtn().disabled).toBe(true);
    await typeInto(goal(), "Typed while saving");
    pending.resolve(savedAs(8));
    await flush();
    expect(savedRevision()).toBe("8");
    expect(goal().value).toBe("Typed while saving");
    expect(titleInput().value).toBe("Grade 4 math revised");
    expect(unsaved()).toBe("1");
    expect(publishBtn().disabled).toBe(true);
  });

  it("sends one request for a double click", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    const pending = deferred<unknown>();
    saveContent.mockReturnValue(pending.promise);
    const save = saveBtn();
    await React.act(async () => {
      save.click();
      save.click();
    });
    await flush();
    expect(saveContent).toHaveBeenCalledTimes(1);
    pending.resolve(savedAs(8));
    await flush();
  });

  it("keeps the edits and stays unsaved when the save fails", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValue(failure(500));
    await click(saveBtn());
    expect(root().querySelector('[role="alert"]')!.textContent).toContain("Not saved.");
    expect(titleInput().value).toBe("Grade 4 math revised");
    expect(unsaved()).toBe("1");
    expect(savedRevision()).toBe("7");
    expect(publishBtn().disabled).toBe(true);
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).not.toBeNull();
  });

  it("does not send a plan with no units", async () => {
    await mount();
    await click(root().querySelector('button[aria-label^="Remove unit"]'));
    await click(saveBtn());
    expect(saveContent).not.toHaveBeenCalled();
    expect(pageText()).toContain("Add at least one unit before saving.");
    expect(publishBtn().disabled).toBe(true);
  });

  it("does not treat a 200 without a revision as saved", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValue(ok(null));
    await click(saveBtn());
    expect(pageText()).toContain("The server didn't confirm the save");
    expect(unsaved()).toBe("1");
    expect(publishBtn().disabled).toBe(true);
  });
});

describe("save & check", () => {
  it("saves first, then validates the revision the save returned", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValue(savedAs(8));
    validateRevision.mockResolvedValue(ok({ validated: 1, valid: 1, invalid: 0, catalogueAvailable: true, revision: rev(8), validatedRevision: 8 }));
    getDetail.mockResolvedValue(ok(detailOf(wireDetail({ version: wireVersion({ title: "Grade 4 math revised" }), revision: rev(8), validatedRevision: 8 }))));
    await click(button("Save & check", root()));
    expect(saveContent).toHaveBeenCalledTimes(1);
    expect(validateRevision).toHaveBeenCalledTimes(1);
    expect(validateRevision).toHaveBeenCalledWith("v1", 8);
    expect(saveContent.mock.invocationCallOrder[0]).toBeLessThan(validateRevision.mock.invocationCallOrder[0]);
    expect(pageText()).toContain("Standards checked on rev 8");
    expect(publishBtn().disabled).toBe(false);
  });

  it("does not validate when the save fails", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValue(failure(503));
    await click(button("Save & check", root()));
    expect(validateRevision).not.toHaveBeenCalled();
    expect(unsaved()).toBe("1");
  });

  it("checks the saved revision directly when there is nothing to save", async () => {
    await mount(wireDetail({ validatedRevision: null }));
    validateRevision.mockResolvedValue(ok({ validated: 1, valid: 1, invalid: 0, catalogueAvailable: true, revision: rev(7), validatedRevision: 7 }));
    getDetail.mockResolvedValue(ok(detailOf(wireDetail())));
    await click(button("Verify standards", root()));
    expect(saveContent).not.toHaveBeenCalled();
    expect(validateRevision).toHaveBeenCalledWith("v1", 7);
    expect(pageText()).toContain("Standards checked on rev 7");
  });

  it("re-reads statuses after a check without replacing text typed meanwhile", async () => {
    await mount(wireDetail({ validatedRevision: null }));
    const pending = deferred<unknown>();
    validateRevision.mockReturnValue(pending.promise);
    getDetail.mockResolvedValue(ok(detailOf(wireDetail())));
    await click(button("Verify standards", root()));
    expect(publishBtn().disabled).toBe(true);
    await typeInto(goal(), "Typed while checking");
    pending.resolve(ok({ validated: 1, valid: 1, invalid: 0, catalogueAvailable: true, revision: rev(7), validatedRevision: 7 }));
    await flush();
    expect(goal().value).toBe("Typed while checking");
    expect(unsaved()).toBe("1");
  });

  it("opens the conflict when the re-read finds a newer revision", async () => {
    await mount(wireDetail({ validatedRevision: null }));
    validateRevision.mockResolvedValue(ok({ validated: 1, valid: 1, invalid: 0, catalogueAvailable: true, revision: rev(7), validatedRevision: 7 }));
    getDetail.mockResolvedValue(ok(detailOf(wireDetail({ version: wireVersion({ title: "Edited on another device" }), revision: rev(9) }))));
    await click(button("Verify standards", root()));
    expect(conflictPanel()).not.toBeNull();
    expect(titleInput().value).toBe("Grade 4 math");
    expect(publishBtn().disabled).toBe(true);
  });

  it("says so when the catalogue is unavailable and records no check", async () => {
    await mount(wireDetail({ validatedRevision: null }));
    validateRevision.mockResolvedValue(ok({ validated: 0, valid: 0, invalid: 0, catalogueAvailable: false, revision: rev(7), validatedRevision: null }));
    await click(button("Verify standards", root()));
    expect(pageText()).toContain("Couldn't verify (service unavailable)");
    expect(pageText()).toContain("Standards not checked on rev 7 yet");
  });
});

describe("409 revision conflict", () => {
  const stored = () => {
    const d = detailOf(wireDetail({ version: wireVersion({ title: "Edited on another device" }), revision: rev(9) }));
    return { version: d.version, units: JSON.parse(JSON.stringify(wireDetail().units)) };
  };
  const intoConflict = async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValueOnce(conflictResult(9, stored()));
    await click(saveBtn());
  };

  it("shows the per-field comparison, keeps the edits and turns all three actions off", async () => {
    await intoConflict();
    const panel = conflictPanel()!;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain("The saved copy is now rev 9");
    const field = panel.querySelector('[data-diff-path="title"]')!;
    expect(field.textContent).toContain("Grade 4 math revised");
    expect(field.textContent).toContain("Edited on another device");
    expect(panel.textContent).toContain("Save, check and publish stay off until you choose.");
    // Nothing was refetched over the editor; the teacher's text is still there.
    expect(getDetail).not.toHaveBeenCalled();
    expect(titleInput().value).toBe("Grade 4 math revised");
    expect(saveBtn().disabled).toBe(true);
    expect(checkBtn().disabled).toBe(true);
    expect(publishBtn().disabled).toBe(true);
    expect(state()).toBe("conflict");
  });

  it("Keep mine rebases the edits onto the newer revision and stays unsaved", async () => {
    await intoConflict();
    await click(button("Keep mine on top of rev 9", root()));
    expect(conflictPanel()).toBeNull();
    expect(titleInput().value).toBe("Grade 4 math revised");
    expect(savedRevision()).toBe("9");
    expect(unsaved()).toBe("1");
    expect(publishBtn().disabled).toBe(true);
    saveContent.mockResolvedValueOnce(savedAs(10));
    await click(saveBtn());
    expect(saveContent.mock.calls[1][1]).toMatchObject({ expectedRevision: 9, title: "Grade 4 math revised" });
    expect(savedRevision()).toBe("10");
  });

  it("Take rev N replaces the edits with the stored copy", async () => {
    await intoConflict();
    await click(button("Take rev 9, discard mine", root()));
    expect(conflictPanel()).toBeNull();
    expect(titleInput().value).toBe("Edited on another device");
    expect(savedRevision()).toBe("9");
    expect(unsaved()).toBeNull();
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).toBeNull();
  });

  it("reads the stored copy to compare when the 409 did not carry it, without applying it", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValueOnce(conflictResult(9));
    const pending = deferred<unknown>();
    getDetail.mockReturnValue(pending.promise);
    await click(saveBtn());
    expect(button("Keep mine on top of rev 9", root())!.disabled).toBe(true);
    expect(button("Take rev 9, discard mine", root())!.disabled).toBe(true);
    pending.resolve(ok(detailOf(wireDetail({ version: wireVersion({ title: "Edited on another device" }), revision: rev(9) }))));
    await flush();
    expect(titleInput().value).toBe("Grade 4 math revised");
    expect(conflictPanel()!.querySelector('[data-diff-path="title"]')!.textContent).toContain("Edited on another device");
    expect(button("Keep mine on top of rev 9", root())!.disabled).toBe(false);
  });

  it("keeps the choice closed when the stored copy cannot be read", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValueOnce(conflictResult(9));
    getDetail.mockResolvedValue(failure(503));
    await click(saveBtn());
    expect(conflictPanel()!.textContent).toContain("Rev 9 couldn't be loaded to compare.");
    expect(button("Keep mine on top of rev 9", root())!.disabled).toBe(true);
    expect(button("Take rev 9, discard mine", root())!.disabled).toBe(true);
  });

  it("treats a validate 409 the same way", async () => {
    await mount(wireDetail({ validatedRevision: null }));
    validateRevision.mockResolvedValue(conflictResult(9, stored()));
    await click(button("Verify standards", root()));
    expect(conflictPanel()).not.toBeNull();
    expect(publishBtn().disabled).toBe(true);
  });
});

describe("publish", () => {
  const openSheet = async () => {
    await click(publishBtn());
    const sheet = dialog()!;
    expect(sheet).not.toBeNull();
    const select = sheet.querySelector("#publish-classroom") as HTMLSelectElement;
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "c1");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    return sheet;
  };

  it("names the revision and always sends expectedRevision", async () => {
    await mount();
    const sheet = await openSheet();
    expect(sheet.querySelector("[data-publish-revision]")!.getAttribute("data-publish-revision")).toBe("7");
    expect(sheet.textContent).toContain("You are publishing rev 7");
    publishRevision.mockResolvedValue(ok({ versionId: "v1", status: "SCHEDULED_ASSIGNMENTS", assignmentIds: ["a1"], effectiveFrom: "2026-12-01" }));
    await click(button("Publish", sheet));
    expect(publishRevision).toHaveBeenCalledTimes(1);
    expect(publishRevision.mock.calls[0][0]).toBe("v1");
    expect(publishRevision.mock.calls[0][1]).toMatchObject({ expectedRevision: 7, classroomId: "c1" });
    expect(onPublished).toHaveBeenCalledWith("v1");
  });

  it("publishes the revision the last save returned", async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    saveContent.mockResolvedValue(savedAs(8));
    await click(saveBtn());
    const sheet = await openSheet();
    publishRevision.mockResolvedValue(ok({ versionId: "v1", status: "ACTIVE", assignmentIds: ["a1"], effectiveFrom: "2026-11-10" }));
    // The saved standards were reopened by the edit: the acknowledgement is required.
    const ack = sheet.querySelector('label input[type="checkbox"].mt-0\\.5') as HTMLInputElement;
    await click(ack);
    await click(button("Publish", sheet));
    expect(publishRevision.mock.calls[0][1]).toMatchObject({ expectedRevision: 8, acceptUnverifiedStandards: true });
  });

  it("publishes nothing on a 409 and hands the conflict to the editor", async () => {
    await mount();
    const sheet = await openSheet();
    publishRevision.mockResolvedValue(
      conflictResult(9, { version: detailOf(wireDetail({ version: wireVersion({ title: "Edited on another device" }) })).version, units: wireDetail().units }),
    );
    await click(button("Publish", sheet));
    expect(onPublished).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(conflictPanel()).not.toBeNull();
    expect(publishBtn().disabled).toBe(true);
  });

  it("sends one publish for a double click", async () => {
    await mount();
    const sheet = await openSheet();
    const pending = deferred<unknown>();
    publishRevision.mockReturnValue(pending.promise);
    const publish = button("Publish", sheet)!;
    await React.act(async () => {
      publish.click();
      publish.click();
    });
    await flush();
    expect(publishRevision).toHaveBeenCalledTimes(1);
    pending.resolve(ok({ versionId: "v1", status: "ACTIVE", assignmentIds: ["a1"], effectiveFrom: "2026-11-10" }));
    await flush();
  });
});

describe("leaving with unsaved edits", () => {
  const dirtyThenBack = async () => {
    await mount();
    await typeInto(titleInput(), "Grade 4 math revised");
    await click(button("Back", root()));
    return dialog()!;
  };

  it("leaves at once when nothing is unsaved", async () => {
    await mount();
    await click(button("Back", root()));
    expect(dialog()).toBeNull();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("asks: save and leave, stay, or discard", async () => {
    const asked = await dirtyThenBack();
    expect(asked.getAttribute("role")).toBe("alertdialog");
    expect(asked.textContent).toContain("Save your 1 edit first?");
    expect(asked.textContent).toContain("unsaved copy of rev 7");
    expect(onBack).not.toHaveBeenCalled();
    await click(button("Stay", asked));
    expect(dialog()).toBeNull();
    expect(onBack).not.toHaveBeenCalled();
    expect(titleInput().value).toBe("Grade 4 math revised");
  });

  it("Save and leave saves first and leaves only when the save lands", async () => {
    const asked = await dirtyThenBack();
    saveContent.mockResolvedValue(savedAs(8));
    await click(button("Save and leave", asked));
    await flush();
    expect(saveContent).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("Save and leave stays when the save fails", async () => {
    const asked = await dirtyThenBack();
    saveContent.mockResolvedValue(failure(500));
    await click(button("Save and leave", asked));
    await flush();
    expect(onBack).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(titleInput().value).toBe("Grade 4 math revised");
    expect(pageText()).toContain("Not saved.");
  });

  it("Discard edits leaves and drops the local copy", async () => {
    const asked = await dirtyThenBack();
    await click(button("Discard edits", asked));
    await flush();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(saveContent).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).toBeNull();
  });

  it("routes the workspace's own exits through the same decision", async () => {
    const leaveRequestRef: React.MutableRefObject<((action: () => void) => void) | null> = { current: null };
    view = await renderWithIntl(
      withToasts(<ReviewEditor detail={detailOf(wireDetail())} onBack={onBack} onPublished={onPublished} leaveRequestRef={leaveRequestRef} />),
    );
    const leave = vi.fn();
    await typeInto(titleInput(), "Grade 4 math revised");
    await React.act(async () => leaveRequestRef.current!(leave));
    expect(leave).not.toHaveBeenCalled();
    expect(dialog()).not.toBeNull();
  });
});

describe("unsaved copy found on this device", () => {
  const seed = async (baseRevision: number) => {
    // Produce a real stored copy by editing, then come back to the version.
    await mount(wireDetail({ revision: rev(baseRevision) }));
    await typeInto(titleInput(), "My unsaved title");
    view!.unmount();
    view = null;
  };

  it("offers it back before the editor is usable, and restores it on request", async () => {
    await seed(7);
    await mount();
    expect(pageText()).toContain("They were made on rev 7, which is still the saved copy.");
    expect(titleInput().value).toBe("Grade 4 math");
    expect(titleInput().disabled).toBe(true);
    expect(saveBtn().disabled).toBe(true);
    expect(publishBtn().disabled).toBe(true);
    // Still there, untouched, while undecided.
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).not.toBeNull();
    await click(button("Restore my edits", root()));
    expect(titleInput().value).toBe("My unsaved title");
    expect(titleInput().disabled).toBe(false);
    expect(unsaved()).toBe("1");
    expect(publishBtn().disabled).toBe(true);
  });

  it("discards it on request", async () => {
    await seed(7);
    await mount();
    await click(button("Discard them", root()));
    expect(titleInput().value).toBe("Grade 4 math");
    expect(unsaved()).toBeNull();
    expect(window.localStorage.getItem(localDraftKey("v1", "rev-7"))).toBeNull();
    expect(publishBtn().disabled).toBe(false);
  });

  it("says when the saved copy has moved on since, and compares the two", async () => {
    await seed(6);
    await mount();
    expect(pageText()).toContain("They were made on rev 6. The saved copy is now rev 7.");
    expect(root().querySelector('[data-diff-path="title"]')!.textContent).toContain("My unsaved title");
    await click(button("Keep mine on top of rev 7", root()));
    expect(titleInput().value).toBe("My unsaved title");
    saveContent.mockResolvedValue(savedAs(8, "My unsaved title"));
    await click(saveBtn());
    expect(saveContent.mock.calls[0][1]).toMatchObject({ expectedRevision: 7, title: "My unsaved title" });
  });
});

describe("backend without draft revisions", () => {
  it("keeps checking and publishing off and saves through the older writes", async () => {
    await mount(wireDetail({ revision: undefined, validatedRevision: undefined }));
    expect(savedRevision()).toBeNull();
    expect(publishBtn().disabled).toBe(true);
    expect(checkBtn().disabled).toBe(true);
    expect(pageText()).toContain("checking and publishing are off");
    await typeInto(titleInput(), "Grade 4 math revised");
    legacyMeta.mockResolvedValue(ok(true));
    legacyUnits.mockResolvedValue(ok([]));
    getDetail.mockResolvedValue(ok(detailOf(wireDetail({ version: wireVersion({ title: "Grade 4 math revised" }), revision: undefined, validatedRevision: undefined }))));
    await click(saveBtn());
    expect(saveContent).not.toHaveBeenCalled();
    expect(legacyMeta).toHaveBeenCalledWith("v1", { title: "Grade 4 math revised" });
    expect(legacyUnits).toHaveBeenCalledTimes(1);
    expect(unsaved()).toBeNull();
    expect(publishBtn().disabled).toBe(true);
    expect(publishRevision).not.toHaveBeenCalled();
  });
});
