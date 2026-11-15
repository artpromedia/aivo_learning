import { describe, expect, it } from "vitest";
import type { Learner, Result } from "@/lib/contracts/types";
import { createLearner, updateLearner } from "./index";
import type { CreateLearnerBody, PendingLearnerCreate } from "./learner-create-operation";
import { submitLearnerCreate } from "./learner-create-operation";

type CreateInput = Parameters<typeof createLearner>[0];
type Create = typeof createLearner;
type Update = typeof updateLearner;
type UpdateInput = Parameters<Update>[1];

function recordingUpdate(ok = true) {
  const updates: { id: string; input: UpdateInput }[] = [];
  const update: Update = async (id, input) => {
    updates.push({ id, input });
    return ok
      ? { status: "success", data: { success: true } }
      : { status: "error", error: { code: "IDENTITY_UNAVAILABLE", message: "down" } };
  };
  return { update, updates };
}

const body: CreateLearnerBody = { firstName: "Maya", grade: "2" };
const learner = (id: string) => ({ id }) as Learner;
const success = (id = "learner-1"): Result<Learner> => ({ status: "success", data: learner(id) });
const failure = (code: string, details?: Record<string, unknown>): Result<Learner> => ({
  status: "error",
  error: { code, message: code, details },
});
const typedFailure = (code: string, retryable: boolean): Result<Learner> => ({
  status: "error",
  error: { code, message: code, retryable },
});
const requestBody = ({ idempotencyKey: _idempotencyKey, ...input }: CreateInput) => input;

