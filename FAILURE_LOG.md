# Failure Log

> Evidence-based engineering ledger. Keep historical failures; never erase them. Close an entry only after the fix is verified by a successful relevant workflow.

## Closed failures

### PIPE-FL-001 — Static-check shell syntax error
- **Severity when detected:** High — the CI job exited before executing the test suite.
- **Status:** Closed — superseded by a successful rerun.
- **Detected:** 2026-12-16
- **Original failing run:** [Pipe-Web checks #49757141882](https://github.com/Gitcoder12/Pipe-Web/actions/runs/49757141882)
- **Affected branch / commit:** `unified` / `3194ae957c5da32685f3622aed85f452d3e2aeb6`
- **Observed error:** Bash reported `syntax error near unexpected token '('`.
- **Resolution evidence:** [Unified checks #49757212158](https://github.com/Gitcoder12/Pipe-Web/actions/runs/49757212158) completed successfully. The current workflow at `.github/workflows/ci.yml` uses a valid YAML literal `run: |` block and simple per-extension `find | xargs node --check` commands.
- **Further confirmation:** [Main checks #50010384963](https://github.com/Gitcoder12/Pipe-Web/actions/runs/50010384963) completed successfully on 2026-12-17.
- **Closure rule:** Reopen only if a later run reproduces this failure.
- **Closed:** 2026-12-17

## Current verified failure count
- Open failures evidenced by the runs documented here: **0**
- Closed historical failures: **1**


### PIPE-FL-002 — Strategy-map density fixture assertion failed
- **Severity:** Medium — the resource-density regression test blocked the strategy-map CI workflow.
- **Status:** Open for integration — the later PR-head workflow passes, but the fix has not yet been merged into `unified`.
- **Detected:** 2026-12-17
- **Original failing workflow:** [Pipe-Web checks #50013572628](https://github.com/Gitcoder12/Pipe-Web/actions/runs/50013572628)
- **Affected branch / commit:** `feat/aoe-resource-map` / `5b91177dd2b5cdd585e242f791fb27b04eb76300`
- **Failing job / step:** `static-checks` / `Validate all JavaScript syntax` (the step executes the test suite).
- **Failing assertion:** `density counts source points rather than claiming capacity` in `tests/strategy-map.test.cjs`.
- **Observed result:** The density fixture did not satisfy its expected source-point count.
- **Root cause:** Not conclusively isolated from the available workflow evidence. The subsequent PR head changes density binning from floor-based to rounded coordinate buckets, among other changes; do not attribute the fix solely to that change without a focused reproduction.
- **Fix candidate:** [PR #28](https://github.com/Gitcoder12/Pipe-Web/pull/28), latest head `f31ab248cbff27796b7fe541d87ce5d414ab5616`.
- **Verification:** [PR checks #50014695850](https://github.com/Gitcoder12/Pipe-Web/actions/runs/50014695850) passed after the later changes. This verifies the current PR head, not the `unified` or `main` branch.
- **Next action:** Review and merge the complete PR only after browser-level checks against live Overpass and map interaction; then verify the merged `unified` workflow and close this entry with its merge SHA.

## Scope note
A green CI workflow does not certify product completeness, live data correctness, security, accessibility, performance, or deployment behavior. Track those as separate verified findings with reproducible evidence.
