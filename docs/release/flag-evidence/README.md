# Flag evidence records

A pull request that changes the value of a learner-surface flag must show that the flows for that surface still hold. `scripts/ci/check-learner-surface-flag-flows.mjs` checks it on every pull request and lists the flags it watches.

There are two ways to pass:

1. Change the flows or specs that walk the surface in the same pull request. Use this when the flag changes what the flows have to do.
2. Add a record to this folder. Use this when the existing flows already pass with the new value, for example when a flag that staging has had on for weeks is turned on in production.

## A record

One Markdown file per change, named `YYYY-MM-DD-<flag>.md`. The check requires the flag's name and a link to the GitHub Actions run that walked the surface with the new value. A reviewer needs the rest.

```markdown
# AIVO_FEATURE_EXAMPLE_FLAG: false to true in production

- Changed in: infra/k8s/web/base/feature-flags-configmap.yaml
- Owner decision: D-number and date, or a link to the approval
- Run that walked the surface with the new value: https://github.com/OWNER/REPO/actions/runs/RUN_ID
- Environment and build the run used: staging, commit SHA; for mobile, the build profile
- Flows and specs in that run that cover the surface: list them
- Result: passed, or each failure with its cause
- Not covered by the run: say what
```

The check does not read the run or its result. A record that links a failed run, or a run on a different value, is a false statement in a release document. The reviewer opens the link.

Do not add a record for a change the flows have not walked. Change the flows instead, or leave the flag as it is.
