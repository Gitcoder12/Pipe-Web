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
- Closed historical failures: **2**

### PIPE-FL-002 — Strategy-map density fixture assertion failed
- **Severity:** Medium — the resource-density regression test blocked the strategy-map CI workflow.
- **Status:** Closed — strategy-map integration merged into `unified`; exact unified-head CI passed.
- **Detected:** 2026-12-17
- **Original failing workflow:** [Pipe-Web checks #50013572628](https://github.com/Gitcoder12/Pipe-Web/actions/runs/50013572628)
- **Affected branch / commit:** `feat/aoe-resource-map` / `5b91177dd2b5cdd585e242f791fb27b04eb76300`
- **Failing job / step:** `static-checks` / `Validate all JavaScript syntax` (the step executes the test suite).
- **Failing assertion:** `density counts source points rather than claiming capacity` in `tests/strategy-map.test.cjs`.
- **Observed result:** The density fixture did not satisfy its expected source-point count.
- **Root cause:** Not conclusively isolated from the available workflow evidence. Later changes altered density binning among other updates; do not attribute the fix to one change without a focused reproduction.
- **Fix PR:** [PR #28](https://github.com/Gitcoder12/Pipe-Web/pull/28), merged head `8e4279ad86e33bcd95f2bbd83c23491dbcfd60a1`.
- **Merge commit:** `45092d137eb3da0558907ad91a2f044e7e43fb43` into `unified`.
- **Verification:** [PR checks #50014695850](https://github.com/Gitcoder12/Pipe-Web/actions/runs/50014695850) passed; subsequent [unified checks #50141330044](https://github.com/Gitcoder12/Pipe-Web/actions/runs/50141330044) passed on exact unified head `6f013f6182daadf3c71348b399fc83c55d3cc110`, including `tests/strategy-map.test.cjs`.
- **Remaining release check:** Browser-level validation against live Overpass and interactive map behavior remains part of Gamma 1.0 acceptance; this failure-log entry does not claim that browser check passed.
- **Closed:** 2026-12-18

## Scope note
A green CI workflow does not certify product completeness, live data correctness, security, accessibility, performance, or deployment behavior. Track those as separate verified findings with reproducible evidence.



### PIPE-FL-003 — Direction-arrow midpoint was wrong across the antimeridian

- **Severity:** Medium — a global route crossing the ±180° longitude boundary could render its directional marker near longitude 0° instead of near the route.
- **Status:** Investigating — code and regression test committed; exact-head CI is pending.
- **Detected:** 2026-12-18
- **Affected branch / commits:** `unified`; implementation `04344f6ed62ef523fa43e30b91cb968467e8ac0f`; regression test `9e1b955612db44b0d31ab82bdba2e4664c3dad07`.
- **Expected behaviour:** Calculate bearing and midpoint along the shortest wrapped longitude delta.
- **Observed behaviour:** The bearing calculation used the raw longitude difference and the marker midpoint used a simple arithmetic longitude average.
- **Root cause:** Confirmed — longitude wrapping was not applied to segment geometry.
- **Fix or mitigation:** Normalize the longitude delta to the shortest arc and wrap the midpoint back into the valid longitude range.
- **Regression test:** Added an eastbound route from 179°E to 179°W; asserts an eastward bearing and a midpoint at ±180°.
- **Verification:** Awaiting Pipe-Web checks on exact test commit `9e1b955612db44b0d31ab82bdba2e4664c3dad07`.
- **Remaining release check:** Browser-level validation of live Overpass and map interaction remains separate from this geometry regression.
