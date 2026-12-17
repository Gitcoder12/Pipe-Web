# Failure Log

> Purpose: Record verified engineering failures, their reproduction evidence, and closure status. Do not add speculative defects. Update this file when a failure is reproduced, fixed, and re-verified.

## Open failures

### PIPE-FL-001 — Static-check shell script has a syntax error
- **Severity:** High (the unified branch CI job exits before running the test suite)
- **Status:** Open
- **Detected:** 2026-12-16
- **Workflow:** Pipe-Web checks — [run #49757141882](https://github.com/Gitcoder12/Pipe-Web/actions/runs/49757141882)
- **Branch / commit:** `unified` / `3194ae957c5da32685f3622aed85f452d3e2aeb6`
- **Failing job / step:** `static-checks` / `Validate all JavaScript syntax`
- **Observed error:** Bash reports `syntax error near unexpected token '('` at the generated script's first line.
- **Evidence:** The step combines a multi-line `find . -type f \\( ... \\)` expression with subsequent Node test commands. The shell fails before the checks execute.
- **Likely cause:** Escaping/line-continuation in the YAML `run:` block is being interpreted incorrectly, leaving an invalid shell expression.
- **Next action:** Rewrite the workflow step as a YAML literal block (`run: |`) and use a straightforward `find . -type f \( ... \) -print0 | while IFS= read -r -d '' file; do node --check "$file"; done` script, or move the check into a checked-in script.
- **Verification required:** Re-run the unified workflow; confirm JavaScript syntax checks and all listed Node tests execute to completion.

## Closure record
| ID | Fixed by | Fix commit / PR | Verification run | Closed date |
|---|---|---|---|---|
| PIPE-FL-001 | — | — | — | — |
