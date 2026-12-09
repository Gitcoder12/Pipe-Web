"use strict";
const assert = require("node:assert/strict");

(async () => {
  const { PROJECTS, searchProjects, resolveProject } = await import("../src/project-recall.mjs");
  assert.deepEqual(PROJECTS.map((item) => item.project_id), [
    "ark-alpha", "repoforge-omega", "pipeweb-gamma"
  ]);

  const cases = [
    ["ARK Alpha", "ark-alpha"],
    ["goal drift reward hacking testbed", "ark-alpha"],
    ["Repo Forge", "repoforge-omega"],
    ["AI codebase analysis and repair", "repoforge-omega"],
    ["PipeWeb Gamma", "pipeweb-gamma"],
    ["global network flow explorer", "pipeweb-gamma"]
  ];
  for (const [query, expected] of cases) {
    const results = searchProjects(query);
    assert.ok(results.length, "expected a project for " + query);
    assert.equal(results[0].project_id, expected, "wrong match for " + query);
    assert.ok(results[0].matched_on.length);
  }

  assert.equal(resolveProject("ARK Alpha").project_id, "ark-alpha");
  assert.equal(resolveProject("AI"), null);
  assert.deepEqual(searchProjects("quantum banana orchestra"), []);
  assert.throws(() => searchProjects(""), /query/);
  assert.throws(() => searchProjects("agent safety", 11), /limit/);
  console.log("Project recall tests passed: three projects, aliases, purpose phrases and ambiguity gate.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
