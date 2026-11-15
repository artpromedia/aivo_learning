# Interactive API docs (`/docs`) and the `<SERVICE>_DOCS_ENABLED` opt-in

Every backend service can describe its HTTP API as OpenAPI. A service's full
route map is reconnaissance material, so whether it is served over HTTP depends
on the environment. The rule is the same for the Node (Fastify) and the Python
(FastAPI) services.

| Environment (`NODE_ENV`, or `ENV`)                  | `/docs` served?                                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `development` or `test`                             | Yes, with no setting.                                                                                                   |
| `staging`                                           | No, unless `<SERVICE>_DOCS_ENABLED=1` is set on that service.                                                           |
| `production` (under either name)                    | Never. Setting `<SERVICE>_DOCS_ENABLED=1` makes the service refuse to boot, so the setting cannot look as if it worked. |
| Unset, empty or an unknown name (`prod`, `qa`, ...) | No, unless `<SERVICE>_DOCS_ENABLED=1`: an environment that does not say what it is fails closed, like staging.          |

`NODE_ENV` and `ENV` are both read and the stricter answer wins: a pod that says
`production` under either name is production. Only `NODE_ENV` exactly
`development` or `test` counts as local.

## The variable name

`<SERVICE>` is the service directory name upper-cased, with every run of
non-alphanumeric characters as `_`:

| Service             | Variable                         |
| ------------------- | -------------------------------- |
| `admin-svc`         | `ADMIN_SVC_DOCS_ENABLED`         |
| `tutor-svc`         | `TUTOR_SVC_DOCS_ENABLED`         |
| `ai-svc`            | `AI_SVC_DOCS_ENABLED`            |
| `model-serving-svc` | `MODEL_SERVING_SVC_DOCS_ENABLED` |

Only the exact value `1` opts in; `true`, `yes` or `on` do not.

## Where it is implemented

- **Node services**: `apiDocsEnabled(service)` and `apiDocsOptInEnv(service)` in
  [`packages/security/src/api-docs.ts`](../../packages/security/src/api-docs.ts).
  Each service registers `@fastify/swagger-ui` (which serves `/docs`,
  `/docs/json` and `/docs/yaml`) only when it returns true. Used by admin-svc,
  assessment-svc, billing-svc, comms-svc, engagement-svc, family-svc, i18n-svc,
  identity-svc, iep-svc, learning-svc, research-svc, speech-eval-svc and
  status-page-svc. tutor-svc keeps its own copy of the same rule in
  `services/tutor-svc/src/lib/api-docs.ts` (the original).
  `@fastify/swagger` itself registers no route, so in-process readers of
  `app.swagger()` (the api-client `api:dump`, family-svc
  `check:openapi-coverage`) work in every environment.
- **Python services**: `api_docs.py` in ai-svc, brain-svc, curriculum-svc,
  mastery-svc and model-serving-svc (for example
  [`services/mastery-svc/src/mastery_svc/api_docs.py`](../../services/mastery-svc/src/mastery_svc/api_docs.py)).
  `fastapi_docs_kwargs()` sets `docs_url`, `redoc_url` and `openapi_url` to
  `None` when docs are off, so FastAPI serves none of `/docs`, `/redoc` or
  `/openapi.json`. `app.openapi()` still builds the document in process for
  tests and tooling. The file is vendored identically into each service apart
  from `SERVICE`.
- **Tests**: `packages/security/tests/api-docs.test.ts` pins the rule and checks
  that the Python copies match it; each Python service has
  `tests/test_api_docs.py`.

## Working with it

- Locally (`NODE_ENV=development`, or the test runner's `test`) you need to do
  nothing: open `http://localhost:<port>/docs` on the service.
- To look at one service's docs on staging, an operator sets
  `<SERVICE>_DOCS_ENABLED=1` on that service's deployment and removes it
  afterwards. No file in `infra/` or `.github/` sets it, and none should: the
  opt-in is meant to be a deliberate, temporary operator step.
- Never set it for production; the service will not start.

## What is still open

While docs are served (locally, or on staging under the opt-in), `/docs` is
answered without a credential: Swagger UI in a browser cannot send an internal
service credential. Whether that is acceptable on staging is owner decision
**X12** in the deferred-items decision sheet; the recommended default is to
keep the rule as it is. See [`SECURITY_MODEL.md`](../../SECURITY_MODEL.md).
