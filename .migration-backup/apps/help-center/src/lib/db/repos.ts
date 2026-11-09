/**
 * Postgres repositories for the help-center store. Used only when DATABASE_URL is
 * configured (callers select DB vs. file store via hasDb()). Maps the durable
 * records to the help_* tables. Editorial drafts use help_article_versions as the
 * append log (snapshot jsonb = full draft state), so there is no FK coupling and
 * the version history is the source of truth — mirroring the file store's model.
 */
import { getDb, ensureSchema } from "./client";
import type { SupportRequestRecord } from "@/lib/support";
import type { FeedbackRecord, SearchFailureInput } from "@/lib/feedback";
import type { DraftRecord, VersionRecord, Actor } from "@/lib/admin/content-service";

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return typeof v === "string" ? v : String(v ?? "");
}

/* ----------------------------- Support requests ---------------------------- */

function rowToSupport(r: Record<string, unknown>): SupportRequestRecord {
  return {
    requestId: String(r.request_id),
    dedupeKey: String(r.dedupe_key ?? ""),
    status: r.status as SupportRequestRecord["status"],
    ticketId: (r.ticket_id as string) ?? undefined,
    name: String(r.name),
    email: String(r.email),
    role: String(r.role),
    topic: String(r.topic),
    subject: String(r.subject),
    description: String(r.description),
    orgId: (r.org_id as string) ?? undefined,
    attachment: (r.attachment as SupportRequestRecord["attachment"]) ?? undefined,
    createdAt: toIso(r.created_at),
  };
}

export async function dbFindSupportRequestByDedupe(dedupeKey: string): Promise<SupportRequestRecord | undefined> {
  const sql = getDb();
  if (!sql) return undefined;
  await ensureSchema();
  const rows = await sql`select * from help_support_requests where dedupe_key = ${dedupeKey} limit 1`;
  return rows[0] ? rowToSupport(rows[0] as unknown as Record<string, unknown>) : undefined;
}

export async function dbFindSupportRequestById(requestId: string): Promise<SupportRequestRecord | undefined> {
  const sql = getDb();
  if (!sql) return undefined;
  await ensureSchema();
  const rows = await sql`select * from help_support_requests where request_id = ${requestId} limit 1`;
  return rows[0] ? rowToSupport(rows[0] as unknown as Record<string, unknown>) : undefined;
}

export async function dbInsertSupportRequest(rec: SupportRequestRecord): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  await ensureSchema();
  await sql`
    insert into help_support_requests
      (request_id, dedupe_key, status, ticket_id, name, email, role, topic, subject, description, org_id, attachment, created_at)
    values
      (${rec.requestId}, ${rec.dedupeKey}, ${rec.status}, ${rec.ticketId ?? null}, ${rec.name}, ${rec.email},
       ${rec.role}, ${rec.topic}, ${rec.subject}, ${rec.description}, ${rec.orgId ?? null},
       ${rec.attachment ? sql.json(JSON.parse(JSON.stringify(rec.attachment))) : null}, ${rec.createdAt})
    on conflict (request_id) do nothing`;
}

/* ------------------------------ Attachments -------------------------------- */

export interface AttachmentRow {
  id: string;
  name: string;
  sizeBytes: number;
  contentType: string;
  sha256: string;
  storageKey: string;
  scanStatus: string;
  /** Scan attempts made against a CONFIGURED scanner (upload try included). */
  scanAttempts: number;
  lastScanAt?: string;
  requestId?: string;
  createdAt: string;
  expiresAt?: string;
}

function rowToAttachment(r: Record<string, unknown>): AttachmentRow {
  return {
    id: String(r.id),
    name: String(r.name),
    sizeBytes: Number(r.size_bytes),
    contentType: String(r.content_type),
    sha256: String(r.sha256),
    storageKey: String(r.storage_key),
    scanStatus: String(r.scan_status),
    scanAttempts: Number(r.scan_attempts ?? 0),
    lastScanAt: r.last_scan_at ? toIso(r.last_scan_at) : undefined,
    requestId: (r.request_id as string) ?? undefined,
    createdAt: toIso(r.created_at),
    expiresAt: r.expires_at ? toIso(r.expires_at) : undefined,
  };
}

