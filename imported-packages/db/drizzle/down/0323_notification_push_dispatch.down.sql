-- DOWN migration for 0323_notification_push_dispatch.
-- Disable the dispatch worker and export transport dispositions before rollback.
DROP TABLE "notification_push_dispatches";
