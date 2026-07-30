# 03 · Platform-exception matrix (authoritative)

PE-01 webOnly — district/school/SPED/platform admin workspaces. Handoff: "Open securely on web" card; short-lived signed token → authenticated web session; copy names the reason. SPED approvals inbox goes native in phase 2 (interrupt-driven persona).
PE-02 webOnly — Stripe checkout/portal. Mobile: StoreKit / Play Billing / approved external-payment link per store policy. Billing STATE (plan, seats, subjects) has full parity on the native Billing screen.
PE-03 tablet/web-preferred — curriculum side-by-side source-highlight review. Phone: structured unit editor + source-document viewer; no write capability lost.
PE-04 mobileOnly — offline outbox, push intents, PIN device handoff. Web equivalents are session-based; documented, not gaps.
PE-05 webOnly — bulk CSV import (rosters, item banks). Single-record create has parity; mobile links out.
PE-06 tablet-preferred — grade grid. Phone card entry is full-capability; grid is the adaptation, not the requirement.

Enforcement: each row is a nav-registry entry with platform + exception fields; the runtime parity test fails on any web route lacking either a mobile intent or a declared exception.
