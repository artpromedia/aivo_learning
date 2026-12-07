/**
 * Test-only cleanup: remove everything a test inserted under its own tenants,
 * so a shared database can still roll migrations back (e.g. 0468 refuses
 * while users hold COUNSELOR or CASE_MANAGER). Deletes from every public table
 * with a tenant_id, repeating until no table yields rows (foreign-key order),
 * along with rows elsewhere that point at its learners or users, then the
 * tenant's users and the tenant. Superuser test connections only.
 */
export async function cleanupTenants(db: any, tenantIds: readonly string[]): Promise<void> {
  const { sql } = await import("drizzle-orm");
  for (const id of tenantIds) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) continue;
    await db.execute(
      sql.raw(`DO $cleanup$
DECLARE r record; progress boolean := true; n int;
BEGIN
  DELETE FROM public.classroom_enrollments WHERE learner_id IN (SELECT id FROM public.learners WHERE tenant_id = '${id}');
  -- Family deletion subjects carry no tenant_id; they go with their request.
  DELETE FROM public.family_deletion_subjects WHERE request_id IN (SELECT id FROM public.account_deletion_requests WHERE tenant_id = '${id}');
  WHILE progress LOOP
    progress := false;
    FOR r IN
      SELECT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = 'public' AND c.column_name = 'tenant_id' AND t.table_type = 'BASE TABLE'
        AND c.table_name NOT IN ('tenants', 'users')
    LOOP
      BEGIN
        EXECUTE format('DELETE FROM public.%I WHERE tenant_id::text = %L', r.table_name, '${id}');
        GET DIAGNOSTICS n = ROW_COUNT;
        IF n > 0 THEN progress := true; END IF;
      EXCEPTION WHEN others THEN NULL;
      END;
    END LOOP;
    -- Rows with no tenant_id that point at this tenant's learners or users.
    FOR r IN
      SELECT cl.relname AS tbl, att.attname AS col, ref.relname AS parent
      FROM pg_constraint con
      JOIN pg_class cl ON cl.oid = con.conrelid
      JOIN pg_namespace ns ON ns.oid = cl.relnamespace AND ns.nspname = 'public'
      JOIN pg_class ref ON ref.oid = con.confrelid AND ref.relname IN ('learners', 'users')
      JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
      WHERE con.contype = 'f' AND array_length(con.conkey, 1) = 1
    LOOP
      BEGIN
        EXECUTE format('DELETE FROM public.%I WHERE %I IN (SELECT id FROM public.%I WHERE tenant_id::text = %L)', r.tbl, r.col, r.parent, '${id}');
        GET DIAGNOSTICS n = ROW_COUNT;
        IF n > 0 THEN progress := true; END IF;
      EXCEPTION WHEN others THEN NULL;
      END;
    END LOOP;
  END LOOP;
  DELETE FROM public.users WHERE tenant_id = '${id}';
  DELETE FROM public.tenants WHERE id = '${id}';
END $cleanup$;`),
    );
  }
}
