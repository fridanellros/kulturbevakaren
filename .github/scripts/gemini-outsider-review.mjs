// An advisory review of the codebase by Gemini as a developer new to the
// project, posted as a GitHub issue (see .github/workflows/gemini-outsider-review*.yml).
//
// Unlike the codebase review, it is not given the project's own decisions:
// no CLAUDE.md, no review instructions, no review machinery, no pull request
// texts. With WITH_README=1 it also reads README.md and deploy/README.md, as
// a newcomer would; without it, no Markdown at all.
//
// One request, no tools, every file with line numbers. Everything Gemini
// sees is public in this repo already.
//
//   GEMINI_API_KEY, GITHUB_TOKEN, REPOSITORY (owner/name), WITH_README (1 or 0)
//   DRY_RUN=1 prints the report instead of opening an issue.
//   FILES_ONLY=1 lists the files it would send and asks nothing.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  askGemini,
  bySeverity,
  findingSchema,
  github,
  MODEL,
  settings,
} from "./gemini.mjs";

const withReadme = process.env.WITH_README === "1";

/** The project's own decisions and the review machinery: an outsider has neither. */
const HIDDEN = [
  /^CLAUDE\.md$/,
  /^\.github\/gemini\//,
  /^\.github\/scripts\/gemini/,
  /^\.github\/workflows\/gemini-/,
];
/** Generated, saved or binary: not worth reading. */
const SKIP = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)__fixtures__\//,
  /^drizzle\/meta\//,
  /\.(png|jpe?g|gif|ico|svg|webp|woff2?|ttf|pdf)$/i,
];
/** The READMEs a newcomer reads first; all other Markdown is left out. */
const READMES = ["README.md", "deploy/README.md"];
const MAX_ISSUE_CHARS = 60_000; // GitHub's limit is 65,536.

const files = execFileSync("git", ["ls-files"], { encoding: "utf8" })
  .split("\n")
  .filter(
    (path) =>
      path &&
      ![...HIDDEN, ...SKIP].some((pattern) => pattern.test(path)) &&
      (!path.endsWith(".md") || (withReadme && READMES.includes(path))),
  );

if (process.env.FILES_ONLY) {
  console.log(files.join("\n"));
  process.exit(0);
}

const { GEMINI_API_KEY, GITHUB_TOKEN, REPOSITORY } = settings([
  "GEMINI_API_KEY",
  "GITHUB_TOKEN",
  "REPOSITORY",
]);
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const short = commit.slice(0, 7);

const numbered = (path) =>
  readFileSync(path, "utf8")
    .split("\n")
    .map((line, i) => `${i + 1}: ${line}`)
    .join("\n");

const prompt = `# The repository at commit ${short} (${files.length} files)

${files.map((path) => `## ${path}\n\n\`\`\`\n${numbered(path)}\n\`\`\``).join("\n\n")}`;

const system = `${readFileSync(".github/gemini/outsider-instructions.md", "utf8")}

## This task

Review the whole repository: every file git tracks, except the lock file, saved sample responses, binary files${withReadme ? "" : " and Markdown documents"}. Each line starts with its line number. Look across files too: how the parts fit together.

Each finding is about one place, given by the file's path and line number, with a short title. The summary is a short paragraph: your overall impression as a newcomer. "Hard for a newcomer" lists, in a few short points, what you would have to ask someone about.

Today is ${new Date().toISOString().slice(0, 10)}.`;

const report = await askGemini({
  apiKey: GEMINI_API_KEY,
  system,
  prompt,
  schema: {
    type: "object",
    properties: {
      summary: { type: "string" },
      hardForNewcomer: { type: "array", items: { type: "string" } },
      findings: {
        type: "array",
        items: {
          ...findingSchema,
          properties: {
            ...findingSchema.properties,
            title: { type: "string" },
          },
          required: [...findingSchema.required, "title"],
        },
      },
    },
    required: ["summary", "hardForNewcomer", "findings"],
  },
});

const findings = bySeverity(report.findings);
const link = (f) =>
  `[\`${f.path}:${f.line}\`](https://github.com/${REPOSITORY}/blob/${commit}/${f.path}#L${f.line})`;
const variant = withReadme ? "with README" : "blind, without README";
let body = `${report.summary}

## Hard for a newcomer

${report.hardForNewcomer.length ? report.hardForNewcomer.map((point) => `- ${point}`).join("\n") : "Nothing."}

## Findings

${
  findings.length
    ? findings
        .map((f) => `### ${f.severity} ${f.title}\n\n${link(f)}\n\n${f.body}`)
        .join("\n\n")
    : "None."
}`;
if (body.length > MAX_ISSUE_CHARS)
  body = `${body.slice(0, MAX_ISSUE_CHARS)}\n\n_(Cut off: the report was too long for an issue.)_`;
body += `\n\n---\n_Advisory outsider review (${variant}) of commit ${short} by ${MODEL}: it was not given CLAUDE.md or the project's decisions. A person decides._`;
const title = `Gemini outsider review (${variant}), ${new Date().toISOString().slice(0, 10)}`;

if (process.env.DRY_RUN) {
  console.log(`# ${title}\n\n${body}`);
  process.exit(0);
}

const issue = await (
  await github(GITHUB_TOKEN, REPOSITORY)("/issues", {
    method: "POST",
    body: JSON.stringify({ title, body }),
  })
).json();
console.log(`Opened ${issue.html_url}`);
