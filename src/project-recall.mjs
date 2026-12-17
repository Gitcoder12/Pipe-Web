// Offline project-name and purpose recall. No API key, network request or LLM required.
const STOP_WORDS = new Set(["a", "an", "and", "for", "in", "of", "or", "the", "to", "with"]);
const MIN_SCORE = 50;

export const PROJECTS = Object.freeze([
  {
    project_id: "ark-alpha", display_name: "ARK Alpha", repository_name: "ARK",
    repository_url: "https://github.com/Gitcoder12/ARK",
    summary: "Research framework for evaluating autonomous AI agent alignment, reliability, goal adherence, reward hacking and safety under controlled GridWorld perturbations.",
    aliases: ["ARK", "ARK Alpha", "Alignment and Reliability Kit", "Autonomous AI Reliability Research", "AI Agent Safety Evaluator", "Agent Alignment Testbed", "AI Alignment Research Sandbox", "Goal Drift and Reward Hacking Testbed", "AI Safety Monitor and Evaluation Suite"],
    search_terms: ["autonomous agents", "agent behaviour evaluation", "goal adherence", "goal drift", "reward conflict", "reward hacking", "false goals", "observation noise", "action delay", "adversarial perturbations", "safety monitoring", "alignment robustness", "robotics simulation", "AI safety research", "model latency instrumentation"],
    remember_as: "the autonomous-agent alignment and safety-testing repository",
    distinguish_from: ["not primarily software repository repair", "not primarily geographic route or transport mapping"]
  },
  {
    project_id: "repoforge-omega", display_name: "RepoForge Omega", repository_name: "RepoForge",
    repository_url: "https://github.com/Gitcoder12/RepoForge",
    summary: "Repository engineering toolkit for codebase indexing, repository audits, test discovery, validation, model-assisted repair proposals and controlled software changes.",
    aliases: ["RepoForge", "Repo Forge", "RepoForge Omega", "Repository Engineering Forge", "AI Codebase Auditor", "AI Codebase Analysis and Repair", "Autonomous Repository Engineering Toolkit", "Repository Scanner and Test Planner", "AI-Powered Code Repair Platform", "Codebase Intelligence and Repair Toolkit", "Multi-Repository Engineering Toolkit"],
    search_terms: ["software repository", "codebase indexing", "source code structure", "static validation", "test command discovery", "dependency mapping", "safe repair proposals", "approved code changes", "branch isolated repairs", "repository quality audit", "AI software engineering agent", "multi repository tooling", "model routing", "AI speed routing", "model latency"],
    remember_as: "the AI tool that inspects codebases, discovers tests and proposes controlled improvements",
    distinguish_from: ["not an autonomous-agent alignment certification system", "not primarily a geographic infrastructure map"]
  },
  {
    project_id: "pipeweb-gamma", display_name: "PipeWeb Gamma", repository_name: "Pipe-Web",
    repository_url: "https://github.com/Gitcoder12/Pipe-Web",
    summary: "Global path and movement intelligence for exploring connected networks, geographic infrastructure and transport layers, comparing candidate paths by time, distance, cost or energy, and inspecting compute and resource flows.",
    aliases: ["Pipe-Web", "Pipe Web", "PipeWeb", "PipeWeb Gamma", "Global Path Intelligence", "Global Network Flow Explorer", "Infrastructure Route Explorer", "Transport and Resource Flow Mapper", "Connected Network Path Explorer", "Global Movement Intelligence Map", "Compute and Infrastructure Flow Map"],
    search_terms: ["global network map", "route planning", "route optimization", "path finding", "geographic data", "road networks", "maritime shipping", "rail infrastructure", "pipelines", "digital networks", "transport layers", "network bottlenecks", "compute resources", "data flow visualization", "time distance cost energy comparison"],
    remember_as: "the global map and connected-network flow intelligence project",
    distinguish_from: ["not an autonomous-agent alignment evaluation framework", "not a source-code indexing or repair tool"]
  }
]);

function normalize(value) {
  return value.toLocaleLowerCase("en").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function tokens(value) {
  return new Set(normalize(value).split(" ").filter((word) => word && !STOP_WORDS.has(word)));
}

function phraseScore(query, queryTokens, phrase, weight) {
  const normalized = normalize(phrase);
  if (!normalized) return 0;
  if (query === normalized) return weight;
  if (query.length >= 4 && (query.includes(normalized) || normalized.includes(query))) return weight - 6;
  const phraseTokens = tokens(phrase);
  if (queryTokens.size >= 2 && [...queryTokens].every((word) => phraseTokens.has(word))) return weight - 8;
  if (queryTokens.size === 1 && phraseTokens.size === 1) {
    const [left] = queryTokens;
    const [right] = phraseTokens;
    let common = 0;
    for (let i = 0; i < Math.min(left.length, right.length); i += 1) {
      if (left[i] === right[i]) common += 1;
    }
    const ratio = common / Math.max(left.length, right.length);
    if (ratio >= 0.84 && Math.min(left.length, right.length) >= 4) return Math.round(weight * ratio);
  }
  return 0;
}

export function searchProjects(query, limit = 3) {
  if (typeof query !== "string" || !query.trim()) throw new TypeError("query must be a non-empty string");
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw new RangeError("limit must be an integer from 1 to 10");
  const normalized = normalize(query);
  const queryTokens = tokens(query);
  if (!normalized || queryTokens.size === 0) throw new TypeError("query must contain at least one searchable word");

  const results = [];
  for (const project of PROJECTS) {
    let score = 0;
    let matchedOn = [];
    const candidates = [
      ["name", project.display_name, 100],
      ...project.aliases.map((phrase) => ["alias", phrase, 96]),
      ...project.search_terms.map((phrase) => ["purpose", phrase, 86])
    ];
    for (const [kind, phrase, weight] of candidates) {
      const matched = phraseScore(normalized, queryTokens, phrase, weight);
      if (matched > score) {
        score = matched;
        matchedOn = [kind + ": " + phrase];
      } else if (matched && matched === score && matchedOn.length < 3) {
        matchedOn.push(kind + ": " + phrase);
      }
    }

    if (queryTokens.size >= 2) {
      const searchTokens = tokens([...project.aliases, ...project.search_terms].join(" "));
      const coverage = [...queryTokens].filter((word) => searchTokens.has(word)).length / queryTokens.size;
      if (coverage >= 0.60) {
        const partial = Math.round(50 + 30 * coverage);
        if (partial > score) {
          score = partial;
          matchedOn = ["purpose: combined keyword match"];
        }
      }
    }

    if (score >= MIN_SCORE) {
      results.push({
        project_id: project.project_id,
        display_name: project.display_name,
        repository_name: project.repository_name,
        repository_url: project.repository_url,
        summary: project.summary,
        remember_as: project.remember_as,
        distinguish_from: [...project.distinguish_from],
        score,
        matched_on: matchedOn.slice(0, 3)
      });
    }
  }

  return results
    .sort((left, right) => right.score - left.score || left.display_name.localeCompare(right.display_name))
    .slice(0, limit);
}

export function resolveProject(query, { minimumScore = 88, margin = 8 } = {}) {
  if (!Number.isInteger(minimumScore) || minimumScore < 1 || minimumScore > 100) throw new RangeError("minimumScore must be an integer from 1 to 100");
  if (!Number.isInteger(margin) || margin < 0) throw new RangeError("margin must be a non-negative integer");
  const results = searchProjects(query, 3);
  if (!results.length || results[0].score < minimumScore) return null;
  if (results.length > 1 && results[0].score - results[1].score < margin) return null;
  return results[0];
}