export async function dbInsertAttachment(rec: AttachmentRow): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  await ensureSchema();
  await sql`
    insert into help_support_attachments
      (id, name, size_bytes, content_type, sha256, storage_key, scan_status, scan_attempts, last_scan_at, request_id, created_at, expires_at)
    values
      (${rec.id}, ${rec.name}, ${rec.sizeBytes}, ${rec.contentType}, ${rec.sha256}, ${rec.storageKey},
       ${rec.scanStatus}, ${rec.scanAttempts}, ${rec.lastScanAt ?? null}, ${rec.requestId ?? null}, ${rec.createdAt}, ${rec.expiresAt ?? null})
    on conflict (id) do nothing`;
}

export async function dbFindAttachmentById(id: string): Promise<AttachmentRow | undefined> {
  const sql = getDb();
  if (!sql) return undefined;
  await ensureSchema();
  const rows = await sql`select * from help_support_attachments where id = ${id} limit 1`;
  return rows[0] ? rowToAttachment(rows[0] as unknown as Record<string, unknown>) : undefined;
}

export async function dbListAttachmentsForRequest(requestId: string): Promise<AttachmentRow[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`select * from help_support_attachments where request_id = ${requestId} order by created_at`;
  return (rows as unknown as Record<string, unknown>[]).map(rowToAttachment);
}

/** Delete the row of an UNASSOCIATED attachment. Returns the row when deleted. */
export async function dbDeleteUnassociatedAttachment(id: string): Promise<AttachmentRow | undefined> {
  const sql = getDb();
  if (!sql) return undefined;
  await ensureSchema();
  const rows = await sql`
    delete from help_support_attachments where id = ${id} and request_id is null returning *`;
  return rows[0] ? rowToAttachment(rows[0] as unknown as Record<string, unknown>) : undefined;
}

/** Every expired row: unassociated orphans past the 24h TTL AND claimed rows
 * past their 90-day retention expiry (both sweep candidates, WS8). */
export async function dbListExpiredAttachments(nowIso: string, limit = 50): Promise<AttachmentRow[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`
    select * from help_support_attachments
    where expires_at is not null and expires_at < ${nowIso}
    limit ${limit}`;
  return (rows as unknown as Record<string, unknown>[]).map(rowToAttachment);
}

/** Quarantined rows awaiting a scanner verdict (legacy 'unscanned' included). */
export async function dbListPendingScanAttachments(limit = 10): Promise<AttachmentRow[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`
    select * from help_support_attachments
    where scan_status in ('pending_scan', 'unscanned')
    order by last_scan_at asc nulls first
    limit ${limit}`;
  return (rows as unknown as Record<string, unknown>[]).map(rowToAttachment);
}

export async function dbUpdateAttachmentScanState(
  id: string,
  next: { scanStatus: string; scanAttempts: number; lastScanAt: string },
): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  await ensureSchema();
  await sql`
    update help_support_attachments
    set scan_status = ${next.scanStatus}, scan_attempts = ${next.scanAttempts}, last_scan_at = ${next.lastScanAt}
    where id = ${id}`;
}

export async function dbDeleteAttachmentRow(id: string): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  await ensureSchema();
  await sql`delete from help_support_attachments where id = ${id}`;
}

/**
 * Transactionally insert the support request AND claim its attachments.
 * Every id must exist, be unassociated, be unexpired, and carry an
 * acceptable scan status — otherwise the whole transaction rolls back and
 * the caller reports the failure instead of pretending the attachments went
 * through. Claimed rows swap the orphan TTL for the retention expiry
 * (`retentionIso`, 90 days — the published support-data retention window).
 * Returns the claimed rows.
 */
export async function dbInsertSupportRequestWithAttachments(
  rec: SupportRequestRecord,
  attachmentIds: string[],
  nowIso: string,
  retentionIso: string,
): Promise<AttachmentRow[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  return sql.begin(async (tx) => {
    await tx`
      insert into help_support_requests
        (request_id, dedupe_key, status, ticket_id, name, email, role, topic, subject, description, org_id, attachment, created_at)
      values
        (${rec.requestId}, ${rec.dedupeKey}, ${rec.status}, ${rec.ticketId ?? null}, ${rec.name}, ${rec.email},
         ${rec.role}, ${rec.topic}, ${rec.subject}, ${rec.description}, ${rec.orgId ?? null},
         ${rec.attachment ? tx.json(JSON.parse(JSON.stringify(rec.attachment))) : null}, ${rec.createdAt})
      on conflict (request_id) do nothing`;
    if (attachmentIds.length === 0) return [];
    const rows = await tx`
      update help_support_attachments
      set request_id = ${rec.requestId}, expires_at = ${retentionIso}
      where id = any(${attachmentIds}::uuid[])
        and request_id is null
        and (expires_at is null or expires_at >= ${nowIso})
        and scan_status <> 'infected'
      returning *`;
    if (rows.length !== attachmentIds.length) {
      throw new Error(
        `attachment association failed: claimed ${rows.length}/${attachmentIds.length} — transaction rolled back`,
      );
    }
    return (rows as unknown as Record<string, unknown>[]).map(rowToAttachment);
  }) as Promise<AttachmentRow[]>;
}

