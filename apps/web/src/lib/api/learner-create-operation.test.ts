import { describe, expect, it } from "vitest";
import type { Learner, Result } from "@/lib/contracts/types";
import { createLearner } from "./index";
import type { CreateLearnerBody, PendingLearnerCreate } from "./learner-create-operation";
import { submitLearnerCreate } from "./learner-create-operation";

type CreateInput = Parameters<typeof createLearner>[0];
type Create = typeof createLearner;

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

    const submitted = await submitLearnerCreate(pending, edited, create);

    expect(calls).toEqual([{ ...body, idempotencyKey: pending.key }]);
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
});
