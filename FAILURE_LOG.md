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

## Scope note
A green CI workflow does not certify product completeness, live data correctness, security, accessibility, performance, or deployment behavior. Track those as separate verified findings with reproducible evidence.