/* --------------------------------- Feedback -------------------------------- */

export async function dbInsertFeedback(rec: FeedbackRecord): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  await ensureSchema();
  await sql`
    insert into help_feedback (id, article_slug, helpful, reason, note, created_at)
    values (${rec.id}, ${rec.slug}, ${rec.helpful}, ${rec.reason ?? null}, ${rec.note || null}, ${rec.createdAt})`;
}

export async function dbInsertSearchFailure(rec: SearchFailureInput & { createdAt: string }): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  await ensureSchema();
  await sql`insert into help_search_failures (query, locale, created_at) values (${rec.query}, ${rec.locale ?? null}, ${rec.createdAt})`;
}

/* ----------------------- Editorial drafts + versions ----------------------- */

export async function dbSnapshotDraft(draft: DraftRecord, action: string, actor: Actor): Promise<void> {
  const sql = getDb();
  if (!sql) return;
  await ensureSchema();
  await sql`
    insert into help_article_versions
      (article_id, version, status, snapshot, action, actor_user_id, actor_role, created_at)
    values
      (${draft.id}, ${draft.version}, ${draft.status}, ${sql.json(JSON.parse(JSON.stringify(draft)))},
       ${action}, ${actor.userId}, ${actor.role}, ${actor.now})`;
}

export async function dbListDrafts(): Promise<DraftRecord[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`
    select distinct on (article_id) snapshot
    from help_article_versions
    order by article_id, version desc`;
  return (rows as unknown as Array<{ snapshot: DraftRecord }>)
    .map((r) => r.snapshot)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/* ------------------------------ Admin reads -------------------------------- */

export async function dbReadFeedback(): Promise<{ slug: string; helpful: boolean; reason?: string }[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`select article_slug, helpful, reason from help_feedback`;
  return (rows as unknown as Array<Record<string, unknown>>).map((r) => ({
    slug: String(r.article_slug),
    helpful: Boolean(r.helpful),
    reason: (r.reason as string) ?? undefined,
  }));
}

export async function dbReadSearchFailures(): Promise<{ query: string }[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`select query from help_search_failures`;
  return (rows as unknown as Array<Record<string, unknown>>).map((r) => ({ query: String(r.query) }));
}

/** Recent support requests for the admin view (newest first). */
export async function dbListSupportRequests(limit = 100): Promise<SupportRequestRecord[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`select * from help_support_requests order by created_at desc limit ${limit}`;
  return (rows as unknown as Record<string, unknown>[]).map(rowToSupport);
}

export async function dbCountSupportRequests(): Promise<number> {
  const sql = getDb();
  if (!sql) return 0;
  await ensureSchema();
  const rows = await sql`select count(*)::int as n from help_support_requests`;
  return Number((rows[0] as unknown as { n: number } | undefined)?.n ?? 0);
}

export async function dbGetVersions(id: string): Promise<VersionRecord[]> {
  const sql = getDb();
  if (!sql) return [];
  await ensureSchema();
  const rows = await sql`select * from help_article_versions where article_id = ${id} order by version`;
  return (rows as unknown as Array<Record<string, unknown>>).map((r) => {
    const snap = (r.snapshot ?? {}) as DraftRecord;
    return {
      articleId: String(r.article_id),
      version: Number(r.version),
      status: r.status as VersionRecord["status"],
      title: snap.title ?? "",
      summary: snap.summary ?? "",
      body: snap.body ?? "",
      action: String(r.action),
      actorId: (r.actor_user_id as string) ?? "",
      actorRole: (r.actor_role as string) ?? "",
      at: toIso(r.created_at),
    };
  });
}
