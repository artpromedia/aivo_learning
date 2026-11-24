import { activityFor, buildPlan, evaluateOption } from "../../dist/plan.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Resolve controller copy exactly as the apps do: from the shared English
 * catalog's `assessmentEcosystem` namespace, with simple `{arg}` fill-in. A
 * missing key is a hard failure — the shim throws for one in the real apps. */
const catalog = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../../apps/web/messages/en.json", import.meta.url)),
    "utf8",
  ),
).assessmentEcosystem;
const translate = (key, values = {}) => {
  const message = key.split(".").reduce((node, part) => node?.[part], catalog);
  assert.equal(typeof message, "string", "catalog key missing: " + key);
  return message.replace(/\{(\w+)\}/g, (hole, name) => String(values[name] ?? hole));
};
import { PreparationController } from "../../dist/controller.js";
import { canStart, sameRequest, sameScope } from "../../dist/discovery.js";
import { createDraftSession, draftScopeKey } from "../../dist/draft-session.js";
import {
  instrumentVersionFor,
  validateAnswers,
  visibleQuestions,
} from "../../dist/instrument.js";
import { PrelearnerError } from "../../dist/types.js";
const now = "2026-11-24T12:00:00.000Z";
const copy = (data) => structuredClone(data);
const person = (id, role) => ({
  id,
  name: id,
  role,
  email: id.startsWith("care") ? "shared@example.test" : id + "@example.test",
});
const primary = person("primary", "primary"),
  second = person("second", "second"),
  care = person("care1", "caregiver"),
  sameMail = person("care2", "caregiver");
const teacher = person("teacher", "teacher"),
  therapist = person("therapist", "therapist"),
  support = person("support", "support");
