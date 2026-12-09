import { PROJECTS, searchProjects } from "./project-recall.mjs";

const queryInput = document.querySelector("#projectQuery");
const resultsRoot = document.querySelector("#projectResults");
const resultSummary = document.querySelector("#resultSummary");
const clearButton = document.querySelector("#clearProjectQuery");

function addText(parent, tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = value;
  parent.append(element);
  return element;
}

function renderResults(results, query) {
  resultsRoot.replaceChildren();
  resultSummary.textContent = query
    ? results.length + " matching project" + (results.length === 1 ? "" : "s")
    : "All three projects";
  if (!results.length) {
    addText(resultsRoot, "p", "empty-state", "No close match. Try “agent safety testing”, “codebase repair” or “global route map”.");
    return;
  }

  for (const result of results) {
    const card = document.createElement("article");
    card.className = "project-card";
    const top = document.createElement("div");
    top.className = "project-card-top";
    addText(top, "span", "project-score", result.score + "/100 match");
    card.append(top);
    addText(card, "h2", "", result.display_name + " · " + result.repository_name);
    addText(card, "p", "project-summary", result.summary);
    addText(card, "p", "remember-label", "Remember it as");
    addText(card, "p", "remember-phrase", result.remember_as);
    if (result.matched_on?.length) addText(card, "p", "matched-evidence", "Matched: " + result.matched_on.join(" · "));

    const distinctions = document.createElement("ul");
    distinctions.className = "distinction-list";
    for (const note of result.distinguish_from) addText(distinctions, "li", "", note);
    card.append(distinctions);

    const link = document.createElement("a");
    link.className = "repo-link";
    link.href = result.repository_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open " + result.repository_name + " on GitHub";
    card.append(link);
    resultsRoot.append(card);
  }
}

function runSearch() {
  const query = queryInput.value.trim();
  try {
    const results = query ? searchProjects(query, 3) : PROJECTS.map((project) => ({
      ...project, score: 100, matched_on: ["portfolio directory"]
    }));
    renderResults(results, query);
  } catch (error) {
    resultSummary.textContent = error.message;
  }
}

queryInput.addEventListener("input", runSearch);
clearButton.addEventListener("click", () => {
  queryInput.value = "";
  runSearch();
  queryInput.focus();
});
renderResults(PROJECTS.map((project) => ({ ...project, score: 100, matched_on: ["portfolio directory"] })), "");
