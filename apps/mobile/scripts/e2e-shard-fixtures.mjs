#!/usr/bin/env node
/**
 * What ONE SHARD's flows actually need from the fixture controller, derived
 * from the flow YAML (maestro-fixture-manifest's recursive variable scan) —
 * never from a flow filename.
 *
 * The filename form this replaces was wrong the day a second invite-consuming
 * flow arrived: the lease step gated on `push-deeplink-open.yaml`, so the
 * shard carrying `collaboration-invitation-acceptance.yaml` (its own journey
 * group — `invitations` — which the packer may place anywhere) reached
 * Maestro with an EMPTY MAESTRO_COLLAB_INVITE_TOKEN, while a shard that never
 * touches collaboration rotated (revoked + re-minted) the collaboration
 * invitation nobody in it was going to accept.
 *
 * Usage (from apps/mobile):
 *   node scripts/e2e-shard-fixtures.mjs --flows "a.yaml b.yaml" --invite-aliases
 *   node scripts/e2e-shard-fixtures.mjs --flows "…" --needs collab-credentials
 *   node scripts/e2e-shard-fixtures.mjs --flows "…" --json
 */
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

import { flowVars } from "./maestro-fixture-manifest.mjs";

/**
 * Invite tokens the flows read → the controller alias that mints each one.
 * Identity and collaboration are SEPARATE requirements: a shard that opens an
 * identity invitation must not rotate the collaboration one, and vice versa.
 */
export const INVITE_TOKEN_ALIASES = {
  MAESTRO_INVITE_TOKEN: "invite.identity_new_account",
  MAESTRO_COLLAB_INVITE_TOKEN: "invite.collaboration_existing_account",
};

/** Credentials that are resolved per run rather than read from a plain secret. */
export const COLLAB_CREDENTIAL_VARS = ["MAESTRO_COLLAB_EMAIL", "MAESTRO_COLLAB_PASSWORD"];

function parseFlows(value) {
  return (value ?? "")
    .split(/[\s,]+/)
    .map((f) => f.trim())
    .filter(Boolean);
}

/** Union of the MAESTRO_* fixtures this shard's flows read. */
export function shardVars(flows) {
  const vars = new Set();
  for (const flow of parseFlows(Array.isArray(flows) ? flows.join(" ") : flows)) {
    for (const v of flowVars(flow)) vars.add(v);
  }
  return [...vars].sort();
}

/** Controller aliases whose invitations this shard consumes, in contract order. */
export function inviteAliasesForShard(flows) {
  const vars = new Set(shardVars(flows));
  return Object.entries(INVITE_TOKEN_ALIASES)
    .filter(([name]) => vars.has(name))
    .map(([, alias]) => alias);
}

/** Does this shard sign in as the collaboration recipient? */
export function needsCollabCredentials(flows) {
  const vars = new Set(shardVars(flows));
  return COLLAB_CREDENTIAL_VARS.some((name) => vars.has(name));
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const flows = arg("flows", "");
  if (process.argv.includes("--json")) {
    console.log(
      JSON.stringify(
        {
          vars: shardVars(flows),
          inviteAliases: inviteAliasesForShard(flows),
          needsCollabCredentials: needsCollabCredentials(flows),
        },
        null,
        2,
      ),
    );
  } else if (process.argv.includes("--invite-aliases")) {
    console.log(inviteAliasesForShard(flows).join(","));
  } else if (arg("needs", "") === "collab-credentials") {
    console.log(needsCollabCredentials(flows) ? "true" : "false");
  } else {
    console.log(shardVars(flows).join(" "));
  }
}
