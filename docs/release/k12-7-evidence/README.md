# K12-7 adaptive release evidence packet

A record, not a verdict. The packet in this directory was assembled for the commit named in
`adaptive-release-evidence-packet.json#candidate` — the commit **before** the one that added this directory.
The commit that added it changes only this directory and the gates section of
`docs/curriculum/k12-7/README.md`.

| File | What it is |
|---|---|
| `adaptive-release-evidence-packet.json` / `.md` | Candidate SHA, pack and bank digests, inventories, before and after coverage, runtime receipts, rollout and rollback reference, blockers with owners, claim decisions; sealed with a sha256 over its canonical JSON |
| `gate-results.json` | What `pnpm release:adaptive-gates` executed for that commit on one machine: exit code, duration, counts and log digest per gate. The logs themselves are not committed |
| `adaptive-learning-scope-matrix.candidate.json` / `.md` | The release scope matrix evaluated for that commit |

Check the seal and the cited files. Run it from the candidate commit or from the commit that added this
directory: a later commit may legitimately change a cited file, and the command then says which one.

```bash
node scripts/release/adaptive-evidence-packet.mjs verify docs/release/k12-7-evidence/adaptive-release-evidence-packet.json
```

What this is not: a production GO (only the P11 production certificate can claim one), a CI verdict (the gates
ran on a local machine against a local PostgreSQL with synthetic rows), or evidence about any deployed
environment, simulator or device. A hash seal shows the packet was not altered; it does not show who produced
it.
