#!/usr/bin/env bash
# Reach the platform database from a GitHub runner, wherever it lives.
#
# The database has no public endpoint, and where it sits differs per
# environment: staging's Postgres is a VM on the Hetzner private VLAN
# (10.0.0.0/24 — reachable from cluster nodes but not from a runner, and NOT
# a Kubernetes Service, so there is nothing to port-forward to directly);
# production's is in-cluster CloudNativePG (<cluster>-rw Service). Instead of
# guessing per-environment, run a throwaway socat relay POD inside the
# cluster pointed at exactly the host:port the DATABASE_URL secret names —
# pods can reach both the private VLAN (via node egress) and in-cluster
# Service DNS — and kubectl port-forward to the relay. The stored secret
# stays the canonical URL from `kubectl get secret aivo-common-env`, with no
# runner-specific rewriting asked of the operator.
#
# Modes (fail closed throughout):
#   up        parse DATABASE_URL → relay pod → port-forward → pg_isready
#             proof → export tunneled DATABASE_URL + RELAY_POD via GITHUB_ENV
#   diagnose  print relay pod state/logs + namespace services (call on failure)
#   down      delete the relay pod (call from an always() step)
#
# Required env: NAMESPACE, GITHUB_RUN_ID; `up` also needs DATABASE_URL and
# GITHUB_ENV. Optional: LOCAL_PORT (default 6432), RELAY_POD (default
# db-relay-<run id>-<attempt>-<random> — UNIQUE PER JOB: two jobs in one run
# each tunnel concurrently (verify-identity-schema + verify-migrations-current
# since d4b4dbf1), and a shared name meant each job's `up` deleted the other's
# live pod — Deploy — Staging #692 died ECONNREFUSED mid-query on BOTH gates.
# `up` exports the chosen name via GITHUB_ENV so diagnose/down in later steps
# of the SAME job address the right pod).
set -euo pipefail

MODE="${1:?usage: db-cluster-tunnel.sh up|diagnose|down}"
NAMESPACE="${NAMESPACE:?NAMESPACE is required}"
LOCAL_PORT="${LOCAL_PORT:-6432}"
RELAY_POD="${RELAY_POD:-db-relay-${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}-${GITHUB_RUN_ATTEMPT:-1}-${RANDOM}${RANDOM}}"
RELAY_IMAGE="alpine/socat:1.8.0.0"

case "${MODE}" in
  up)
    : "${DATABASE_URL:?DATABASE_URL is required}"
    : "${GITHUB_ENV:?GITHUB_ENV is required}"
    # Export the (randomized) pod name FIRST: if `up` dies after creating the
    # pod, the always() diagnose/down steps must address THIS name, not
    # re-derive a fresh random one and orphan the real pod.
    echo "RELAY_POD=${RELAY_POD}" >> "${GITHUB_ENV}"

    # Validate the secret parses as a postgres URL and extract its endpoint.
    # The most common corruption is pasting the base64-encoded secret without
    # decoding, which psql would misread as a bare dbname — reject it here
    # with the exact remediation instead.
    ENDPOINT="$(python3 -c '
import os, sys
from urllib.parse import urlsplit
u = urlsplit(os.environ["DATABASE_URL"].strip())
if u.scheme not in ("postgres", "postgresql") or not u.hostname:
    print(
        "::error title=Secret is not a postgres URL::the stored DB-URL secret does not "
        "parse as postgresql://user:pass@host/db. Most common cause: the base64-encoded "
        "value was pasted without decoding - re-run the runbook kubectl command INCLUDING "
        "the trailing | base64 -d and paste that output.",
        file=sys.stderr,
    )
    sys.exit(1)
