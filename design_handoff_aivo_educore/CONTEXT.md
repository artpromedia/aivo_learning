# AIVO EduCore Model Ops — design context (distilled from repo @3feaa4928fec)

## Shell (apps/platform-admin)
- Page bg plane-100 (#F1F5F9); ink #0F172A; body Nunito; headings Fredoka (h1-h4, tracking -0.01em); mono JetBrains Mono.
- Sidebar: 264px white, border-r #E2E8F0. Header: AIVO icon 40px + "AIVO Platform" (Fredoka 16 semibold) + "INTERNAL CONTROL PLANE" 10.5px 800 uppercase tracking .13em #94A3B8. Groups: 10px 800 uppercase tracking .14em #94A3B8 with chevron collapse. Items: 13.5px 600, radius 12, padding 11px/8px, gap 10px, icon 18px #94A3B8; ACTIVE = linear-gradient(to r, #7C3AED, #5B21B6) white + purple shadow. Hover: bg #7C3AED0D text #5B21B6. Operator card bottom: plane-50 rounded-2xl, avatar gradient role color, role chip.
- Rail 76px at 1024-1279; drawer below 1024. Sidebar full at ≥1280.
- Topbar: sticky, bg rgba(241,245,249,.8) blur, border-b #E2E8F0, px-28 py-12. Breadcrumb "Control plane / {Console}" 12.5px 600 #94A3B8 / 700 #475569. ⌘K field 248px h-36 rounded-xl white border. Env chip: white rounded-xl border, dot (emerald prod), 12px 800. Step-up chip: emerald-50 border-emerald-200 "Step-up · 12m". Avatar 36px role-gradient.
- Red internal band (never collapses): "AIVO INTERNAL CONTROL PLANE — authorized platform staff only. Actions are recorded to the audit log." + "SOC 2 · FERPA · COPPA". internal=red family (#DC2626 bg-wash).

## Primitives
- Card: white, radius 20px, border #E2E8F0, p-24, shadow-sm(0 1px 2px rgba(15,23,42,.05)). Static cards NEVER hover-lift; only link cards get hover border #CBD5E1 + shadow-md.
- PageHeader: Fredoka 30px 600 tracking-tight #0F172A + 14px #64748B subtitle; mb-32. Actions right.
- Buttons: radius 12, px-16 py-8, 14px 600. primary #7C3AED→hover #5B21B6+purple shadow; secondary white text-purple ring #7C3AED4D; ghost slate-700 hover #F1F5F9; danger red-600 white. Focus ring 2px #7C3AED offset 2.
- Badge/IntelBadge: pill px-8 py-2 11px 800 ring-inset. ok emerald-50/700/200; warn amber; danger red; neutral #F1F5F9/#475569; info sky; violet #7C3AED1A/#7C3AED/#7C3AED40. Always icon+word or dot+word, never color alone.
- StatStrip: 4-up cards (radius 16, px-18 py-15): dot 8px + label 10.5px 800 uppercase tracking .06em #94A3B8; value Fredoka 23px 600 tabular-nums; foot 11.5px 600 #94A3B8. Null value => "Unavailable" in freshness-unavailable color, title "This figure could not be read. It is not zero."
- FreshnessBadge (icon+word pill 10.5px 800): live CircleDot; stale Clock3 "As of 09:12"; partial TriangleAlert "Partial — X unavailable"; estimated Sigma; unavailable CircleSlash. UnavailableValue has Retry chip.
- SourceLine: "Source: {svc} · Updated read 18:02 UTC · [How this is calculated]" 10.5px 600 #94A3B8.
- HealthCard (overview): link card radius 20 p-20; header dot+label+FreshnessBadge; Fredoka 23px value; foot; border-t provenance SourceLine. Cards report INDEPENDENTLY; failed read = Unavailable + MonoCode reason, never zero.
- PostureTile: radius 16 border #F1F5F9 bg #F8FAFC99 px-16 py-12; label uppercase 10.5; state dot+word 13.5px 800 toned; note 11.5px 600 #64748B.
- StagePills: h-7px w-22px rounded-full per stage; completed emerald-500, failed red-500, running #7C3AED pulse, did_not_run #E2E8F0; note "failed at {stage} CODE" red 11px.
- ReadinessChip: icon+word per 13-state contract: absent(neutral CircleOff), declared_only(warn FileText), implemented(info Hammer), wired(info Plug), training_data_insufficient(warn DatabaseZap), trained(violet GraduationCap), evaluated(violet ClipboardCheck), shadow(info Moon), canary(info Bird), production(ok Rocket), degraded(warn AlertTriangle), disabled(danger Ban), unsupported(neutral CircleSlash). Unknown wire value renders as itself neutral.
- NotInstrumented: em-dash #CBD5E1 + tooltip "not yet instrumented"/"not a zero".
- RightsPills: stacked separate claims "Instructional · allowed"(emerald) / "Model training · prohibited"(red unless explicitly permitted).
- EntityCell: 28px rounded-lg mono chip color-tinted + bold name + 12px sub.
- MonoCode: mono 11px 700 #64748B — ids, versions, digests, reason codes.
- ReadOnlyPill: h-40 rounded-xl #F1F5F9 "Read-only access". ScopedBanner: role-tinted.
- ConsoleFooter: border-t px-20 py-12 11.5px 600 #94A3B8 — names who may act + paging note.
- Table: header 10.5-11px 800 uppercase tracking .06em #94A3B8, row border-t #F1F5F9, hover bg #7C3AED08; dense/comfortable densities; server cursor note; saved views/columns/density/search/export toolbar (COPY.grid).

## Guarded-action confirm (8-item contract, from TutorControlConfirm)
Overlay slate-900/50 blur; panel w-680 radius 24 p-24. (1) object identity line: emoji/name · scope · stage mono @ percent mono · persistence honesty; (2) 2-col cards: red "What learners experience" bullets + slate "How to undo it"; (3) rollback target strip when applicable; (4) blast radius 4 mini-cards (real counts or NotInstrumented em-dash, "0 (no traffic)" honest zero); (5) percent input for traffic actions (mono); (6) Reason textarea ≥8 chars "stored on the row and the audit event"; (7) second-approver input where server demands; typed-phrase arming for worst actions (mono red, e.g. DISABLE NOVA / ROLLBACK NOVA); (8) actor+step-up honesty paragraph + receipt promise; footer "Roles that may perform this: …" + Cancel/ghost + danger button. Step-up guarded: kill/restore, stage/rollout writes, tool kills (scope tutor_agent.*; 5-min single-use token).

## Copy system (COPY.*)
- stepUp.dialogTitle "Verify to {action}"; body "This is a high-risk operation. Verification covers {scope} for five minutes and is recorded with the action."
- audit states: Recording… / Recorded (Confirmed by the audit service · ref) / Recording delayed / Audit delivery failed => blocks further high-risk ops until acknowledged.
- data: Live / As of {t} / Partial — {x} unavailable / Estimated / Unavailable ("It is not zero.") / Retry.
- lifecycle: Checking…/Saving…/Started/Saved/Partly completed/Not saved/Conflict(Review-Keep-Take)/Cancelled/Rolled back/No response yet(Check status).
- receipt fields: Operation/Action/Resource/Scope/Performed by/Reason/Reference/Before/After/Result/When/Background job/Next step/Roll back|Not reversible — {why}.
- destructive: "Type {name} to confirm"/"That doesn't match."/"What this does"/"How to undo it".
- grid: full toolbar vocabulary; empty "Nothing here yet"; filtered "No records match your filters."
- English-only control plane by policy (decision 04.3).

## RBAC (9 platform roles) — map brief roles onto these
super(Platform Super Admin, PLATFORM_ADMIN), devops(PLATFORM_SRE), finance(PLATFORM_FINANCE), sales, marketing, security(Security & Trust, PLATFORM_SECOPS), support, engineering(PLATFORM_ENG, read-only everywhere), care. Intel consoles: super=manage; security=manage licenses+alerts only; devops/engineering=read. Mutations separately server-authorized + step-up. Brief mapping: Platform Administrator→super; ML Platform Engineer→devops/engineering; Data Steward+reviewers→intel fine-grained caps (lib/rbac/intel.ts); Legal/Compliance+Responsible AI→security; Release Approver→super(+second approver); FinOps→finance; Read-Only Auditor→engineering/devops read; Support Operator→support/care.

## Existing nav to integrate with
"Intelligence Operations" group already has: Overview(/platform/intel), Curriculum Sources, Sync Runs, Curriculum Review, Coverage, Licenses, Training Data(/intel/datasets), Training Campaigns(/intel/campaigns), Evaluations(/intel/evals), Deployments(/intel/deployments), Adaptive Policy(/intel/policy), Alerts & Audit(/intel/alerts). Trust & Governance has: tutor-ops (/platform/tutor-ops), model-readiness (/platform/model-readiness), ai-governance, audit. Route allowlist: /platform/** only. New section: /platform/model-ops/** per brief.

## Model-serving read model (model-readiness.ts)
Rows: modelId, servable, reasonCodes[], observedAt, observed{stagesPresent[], totalBindings, activeTraffic{deploymentId, modelVersion, stage, artifactDigest, activatedAt, rollbackDeploymentId}, latestScorecard{dataOrigin, evaluatedAt, modelVersion}}. observed:null renders "Never deployed", never zero. Unknown ≠ empty (adapter throws => unavailable).

## Tutor ops row model (what per-tutor cells exist)
profileVersion, personaVersion, toolsetVersion, actionPolicyVersion, modelFamilyBinding, domainTools[], trainingDatasetManifestIds[], deploymentStage, rolloutPercent, readinessState, reasonCodes[], lifecycle{persisted,stage,rolloutPercent,recertRequired,reason,updatedBy,updatedAt}, tools[{toolId,disabled,reason}], activeSessions{ok count basis|unavailable}, openIncidents, control{paused,killSwitch,reason}, gate{available,reasonCode}, metrics{turns,accepted,fallbackRate,invalidActionRate,avgLatencyMs,p95LatencyMs|null,servingModes,noTraffic}. Stage actions: enable_shadow(from trained/evaluated), start_canary(from shadow), raise_traffic(canary/production; raising canary to 100% IS production promotion), lower_traffic, rollback_profile. Recert hold blocks advances; clearing needs second approver. Reason floor 8 chars. ~15s control cache propagation.

## Tutors (emoji, color var in colors_and_type.css)
Nova 🔢 Math #7C3AED; Sage 📚 ELA #10B981; Spark 🔬 Science #F59E0B; Chrono 🏛️ History #6366F1; Pixel 💻 Coding #06B6D4; Echo 🗣️ Speech #EC4899; Harmony 💜 SEL #8B5CF6; Atlas 🌍 Geography #14B8A6; Cadence 🎵 Music #D946EF; Vigor 🏃 PE #22C55E; Lingua 🌐 Languages #0EA5E9; Forge ⚙️ STEM #EF4444; Compass 🧭 Life Skills #F97316; Muse 🎨 Creative #A855F7.

## Tokens (from _ds colors_and_type.css — load in every DC helmet)
--aivo-primary #7C3AED, -light #A78BFA, -dark #5B21B6; secondary #06B6D4; success #10B981; warning/accent #F59E0B; error #EF4444; info #3B82F6; slate 50-900 scale; fonts --font-heading Fredoka / --font-body Nunito / --font-mono JetBrains Mono; radius sm 6 md 8 lg 12 xl 16 2xl 24; shadows sm/md/lg + purple. Emoji allowed as tutor signifiers (DS rule). Env chips, freshness, perm, audit, danger token families exist in admin namespace (approximate with semantic colors above).
