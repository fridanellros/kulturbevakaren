// An advisory review of the whole codebase by Gemini, posted as a GitHub
// issue (see .github/workflows/gemini-codebase-review.yml).
//
// One request, no tools: we send CLAUDE.md and every file git tracks, except
// the lock file, saved sample responses and binary files, with line numbers.
// Everything Gemini sees is public in this repo already.
//
//   GEMINI_API_KEY, GITHUB_TOKEN, REPOSITORY (owner/name)
//   DRY_RUN=1 prints the report instead of opening an issue.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  askGemini,
  bySeverity,
  findingSchema,
  github,
  instructions,
  MODEL,
  projectRules,
  settings,
} from "./gemini.mjs";

/** Generated, saved or binary: not worth reading. */
const SKIP = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)__fixtures__\//,
  /^drizzle\/meta\//,
  /\.(png|jpe?g|gif|ico|svg|webp|woff2?|ttf|pdf)$/i,
];
const MAX_ISSUE_CHARS = 60_000; // GitHub's limit is 65,536.

const { GEMINI_API_KEY, GITHUB_TOKEN, REPOSITORY } = settings([
  "GEMINI_API_KEY",
  "GITHUB_TOKEN",
  "REPOSITORY",
]);

const files = execFileSync("git", ["ls-files"], { encoding: "utf8" })
  .split("\n")
  .filter((path) => path && !SKIP.some((pattern) => pattern.test(path)));
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
const short = commit.slice(0, 7);

const numbered = (path) =>
  readFileSync(path, "utf8")
    .split("\n")
    .map((line, i) => `${i + 1}: ${line}`)
    .join("\n");

const prompt = `# CLAUDE.md

${projectRules()}

# The codebase at commit ${short} (${files.length} files)

${files.map((path) => `## ${path}\n\n\`\`\`\n${numbered(path)}\n\`\`\``).join("\n\n")}`;

const system = instructions(
  `Review the whole codebase, not one change: every file git tracks follows CLAUDE.md, except the lock file, saved sample responses and binary files. Each line starts with its line number. Look across files too: how the parts fit together, repeated code, and whether the tests cover what matters.

Each finding is about one place, given by the file's path and line number, with a short title. The summary is a short paragraph on the state of the codebase: its strengths and its most important problems.`,
);

const report = await askGemini({
  apiKey: GEMINI_API_KEY,
  system,
  prompt,
  schema: {
    type: "object",
    properties: {
      summary: { type: "string" },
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
    required: ["summary", "findings"],
  },
});

const findings = bySeverity(report.findings);
const link = (f) =>
  `[\`${f.path}:${f.line}\`](https://github.com/${REPOSITORY}/blob/${commit}/${f.path}#L${f.line})`;
let body = `${report.summary}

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
body += `\n\n---\n_Advisory review of commit ${short} by ${MODEL}. A person decides._`;
const title = `Gemini codebase review, ${new Date().toISOString().slice(0, 10)}`;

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
