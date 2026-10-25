/**
 * tutor-svc boot-time environment contract (IX03 item 1 — "Flags reach the pods").
 *
 * AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS gates the responsible-AI evaluation
 * of every tutor chat / homework reply (routes/chat.ts, routes/homework.ts).
 * It arrives ONLY through the aivo-enterprise-flags ConfigMap
 * (infra/k8s/base/enterprise/feature-flags-configmap.yaml, envFrom'd by
 * infra/helm/aivo-service/values-<env>-tutor-svc.yaml), and its consumers
 * resolve an ABSENT value as OFF. Before this check a pod that never received
 * the map served children with the guardrail plane silently disabled.
 *
 * Rule (production OR staging, by NODE_ENV or ENV — the same isProdLike the
 * agent-certification boot gate uses): the key must be PRESENT and
 * boolean-shaped. Presence is the mount proof (admin-svc /ready uses the same
 * trick with AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE). An explicit falsy value
 * ("false", "0", "no", "off") is a legal operator kill-switch and boots.
 * @aivo/enterprise-core's assertBootEnv EnvRule kinds cannot express "must be
 * a valid boolean", hence this small dedicated assert. Mirror of ai-svc
 * main.assert_guardrail_flags_configured.
 */

export const GUARDRAIL_FLAG_ENV = "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS";

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off"]);

export type BootEnvSource = Record<string, string | undefined>;

export class TutorBootEnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TutorBootEnvError";
  }
}

function isProdLike(env: BootEnvSource): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
}

/** Throws TutorBootEnvError when a prod-like pod lacks a valid guardrail flag. */
export function assertTutorBootEnv(env: BootEnvSource = process.env): void {
  if (!isProdLike(env)) return;
  const raw = env[GUARDRAIL_FLAG_ENV];
  if (raw === undefined || raw.trim() === "") {
    throw new TutorBootEnvError(
      `tutor-svc refused to boot: ${GUARDRAIL_FLAG_ENV} is not set in a production/staging pod, ` +
        "so the aivo-enterprise-flags ConfigMap never mounted and the responsible-AI guardrail " +
        "plane would run silently OFF. Mount the map via envFrom " +
        '(infra/helm/aivo-service/values-<env>-tutor-svc.yaml); an explicit "false" is the operator kill-switch.',
    );
  }
  const normalized = raw.trim().toLowerCase();
  if (!TRUTHY.has(normalized) && !FALSY.has(normalized)) {
    throw new TutorBootEnvError(
      `tutor-svc refused to boot: ${GUARDRAIL_FLAG_ENV}=${JSON.stringify(raw)} is not a boolean ` +
        "(expected one of true/false/1/0/yes/no/on/off). An unparseable kill-switch fails closed at boot.",
    );
  }
}
