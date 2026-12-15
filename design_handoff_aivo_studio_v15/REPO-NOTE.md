# Repository note: Aivo Studio v15 (the approved "V2" design)

This folder is the owner's Aivo Studio design handoff, version 15, committed so that every agent reads the same approved design from git. It was supplied by the product owner on 2026-12-13 as `Aivo-Studio-v15-Handoff.zip`; the published review at aivo-studio-design-review.iamofem1.chatgpt.site requires a ChatGPT sign-in.

Start with `README.md`, then `START-HERE.html`. To preview it, serve this folder with any static server and open `Prototype/index.html` (Studio home) or `Prototype/gate3/app.html` (the app frame with Home, Plan, Tutors and My work).

## What was left out

The eight archives embedded under `Prototype/` were not committed, to keep the repository smaller. Their extracted contents are already present in the same folders. `SHA256SUMS.txt` is unchanged, so `sha256sum -c SHA256SUMS.txt` reports these eight as missing and every other file as OK:

- `Prototype/access/Aivo-account-access.zip`
- `Prototype/adult/Aivo-Adult-Gate-A.zip`
- `Prototype/circle/Aivo-adult-design.zip`
- `Prototype/family/Gate-B-review.zip`
- `Prototype/gate1/Aivo-Gate-1.zip`
- `Prototype/gate2/Aivo-Gate-2.zip`
- `Prototype/gate3/Aivo-Gate-3.zip`
- `Prototype/gate3b/Aivo-K12-review.zip`

Ask the owner for the original ZIP if you need them.

## How to use it

The handoff is a design reference and an implementation plan. It changes no application code, flag, backend contract or release. `Integration/Implementation.md` sets the order of work and the boundary: keep identity, access, progress, assessment, lesson services, scoring, safety and flags authoritative, and seek separate approval for any backend extension. The 2026-12-13 platform red-team review in `docs/agent-handoff/platform-redteam-2026-12-13/` maps this design against `main` and assigns the work.
