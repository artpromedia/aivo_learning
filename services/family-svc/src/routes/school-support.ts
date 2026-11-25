import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Database } from '@aivo/db';
import { authenticateRequest } from '../auth.js';
import {
  addSchoolSupportMember,
  listMySchoolSupport,
  readSchoolSupportTeam,
  removeSchoolSupportMember,
  schoolSupportWork,
  type NoteInput,
  type SchoolSupportRole,
  type SupportError,
} from '../lib/school-support.js';

const uuid = { type: 'string', format: 'uuid' };
const revision = { type: 'string', pattern: '^[0-9]{1,16}$' };
const scopedParams = (names: string[]) => ({
  type: 'object',
  required: names,
  properties: Object.fromEntries(names.map((name) => [name, uuid])),
});
const body = (properties: Record<string, unknown>, optional: string[] = []) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  properties,
});
type Learner = { learnerId: string };
type Member = { memberId: string };
type Add = { staffUserId: string; role: SchoolSupportRole; revision: string; instruction?: string };

function send(reply: FastifyReply, result: { ok: true; value: unknown } | SupportError) {
  // Denials carry the machine code in BOTH fields: `code` is the typed
  // denial contract every learner-scoped read answers (see
  // test/caregiver-typed-denials.test.ts), `error` stays for callers that
  // read the plain envelope.
  return result.ok
    ? reply.send(result.value)
    : reply.code(result.status).send({ error: result.code, code: result.code });
}

export async function registerSchoolSupportRoutes(app: FastifyInstance) {
  // Encapsulation applies privacy headers to authentication, validation and service responses.
  await app.register(async (scope) => {
    scope.addHook('onRequest', async (_request, reply) => {
      reply.header('cache-control', 'private, no-store');
    });
    await installRoutes(scope);
  });
}

const errorPayload = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
};
const supportResponse = {
  200: { type: 'object', additionalProperties: true },
  400: errorPayload,
  401: errorPayload,
  403: errorPayload,
  404: errorPayload,
  409: errorPayload,
};

async function installRoutes(app: FastifyInstance) {
  const db = (app as FastifyInstance & { db: Database }).db;
  const team = '/api/family/school-support/learners/:learnerId/team';
  const work = '/api/family/school-support/memberships/:memberId/work';
  const learnerParams = scopedParams(['learnerId']);
  const memberParams = scopedParams(['memberId']);
  app.get<{ Params: Learner }>(
    team,
    { schema: { params: learnerParams, response: supportResponse } },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor) return send(reply, await readSchoolSupportTeam(db, actor, request.params.learnerId));
    },
  );
  app.post<{ Params: Learner; Body: Add }>(
    team + '/members',
    {
      schema: {
        params: learnerParams,
        body: body(
          {
            staffUserId: uuid,
            role: { type: 'string', enum: ['therapist', 'aide', 'intervention'] },
            revision: { type: 'string', pattern: '^[a-f0-9]{64}$' },
            instruction: { type: 'string', maxLength: 500 },
          },
          ['instruction'],
        ),
        response: supportResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor) {
        const { staffUserId, role, revision: teamRevision } = request.body;
        return send(
          reply,
          await addSchoolSupportMember(
            db,
            actor,
            request.params.learnerId,
            staffUserId,
            role,
            teamRevision,
            request.body.instruction,
          ),
        );
      }
    },
  );
  app.delete<{ Params: Learner & Member; Body: { revision: string } }>(
    team + '/members/:memberId',
    {
      schema: {
        params: scopedParams(['learnerId', 'memberId']),
        body: body({ revision }),
        response: supportResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor)
        return send(
          reply,
          await removeSchoolSupportMember(
            db,
            actor,
            request.params.learnerId,
            request.params.memberId,
            request.body.revision,
          ),
        );
    },
  );
  app.get(
    '/api/family/school-support/mine',
    { schema: { response: supportResponse } },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor) return send(reply, await listMySchoolSupport(db, actor));
    },
  );
  app.get<{ Params: Member }>(
    work,
    { schema: { params: memberParams, response: supportResponse } },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor) return send(reply, await schoolSupportWork(db, actor, request.params.memberId));
    },
  );
  app.post<{ Params: Member; Body: NoteInput }>(
    work,
    {
      schema: {
        params: memberParams,
        body: body({
          body: { type: 'string', minLength: 1, maxLength: 2000 },
          revision,
          clientRequestId: { type: 'string', pattern: '^[A-Za-z0-9._:-]{1,96}$' },
        }),
        response: supportResponse,
      },
    },
    async (request, reply) => {
      const actor = await authenticateRequest(request, reply);
      if (actor)
        return send(reply, await schoolSupportWork(db, actor, request.params.memberId, request.body));
    },
  );
}
