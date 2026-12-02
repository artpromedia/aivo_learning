-- 0472 reasserts columns owned by 0471. Retain them on rollback; dropping them
-- would undo an earlier migration (0471's own down drops them).
SELECT 1;
