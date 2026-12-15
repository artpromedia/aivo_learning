/**
 * D20 Phase B Proposal 6: Disconnect, provider token revocation, receipt, and gated purge.
 *
 * - Revokes upstream OAuth tokens where supported (Google Classroom, Canvas);
 *   honestly reports `not_supported` for Clever/ClassLink (district-revoked).
 * - Immediately wipes encrypted credentials on `integration_connections`, disables
 *   `roster_sync_schedules`, and revokes active `user_external_identities` bindings.
 * - Issues a SHA-256 `receiptHash` in `integration_disconnect_receipts`.
 * - Scheduled purge job is GATED OFF BY DEFAULT (`INTEGRATION_DISCONNECT_PURGE_ENABLED=true`
 *   required) and the 30-day default purge window remains illustrative until counsel confirms.
 */
import crypto from "node:crypto";
import { and, eq, isNull, lte } from "drizzle-orm";
import {
  externalClassworkItems,
  externalCourseMappings,
  externalCourses,
  externalTopics,
  integrationConnections,
  integrationDisconnectReceipts,
  integrationFamilyNotices,
  integrationRosterMappings,
  rosterSyncSchedules,
  studentMatchQueue,
  userExternalIdentities,
} from "@aivo/db";
import { decryptConnectionCredentials } from "../lib/credentials.js";

export type TokenRevocationStatus = "revoked" | "not_supported" | "failed" | "no_token";

async function revokeProviderToken(
  connectorId: string,
  config: Record<string, any>,
  creds: Record<string, any>,
  fetchFn: typeof fetch,
): Promise<{ status: TokenRevocationStatus; detail: string }> {
  const token = String(creds?.refreshToken ?? creds?.refresh_token ?? creds?.accessToken ?? creds?.access_token ?? "").trim();
  const accessToken = String(creds?.accessToken ?? creds?.access_token ?? "").trim();

  if (connectorId === "google_classroom" || connectorId === "google") {
    if (!token) return { status: "no_token", detail: "no_stored_google_token" };
    try {
      const res = await fetchFn("https://oauth2.googleapis.com/revoke", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }).toString(),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return { status: "revoked", detail: "google_oauth2_revoked" };
      return { status: "failed", detail: `google_revoke_http_${res.status}` };
    } catch (err: any) {
      return { status: "failed", detail: `google_revoke_error:${String(err?.message ?? err).slice(0, 120)}` };
    }
  }

  if (connectorId === "canvas" || connectorId === "canvas_lms") {
    if (!accessToken) return { status: "no_token", detail: "no_stored_canvas_token" };
    const canvasUrl = String(config?.canvasUrl ?? "").replace(/\/$/, "");
    if (!canvasUrl) return { status: "failed", detail: "missing_canvas_url" };
    try {
      const res = await fetchFn(`${canvasUrl}/login/oauth2/token`, {
        method: "DELETE",
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return { status: "revoked", detail: "canvas_oauth2_revoked" };
      return { status: "failed", detail: `canvas_revoke_http_${res.status}` };
    } catch (err: any) {
      return { status: "failed", detail: `canvas_revoke_error:${String(err?.message ?? err).slice(0, 120)}` };
    }
  }

  return {
    status: "not_supported",
    detail: "provider_revocation_managed_in_district_portal",
  };
}

export async function disconnectIntegrationConnection(
  db: any,
  params: {
    tenantId: string;
    connectionId: string;
    actorUserId: string;
    purgeWindowDays?: number;
    fetchFn?: typeof fetch;
    env?: NodeJS.ProcessEnv;
  },
): Promise<{ ok: true; receipt: any } | { ok: false; error: string }> {
  const fetchFn = params.fetchFn ?? globalThis.fetch;
  const env = params.env ?? process.env;

  const [conn] = await db
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.id, params.connectionId),
        eq(integrationConnections.tenantId, params.tenantId),
      ),
    )
    .limit(1);

  if (!conn) return { ok: false, error: "connection_not_found" };

  let decryptedCreds: Record<string, any> = {};
  try {
    if (conn.credentials && Object.keys(conn.credentials as object).length > 0) {
      decryptedCreds = decryptConnectionCredentials(conn.credentials as any) ?? {};
    }
  } catch {
    decryptedCreds = (conn.credentials as Record<string, any>) ?? {};
  }

  const revocation = await revokeProviderToken(
    conn.connectorId,
    (conn.config as Record<string, any>) ?? {},
    decryptedCreds,
    fetchFn,
  );

  const now = new Date();
  const envWindow = Number.parseInt(env.INTEGRATION_DISCONNECT_PURGE_WINDOW_DAYS ?? "", 10);
  const purgeWindowDays =
    params.purgeWindowDays ?? (Number.isFinite(envWindow) && envWindow >= 0 ? envWindow : 30);
  const scheduledPurgeAt = new Date(now.getTime() + purgeWindowDays * 24 * 60 * 60 * 1000);

  // Wipe stored credentials and mark connection disconnected
  await db
    .update(integrationConnections)
    .set({
      status: "disconnected",
      credentials: {},
      disconnectedAt: now,
      updatedAt: now,
    } as any)
    .where(
      and(
        eq(integrationConnections.id, conn.id),
        eq(integrationConnections.tenantId, params.tenantId),
      ),
    );

  // Disable nightly upkeep schedule if present
  await db
    .update(rosterSyncSchedules)
    .set({ enabled: false, updatedAt: now })
    .where(
      and(
        eq(rosterSyncSchedules.connectionId, conn.id),
        eq(rosterSyncSchedules.tenantId, params.tenantId),
      ),
    );

  // Revoke verified SSO provider identity bindings for this tenant & provider
  const identityProvider =
    conn.connectorId === "google_classroom" ? "google" : conn.connectorId;
  if (["clever", "google", "classlink"].includes(identityProvider)) {
    await db
      .update(userExternalIdentities)
      .set({ revokedAt: now, updatedAt: now })
      .where(
        and(
          eq(userExternalIdentities.tenantId, params.tenantId),
          eq(userExternalIdentities.provider, identityProvider),
          isNull(userExternalIdentities.revokedAt),
        ),
      );
  }

  const receiptHash = crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        tenantId: params.tenantId,
        connectionId: conn.id,
        connectorId: conn.connectorId,
        disconnectedByUserId: params.actorUserId,
        disconnectedAt: now.toISOString(),
        tokenRevocationStatus: revocation.status,
        scheduledPurgeAt: scheduledPurgeAt.toISOString(),
      }),
    )
    .digest("hex");

  const [receipt] = await db
    .insert(integrationDisconnectReceipts)
    .values({
      tenantId: params.tenantId,
      connectionId: conn.id,
      connectorId: conn.connectorId,
      disconnectedByUserId: params.actorUserId,
      disconnectedAt: now,
      tokenRevocationStatus: revocation.status,
      tokenRevocationDetail: revocation.detail,
      purgeWindowDays,
      scheduledPurgeAt,
      purgeStatus: "scheduled",
      receiptHash,
      summary: {
        credentialsCleared: true,
        scheduleDisabled: true,
      },
    })
    .returning();

  return { ok: true, receipt };
}