describe("submitLearnerCreate", () => {
  it("sends a new body with a conforming key and clears pending on success", async () => {
    const calls: CreateInput[] = [];
    const create: Create = async (input) => {
      calls.push(input);
      return success();
    };

    const submitted = await submitLearnerCreate(null, body, create);

    expect(calls).toHaveLength(1);
    expect(requestBody(calls[0]!)).toEqual(body);
    expect(calls[0]?.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
    expect(submitted).toEqual({ result: success(), pending: null });
  });

  it("keeps and reuses the exact key and body after a network error", async () => {
    const calls: CreateInput[] = [];
    const results: Result<Learner>[] = [failure("NETWORK"), success()];
    const create: Create = async (input) => {
      calls.push(input);
      return results.shift()!;
    };

    const first = await submitLearnerCreate(null, body, create);
    expect(first.pending).not.toBeNull();
    expect(first.pending?.body).toEqual(body);
    expect(first.pending?.body).not.toHaveProperty("idempotencyKey");
    const second = await submitLearnerCreate(first.pending, body, create);

    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual(calls[0]);
    expect(second).toEqual({ result: success(), pending: null });
  });

  it("adopts the pending learner before considering an edited draft", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body };
    const edited = { ...body, firstName: "Maya-Rose" };
    const calls: CreateInput[] = [];
    const create: Create = async (input) => {
      calls.push(input);
      return success("learner-from-pending");
    };

    const { update, updates } = recordingUpdate();

    const submitted = await submitLearnerCreate(pending, edited, create, update);

    expect(calls).toEqual([{ ...body, idempotencyKey: pending.key }]);
    expect(updates).toEqual([{ id: "learner-from-pending", input: { name: "Maya-Rose" } }]);
    expect(submitted).toEqual({ result: success("learner-from-pending"), pending: null });
  });

  it("writes a corrected grade onto the adopted learner in its stored spelling", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body };
    const edited = { ...body, grade: "3" };
    const create: Create = async () => success("learner-from-pending");
    const { update, updates } = recordingUpdate();

    const submitted = await submitLearnerCreate(pending, edited, create, update);

    expect(updates).toEqual([{ id: "learner-from-pending", input: { gradeLevel: "Grade 3" } }]);
    expect(submitted.unappliedCorrections).toBeUndefined();
  });

  it("never re-creates the child when the correction write fails, and reports it", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body };
    const edited = { ...body, firstName: "Maya-Rose", grade: "3" };
    const calls: CreateInput[] = [];
    const create: Create = async (input) => {
      calls.push(input);
      return success("learner-from-pending");
    };
    const { update } = recordingUpdate(false);

    const submitted = await submitLearnerCreate(pending, edited, create, update);

    expect(calls).toHaveLength(1);
    expect(submitted.pending).toBeNull();
    expect(submitted.unappliedCorrections).toEqual(["firstName", "grade"]);
  });

  it("reports corrections the profile update cannot carry", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body };
    const edited = { ...body, iep: "yes" };
    const create: Create = async () => success("learner-from-pending");
    const { update, updates } = recordingUpdate();

    const submitted = await submitLearnerCreate(pending, edited, create, update);

    expect(updates).toEqual([]);
    expect(submitted.unappliedCorrections).toEqual(["iep"]);
  });

  it("writes a corrected date of birth and ZIP onto the adopted learner", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body: { ...body, dateOfBirth: "2018-06-04" } };
    const edited = { ...body, dateOfBirth: "2018-06-14", zipCode: "76063", country: "US", iep: "yes" };
    const create: Create = async () => success("learner-from-pending");
    const { update, updates } = recordingUpdate();

    const submitted = await submitLearnerCreate(pending, edited, create, update);

    expect(updates).toEqual([
      { id: "learner-from-pending", input: { dateOfBirth: "2018-06-14", location: { zip: "76063" } } },
    ]);
    expect(submitted.unappliedCorrections).toEqual(["iep"]);
  });

  it("writes a corrected country onto the adopted learner", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body: { ...body, country: "US" } };
    const edited = { ...body, country: "GB" };
    const create: Create = async () => success("learner-from-pending");
    const { update, updates } = recordingUpdate();

    const submitted = await submitLearnerCreate(pending, edited, create, update);

    expect(updates).toEqual([{ id: "learner-from-pending", input: { location: { country: "GB" } } }]);
    expect(submitted.unappliedCorrections).toBeUndefined();
  });

  it("does not write anything when the retried form is unchanged", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body };
    const create: Create = async () => success("learner-from-pending");
    const { update, updates } = recordingUpdate();

    const submitted = await submitLearnerCreate(pending, { ...body }, create, update);

    expect(updates).toEqual([]);
    expect(submitted).toEqual({ result: success("learner-from-pending"), pending: null });
  });

  it("starts a new operation for an edited draft after a definitive replay refusal", async () => {
    const pending: PendingLearnerCreate = { key: "pending-key-000001", body };
    const edited = { ...body, firstName: "Maya-Rose" };
    const calls: CreateInput[] = [];
    const results: Result<Learner>[] = [failure("HTTP_400"), success("learner-new")];
    const create: Create = async (input) => {
      calls.push(input);
      return results.shift()!;
    };

    const submitted = await submitLearnerCreate(pending, edited, create);

    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({ ...body, idempotencyKey: pending.key });
    expect(requestBody(calls[1]!)).toEqual(edited);
    expect(calls[1]?.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
    expect(calls[1]?.idempotencyKey).not.toBe(pending.key);
    expect(submitted).toEqual({ result: success("learner-new"), pending: null });
  });

  it("keeps the pending operation when the error carries top-level retryable: true, whatever the code", async () => {
    const calls: CreateInput[] = [];
    const results: Result<Learner>[] = [typedFailure("SOME_FUTURE_CODE", true), success()];
    const create: Create = async (input) => {
      calls.push(input);
      return results.shift()!;
    };

    const first = await submitLearnerCreate(null, body, create);
    expect(first.pending).not.toBeNull();
    const second = await submitLearnerCreate(first.pending, body, create);

    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual(calls[0]);
    expect(second).toEqual({ result: success(), pending: null });
  });

  it("treats top-level retryable: false as a certain failure, so the next submit mints a new key", async () => {
    const calls: CreateInput[] = [];
    const results: Result<Learner>[] = [typedFailure("INVALID_DATE_OF_BIRTH", false), success()];
    const create: Create = async (input) => {
      calls.push(input);
      return results.shift()!;
    };

    const first = await submitLearnerCreate(null, body, create);
    expect(first.pending).toBeNull();
    const second = await submitLearnerCreate(first.pending, body, create);

    expect(calls).toHaveLength(2);
    expect(calls[1]?.idempotencyKey).not.toBe(calls[0]?.idempotencyKey);
    expect(second).toEqual({ result: success(), pending: null });
  });

  it("clears a definitive learner-limit refusal and gives the next submit a new key", async () => {
    const calls: CreateInput[] = [];
    const results: Result<Learner>[] = [failure("LEARNER_LIMIT"), success()];
    const create: Create = async (input) => {
      calls.push(input);
      return results.shift()!;
    };

    const first = await submitLearnerCreate(null, body, create);
    expect(first.pending).toBeNull();
    const second = await submitLearnerCreate(first.pending, body, create);

    expect(calls).toHaveLength(2);
    expect(calls[0]?.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
    expect(calls[1]?.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
    expect(calls[1]?.idempotencyKey).not.toBe(calls[0]?.idempotencyKey);
    expect(second).toEqual({ result: success(), pending: null });
  });

  describe("a pending save restored after a reload", () => {
    const child: CreateLearnerBody = { firstName: "Mila", dateOfBirth: "2020-01-15", grade: "1", zipCode: "90210", country: "US" };
    const restored: PendingLearnerCreate = { key: "learner-create.restored-key-0001", body: child, restored: true };

    it("the same child retyped replays the stored key and body, so the lost save is adopted, not repeated", async () => {
      const calls: CreateInput[] = [];
      const create: Create = async (input) => {
        calls.push(input);
        return success("learner-from-first-save");
      };

      const submitted = await submitLearnerCreate(restored, { ...child }, create);

      expect(calls).toEqual([{ ...child, idempotencyKey: restored.key }]);
      expect(submitted).toEqual({ result: success("learner-from-first-save"), pending: null });
    });

    it("the same child with another grade replays the stored body and writes the change as a correction", async () => {
      const calls: CreateInput[] = [];
      const create: Create = async (input) => {
        calls.push(input);
        return success("learner-from-first-save");
      };
      const { update, updates } = recordingUpdate();

      const submitted = await submitLearnerCreate(restored, { ...child, grade: "2" }, create, update);

      expect(calls).toEqual([{ ...child, idempotencyKey: restored.key }]);
      expect(updates).toEqual([{ id: "learner-from-first-save", input: { gradeLevel: "Grade 2" } }]);
      expect(submitted.pending).toBeNull();
    });

    it("another child is a new save with a new key: the stored key is never replayed", async () => {
      const calls: CreateInput[] = [];
      const create: Create = async (input) => {
        calls.push(input);
        return success("second-child");
      };
      const sibling: CreateLearnerBody = { ...child, firstName: "Milo" };

      const submitted = await submitLearnerCreate(restored, sibling, create);

      expect(calls).toHaveLength(1);
      expect(requestBody(calls[0]!)).toEqual(sibling);
      expect(calls[0]?.idempotencyKey).not.toBe(restored.key);
      expect(calls[0]?.idempotencyKey).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/);
      expect(submitted).toEqual({ result: success("second-child"), pending: null });
    });

    it("another date of birth is another child too", async () => {
      const calls: CreateInput[] = [];
      const create: Create = async (input) => {
        calls.push(input);
        return success();
      };

      await submitLearnerCreate(restored, { ...child, dateOfBirth: "2018-06-04" }, create);

      expect(calls[0]?.idempotencyKey).not.toBe(restored.key);
    });

    it("still uncertain after the replay: the key stays pending, now as this page's own save", async () => {
      const create: Create = async () => failure("IDENTITY_UNAVAILABLE");

      const submitted = await submitLearnerCreate(restored, { ...child }, create);

      expect(submitted.pending).toEqual({ key: restored.key, body: child });
      // From here an edit is a correction to that save, as for any pending save on an open page.
      const calls: CreateInput[] = [];
      const { update, updates } = recordingUpdate();
      await submitLearnerCreate(submitted.pending, { ...child, firstName: "Mila-Rose" }, async (input) => {
        calls.push(input);
        return success("learner-from-first-save");
      }, update);
      expect(calls).toEqual([{ ...child, idempotencyKey: restored.key }]);
      expect(updates).toEqual([{ id: "learner-from-first-save", input: { name: "Mila-Rose" } }]);
    });

    it("another child whose save is uncertain is pending under its own key", async () => {
      const sibling: CreateLearnerBody = { ...child, firstName: "Milo" };
      const submitted = await submitLearnerCreate(restored, sibling, async () => failure("NETWORK"));

      expect(submitted.pending?.body).toEqual(sibling);
      expect(submitted.pending?.key).not.toBe(restored.key);
      expect(submitted.pending).not.toHaveProperty("restored");
    });
  });
});
