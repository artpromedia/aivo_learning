DO $$ BEGIN
 LOCK TABLE staff_marketing_handle_authority,staff_marketing_consent_imports,staff_marketing_snapshots,staff_marketing_consents,staff_marketing_consent_history,
 staff_marketing_endpoints,staff_marketing_campaigns IN ACCESS EXCLUSIVE MODE;
 IF EXISTS (SELECT FROM staff_marketing_handle_authority) OR EXISTS (SELECT FROM staff_marketing_consent_imports) OR EXISTS (SELECT FROM staff_marketing_snapshots) OR EXISTS (SELECT FROM staff_marketing_consents)
 OR EXISTS (SELECT FROM staff_marketing_consent_history) OR EXISTS (SELECT FROM staff_marketing_campaigns)
 OR EXISTS (SELECT FROM staff_marketing_endpoints) THEN RAISE EXCEPTION 'Preserve active consent, reviewed releases and evidence; roll forward'; END IF;
 DROP FUNCTION staff_marketing_campaign_selection(text[],uuid,text,text),staff_marketing_endpoint_selection(uuid,text,text,text,text),
    staff_marketing_consent_selection(text,text,text,text,date,uuid,integer);
 DROP FUNCTION staff_marketing_validate_snapshot(uuid);
 DROP FUNCTION staff_marketing_eligible(staff_marketing_consents,date,timestamptz);
 DROP VIEW staff_marketing_members;
 DROP TABLE staff_marketing_handle_authority,staff_marketing_consent_imports,staff_marketing_snapshots,staff_marketing_consents,staff_marketing_consent_history,staff_marketing_endpoints,staff_marketing_campaigns;
 DROP FUNCTION staff_marketing_record_consent(),staff_marketing_block_mutation(),staff_marketing_advance_version();
END $$;
