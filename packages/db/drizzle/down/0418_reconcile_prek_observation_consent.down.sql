-- 0418 reasserts columns owned by 0415. Retain them and any recorded consent
-- references and 0415's verified journal row on rollback; removing either
-- would undo an earlier migration.
SELECT 1;