print(f"{u.hostname} {u.port or 5432}")
')"
    DB_HOST="${ENDPOINT% *}"
    DB_PORT="${ENDPOINT#* }"
    echo "::add-mask::${DB_HOST}"

    # Unique names make same-name deletion unnecessary; instead, garbage-
    # collect RELAY PODS THAT ARE DONE (a crashed job never runs `down`).
    # Running pods are never touched — they may be another job's live tunnel.
    kubectl -n "${NAMESPACE}" delete pod \
      -l app.kubernetes.io/name=db-relay,app.kubernetes.io/managed-by=github-actions \
      --field-selector=status.phase!=Running --ignore-not-found >/dev/null 2>&1 || true
    # activeDeadlineSeconds bounds an orphan: if teardown never runs, the
    # relay stops accepting traffic after 2h and becomes GC-able above.
    kubectl -n "${NAMESPACE}" run "${RELAY_POD}" \
      --image="${RELAY_IMAGE}" --restart=Never \
      --labels=app.kubernetes.io/name=db-relay,app.kubernetes.io/managed-by=github-actions \
      --overrides='{"spec":{"activeDeadlineSeconds":7200}}' \
      -- -dd "TCP-LISTEN:5432,fork,reuseaddr" "TCP:${DB_HOST}:${DB_PORT}"
    if ! kubectl -n "${NAMESPACE}" wait --for=condition=Ready "pod/${RELAY_POD}" --timeout=120s; then
      echo "::error title=Relay pod not ready::${RELAY_POD} in '${NAMESPACE}' never became Ready (scheduling or image-pull failure — see describe output above)."
      kubectl -n "${NAMESPACE}" describe pod "${RELAY_POD}" | tail -n 25
      exit 1
    fi

    kubectl -n "${NAMESPACE}" port-forward "pod/${RELAY_POD}" "${LOCAL_PORT}:5432" >/tmp/db-tunnel.log 2>&1 &
    ready=0
    for _ in $(seq 1 30); do
      if (exec 3<>"/dev/tcp/127.0.0.1/${LOCAL_PORT}") 2>/dev/null; then exec 3>&-; ready=1; break; fi
      sleep 1
    done
    if [ "${ready}" -ne 1 ]; then
      echo "::error title=Tunnel failed::port-forward to ${RELAY_POD} never became ready."
      cat /tmp/db-tunnel.log
      exit 1
    fi

    # End-to-end proof: pg_isready speaks the postgres handshake through
    # runner → port-forward → relay → database, so "relay cannot reach the
    # endpoint the secret names" fails HERE in seconds with the relay's own
    # connect log, not minutes later as an opaque psql timeout.
    reachable=0
    for _ in $(seq 1 10); do
      if pg_isready -h 127.0.0.1 -p "${LOCAL_PORT}" -t 5 >/dev/null 2>&1; then reachable=1; break; fi
      sleep 2
    done
    if [ "${reachable}" -ne 1 ]; then
      echo "::error title=Database unreachable through relay::the in-cluster relay cannot reach the endpoint the DB-URL secret names. Either the secret's host:port is wrong for this environment, or the cluster cannot route to it. Relay connect log:"
      kubectl -n "${NAMESPACE}" logs "${RELAY_POD}" --tail=20
      exit 1
    fi

    TUNNELED_URL="$(LOCAL_PORT="${LOCAL_PORT}" python3 -c '
import os
from urllib.parse import urlsplit, urlunsplit
u = urlsplit(os.environ["DATABASE_URL"].strip())
netloc = "127.0.0.1:" + os.environ["LOCAL_PORT"]
if u.username:
    cred = u.username if u.password is None else f"{u.username}:{u.password}"
    netloc = f"{cred}@{netloc}"
print(urlunsplit((u.scheme, netloc, u.path, u.query, u.fragment)))
')"
    echo "::add-mask::${TUNNELED_URL}"
    echo "DATABASE_URL=${TUNNELED_URL}" >> "${GITHUB_ENV}"
    echo "tunnel ready: 127.0.0.1:${LOCAL_PORT} -> ${RELAY_POD} -> database endpoint (postgres handshake verified)"
    ;;

  diagnose)
    if [ ! -f "${HOME}/.kube/config" ]; then
      echo "no kubeconfig on this runner — failure happened before the tunnel; nothing to diagnose here"
      exit 0
    fi
    echo "=== relay pod ==="
    kubectl -n "${NAMESPACE}" get pod "${RELAY_POD}" -o wide || true
    kubectl -n "${NAMESPACE}" logs "${RELAY_POD}" --tail=50 || true
    echo "=== services in ${NAMESPACE} ==="
    kubectl -n "${NAMESPACE}" get svc || true
    echo "=== port-forward log ==="
    cat /tmp/db-tunnel.log 2>/dev/null || true
    ;;

  down)
    if [ ! -f "${HOME}/.kube/config" ]; then
      echo "no kubeconfig on this runner — no relay pod was created"
      exit 0
    fi
    kubectl -n "${NAMESPACE}" delete pod "${RELAY_POD}" --ignore-not-found --wait=false
    ;;

  *)
    echo "usage: db-cluster-tunnel.sh up|diagnose|down" >&2
    exit 2
    ;;
esac