function request(b, p, self = false) {
  return {
    tenantId: b.tenantId,
    source: b.source,
    cycleId: b.cycleId,
    learnerId: b.learnerId,
    requestId: b.cycleId + "-" + p.id,
    respondentId: p.id,
    role: p.role,
    revision: 1,
    person: p,
    self,
    status: "requested",
    linkVersion: 1,
    accessLost: false,
    receipt: null,
    events: [],
  };
}
function board(learnerId, source) {
  const coordinator = source === "family" ? primary : teacher;
  const b = {
    tenantId: "district-fixture",
    learnerId,
    source,
    cycleId: learnerId + "-" + source,
    learnerName: learnerId,
    sourceName: source,
    ageBand: "elementary",
    coordinatorId: coordinator.id,
    collectionAuthorized: true,
    started: false,
    version: 1,
    requests: [],
    eligible:
      source === "family" ? [second, care, sameMail] : [therapist, support],
  };
  b.requests.push(request(b, coordinator, true));
  return b;
}
function storage() {
  const files = new Map();
  return {
    async read(s) {
      return copy(files.get(draftScopeKey(s)) ?? null);
    },
    async write(s, d) {
      files.set(draftScopeKey(s), copy(d));
    },
    async remove(s) {
      files.delete(draftScopeKey(s));
    },
    async clearOwner(t, id) {
      for (const [key, val] of files)
        if (val.base.scope.tenantId === t && val.base.scope.respondentId === id)
          files.delete(key);
    },
  };
}
/** Isolated service double for client journeys. Real route/transaction checks run in service tests. */
class TestService {
  boards = [
    board("Ari", "family"),
    board("Bea", "family"),
    board("Ari", "district"),
  ];
  snapshots = new Map();
  receipts = new Map();
  frozen = new Map();
  consentAt = new Map();
  reportsForNextCycle = [];
  counter = 0;
  boardFor(s) {
    const b = this.boards.find((b) => sameScope(b, s));
    if (!b) throw new PrelearnerError("forbidden", "Unavailable.");
    return b;
  }
  rowFor(s) {
    const r = this.boardFor(s).requests.find((r) => sameRequest(r, s));
    if (!r) throw new PrelearnerError("forbidden", "Unknown request.");
    return r;
  }
  check(s, actor) {
    const r = this.rowFor(s);
    if (
      r.respondentId !== actor ||
      r.accessLost ||
      !this.boardFor(s).collectionAuthorized
    )
      throw new PrelearnerError("forbidden", "Access ended.");
    return r;
  }
  draft(s) {
    return (
      this.snapshots.get(draftScopeKey(s)) ?? {
        scope: s,
        version: 0,
        cursor: null,
        cells: {},
        savedAt: null,
      }
    );
  }
  reports(b) {
    return b.requests
      .filter((r) => r.status === "submitted")
      .map((r) => copy(this.receipts.get(draftScopeKey(r))));
  }
  task(s, actor) {
    const r = this.check(s, actor),
      b = this.boardFor(s);
    return {
      ...r,
      learnerName: b.learnerName,
      ageBand: b.ageBand,
      sourceName: b.sourceName,
      respondentName: r.person.name,
      coordinatorName: b.coordinatorId,
      collectionAuthorized: b.collectionAuthorized,
      started: b.started,
      consentedAt: this.consentAt.get(draftScopeKey(r)) ?? null,
      receipt: copy(this.receipts.get(draftScopeKey(r)) ?? null),
    };
  }
  transport(actor) {
    return {
      read: async (s) => {
        this.check(s, actor);
        return copy(this.draft(s));
      },
      write: async (s, d) => {
        this.check(s, actor);
        assert.equal(this.draft(s).version, d.expectedVersion);
        const next = {
          scope: copy(s),
          cells: copy(d.cells),
          cursor: d.cursor,
          version: d.expectedVersion + 1,
          savedAt: now,
        };
        this.snapshots.set(draftScopeKey(s), next);
        return copy(next);
      },
    };
  }
  api(actor) {
    const coordinator = (s) => {
      const b = this.boardFor(s);
      if (actor !== b.coordinatorId)
        throw new PrelearnerError("forbidden", "Coordinator required.");
      return b;
    };
    const learner = (s) => {
      const b = this.boardFor(s);
      if (actor !== b.learnerId && actor !== "auth-" + b.learnerId)
        throw new PrelearnerError("forbidden", "Learner required.");
      return b;
    };
    return {
      findScope: async (id, source) => {
        const row = this.boards.find(
          (b) =>
            b.source === source &&
            (b.learnerId === id ||
              (id === actor && id === "auth-" + b.learnerId)),
        );
        if (!row)
          throw new PrelearnerError("forbidden", "Collection unavailable.");
        return {
          ...copy(row),
          ...(id === row.learnerId ? {} : { requestedLearnerId: id }),
        };
      },
      board: async (s) => copy(coordinator(s)),
      request: async (s, ids, v) => {
        const b = coordinator(s);
        assert.equal(b.version, v);
        for (const id of ids)
          b.requests.push(
            request(
              b,
              b.eligible.find((p) => p.id === id),
            ),
          );
        b.version++;
        return copy(b);
      },
      modify: async (s, op, v) => {
        const b = coordinator(s),
          r = this.rowFor(s);
        assert.equal(v, b.version);
        if (op === "withdraw") {
          r.status = "revoked";
          r.linkVersion++;
        }
        if (op === "resend") {
          r.linkVersion++;
          if (r.status === "expired") r.status = "requested";
        }
        r.events.push({ at: now, text: op });
        b.version++;
        return copy(b);
      },
      inspectLink: async (token) => {
        const [id, version] = token.split("/"),
          r = this.boards
            .flatMap((b) => b.requests)
            .find((r) => r.requestId === id);
        if (!r) return { status: "unavailable" };
        if (Number(version) !== r.linkVersion) return { status: "replaced" };
        if (
          r.status === "revoked" ||
          r.status === "expired" ||
          r.status === "declined"
        )
          return { status: r.status };
        if (!actor) return { status: "sign_in" };
        if (r.respondentId !== actor) return { status: "wrong_account" };
        return {
          status: r.status === "submitted" ? "used" : "verified",
          request: copy(r),
        };
      },
      task: async (s) => copy(this.task(s, actor)),
      consent: async (s) => {
        const r = this.check(s, actor);
        r.status = "draft";
        this.consentAt.set(draftScopeKey(s), now);
        return copy(this.task(s, actor));
      },
      decline: async (s) => {
        this.check(s, actor).status = "declined";
      },
      submit: async (s, v, attested) => {
        const r = this.check(s, actor),
          b = this.boardFor(s),
          d = this.draft(s);
        assert.ok(
          !b.started && attested && this.consentAt.has(draftScopeKey(s)),
        );
        assert.equal(d.version, v);
        assert.ok(
          validateAnswers(r.role, b.learnerName, b.ageBand, d.cells).valid,
        );
        const receipt = {
          ...s,
          revision: r.revision,
          respondentName: r.person.name,
          consentedAt: now,
          submittedAt: now,
          canonical: "committed",
          instrumentVersion: instrumentVersionFor(r.role),
          submissionId: "receipt-" + ++this.counter,
          answers: copy(d.cells),
        };
        this.receipts.set(draftScopeKey(s), receipt);
        const { answers: _, respondentName: __, ...ref } = receipt;
        r.receipt = ref;
        r.status = "submitted";
        b.version++;
        return copy(receipt);
      },
      reopen: async (s) => {
        const r = this.check(s, actor),
          b = this.boardFor(s),
          old = this.draft(s);
        assert.ok(!b.started);
        r.revision++;
        r.status = "draft";
        r.receipt = null;
        this.snapshots.set(draftScopeKey(r), { ...old, scope: copy(r) });
        this.consentAt.set(draftScopeKey(r), now);
        b.version++;
        return copy(this.task(r, actor));
      },
      followUp: async (s, note) => {
        this.check(s, actor);
        assert.ok(this.boardFor(s).started);
        this.reportsForNextCycle.push(note);
      },
      plan: async (s) => {
        const b = coordinator(s);
        if (!b.collectionAuthorized)
          throw new PrelearnerError("forbidden", "Collection paused.");
        return copy(
          this.frozen.get(b.cycleId) ?? buildPlan(b, this.reports(b), null),
        );
      },
      learner: async (s) => {
        const b = learner(s);
        return {
          status: b.started ? "started" : canStart(b) ? "ready" : "waiting",
        };
      },
      start: async (s) => {
        const b = learner(s);
        if (!b.started && !canStart(b))
          throw new PrelearnerError("conflict", "Waiting.");
        if (!b.started) {
          this.frozen.set(b.cycleId, buildPlan(b, this.reports(b), now));
          b.started = true;
        }
        return activityFor(this.frozen.get(b.cycleId).reports);
      },
      respond: async (s, option) => ({
        feedback: evaluateOption(
          this.frozen.get(learner(s).cycleId).reports,
          option,
        ),
      }),
    };
  }
  client(actor, entry, device = storage(), api = this.api(actor)) {
    return new PreparationController({
      api,
      entry,
      translate,
      identityKey: actor,
      mutationId: () => "action-" + ++this.counter,
      openDraft: async (task) => {
        const d = createDraftSession(task, device, this.transport(actor), 20);
        await d.open();
        return d;
      },
    });
  }
}

export {
  TestService,
  storage,
  now,
  copy,
  primary,
  second,
  care,
  sameMail,
  teacher,
  therapist,
  support,
};
