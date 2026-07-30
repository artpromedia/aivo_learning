# 06 · State diagrams

**Deep link:** RECEIVED → PARSED | MALFORMED(drop+log) → RESOLVED(intent) → {AUTH_REQUIRED→stash→resume} → FETCHING → RENDERED | WRONG_ROLE | WRONG_ACCOUNT | REVOKED | NOT_FOUND | EXPIRED | UNSUPPORTED_VERSION | WEB_HANDOFF | OFFLINE_RETRY → (consumed).
**Homework session:** OPEN(identity) → RESUME(cursor) → CAPTURING(text/photo/voice/stylus) ⇄ TUTOR_SHELL → SAVED_EXIT | SUBMIT → OUTBOX(sync_pending) → TURNED_IN(ack) | FAILED(named reason, retry). PIN_GATE carries learnerContext.
**Quiz take:** LINKED → DETAILS → {EXPIRED | NOT_ASSIGNED | COMPLETED(result)} | START → IN_PROGRESS(server-persisted answers) ⇄ BACK(save-and-later) → SUBMIT → RESULT(server) | SUBMIT_FAILED(retry, answers kept).
**Teacher quiz:** DRAFT ⇄ EDITING(autosave) → PUBLISHED(share link minted) ⇄ UNPUBLISHED → ARCHIVED; edit-after-taken → v2 branch warning.
**Score entry:** VIEW → EDITED(dirty) → VALIDATED | INVALID(row-blocked) → BULK_SAVE → per-row SAVED | FAILED; offline → QUEUED → CONFLICT(both values shown → teacher picks) → SAVED.
**Report:** LISTED → GENERATING(job) → READY(file) → PREVIEWED → DOWNLOADED(OS write ack) | SHARE(file) | EXPIRED(regenerate) | FAILED(reason+retry).
**Onboarding cursor:** per step NOT_STARTED → IN_PROGRESS → PENDING_EXTERNAL(webhook/receipt) → COMPLETE | PARKED(failure, honest).