/**
 * Scheduled purge runner — GATED OFF BY DEFAULT (`INTEGRATION_DISCONNECT_PURGE_ENABLED=true`).
 * Deletes ONLY connection-scoped imported data strictly inside `(tenantId, connectionId)`.
 */
export async function runDueIntegrationDisconnectPurges(
  db: any,
  opts: { env?: NodeJS.ProcessEnv; now?: Date } = {},
): Promise<{ gateEnabled: boolean; processed: number; receiptIds: string[] }> {
  const env = opts.env ?? process.env;
  if (env.INTEGRATION_DISCONNECT_PURGE_ENABLED !== "true") {
    return { gateEnabled: false, processed: 0, receiptIds: [] };
  }

  const now = opts.now ?? new Date();
  const due: any[] = await db
    .select()
    .from(integrationDisconnectReceipts)
    .where(
      and(
        eq(integrationDisconnectReceipts.purgeStatus, "scheduled"),
        lte(integrationDisconnectReceipts.scheduledPurgeAt, now),
      ),
    );

  const receiptIds: string[] = [];
  for (const r of due) {
    await db
      .delete(integrationFamilyNotices)
      .where(
        and(
          eq(integrationFamilyNotices.tenantId, r.tenantId),
          eq(integrationFamilyNotices.connectionId, r.connectionId),
        ),
      );
    await db
      .delete(studentMatchQueue)
      .where(
        and(
          eq(studentMatchQueue.tenantId, r.tenantId),
          eq(studentMatchQueue.connectionId, r.connectionId),
        ),
      );
    await db
      .delete(integrationRosterMappings)
      .where(eq(integrationRosterMappings.connectionId, r.connectionId));
    await db
      .delete(externalClassworkItems)
      .where(
        and(
          eq(externalClassworkItems.tenantId, r.tenantId),
          eq(externalClassworkItems.connectionId, r.connectionId),
        ),
      );
    await db
      .delete(externalTopics)
      .where(
        and(
          eq(externalTopics.tenantId, r.tenantId),
          eq(externalTopics.connectionId, r.connectionId),
        ),
      );

    // Delete course mappings for this connection's external courses, then external courses
    const courseRows: Array<{ id: string }> = await db
      .select({ id: externalCourses.id })
      .from(externalCourses)
      .where(
        and(
          eq(externalCourses.tenantId, r.tenantId),
          eq(externalCourses.connectionId, r.connectionId),
        ),
      );
    for (const c of courseRows) {
      await db
        .delete(externalCourseMappings)
        .where(
          and(
            eq(externalCourseMappings.tenantId, r.tenantId),
            eq(externalCourseMappings.externalCourseId, c.id),
          ),
        );
    }
    await db
      .delete(externalCourses)
      .where(
        and(
          eq(externalCourses.tenantId, r.tenantId),
          eq(externalCourses.connectionId, r.connectionId),
        ),
      );

    await db
      .update(integrationDisconnectReceipts)
      .set({
        purgeStatus: "completed",
        purgedAt: now,
        summary: {
          ...(r.summary ?? {}),
          purgedCourses: courseRows.length,
        },
      })
      .where(
        and(
          eq(integrationDisconnectReceipts.id, r.id),
          eq(integrationDisconnectReceipts.tenantId, r.tenantId),
        ),
      );

    receiptIds.push(r.id);
  }

  return { gateEnabled: true, processed: receiptIds.length, receiptIds };
}
