# Changes outside ownership (not applied)

e2e/utils/steps.ts deliberately copies the server-held scene-field manifest.
The integration owner must apply this one-line change:

```diff
-  values: ["expected"],
+  values: ["expected", "proofGraph"],
```

Until then, lesson-shell's copy-synchronization test intentionally fails. It was
not weakened, bypassed or re-baselined. Canonical projection already strips the
private field; focused tests verify its absence.

The ten fragments are imported from owned docs by the scoped web next-intl
provider and native catalogue resolver. The integration owner may merge them
into normal app catalogues and remove scoped providers; no unowned catalogue or
client-message allowlist was silently edited.

The stock i18n:all call-site scanner reads only apps/web/messages/en.json, not
the owned fragment/provider overlay. Consequently its new P3 key findings are
integration failures, not base failures. The base-only call-site scan reports
zero defects. Merge all ten P3 fragments into normal catalogues (without
overwriting existing learningPatterns keys) to settle the scan, then verify the
normal web client-message namespace allowlist. This session does not bypass the
gate or edit the unowned scanner/catalogues.
