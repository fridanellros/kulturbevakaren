// An advisory review of a pull request by Gemini, posted as one GitHub
// review (see .github/workflows/gemini-review.yml).
//
// One request, no tools: we send the pull request's description, its diff
// and CLAUDE.md, and Gemini answers in a fixed JSON shape that we post.
// Everything Gemini sees is public in this repo already.
//
//   GEMINI_API_KEY, GITHUB_TOKEN, REPOSITORY (owner/name), PULL_REQUEST
//   DRY_RUN=1 prints the review instead of posting it.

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

const MAX_DIFF_CHARS = 300_000;

const { GEMINI_API_KEY, GITHUB_TOKEN, REPOSITORY, PULL_REQUEST } = settings([
  "GEMINI_API_KEY",
  "GITHUB_TOKEN",
  "REPOSITORY",
  "PULL_REQUEST",
]);
const api = github(GITHUB_TOKEN, REPOSITORY);

const pr = await (await api(`/pulls/${PULL_REQUEST}`)).json();
let diff = await (
  await api(`/pulls/${PULL_REQUEST}`, {
    headers: { accept: "application/vnd.github.diff" },
  })
).text();
const truncated = diff.length > MAX_DIFF_CHARS;
if (truncated) diff = diff.slice(0, MAX_DIFF_CHARS);

const system = instructions(
  `Review one pull request: its title, description and diff follow CLAUDE.md. Comment on what the pull request changes. Each comment is about one line that the diff adds, given by the file's path and the line number in the new version of the file. If the change touches code next to an existing problem, you may mention that problem in the summary.

The summary is two or three sentences on what the change does and how well.`,
);

const prompt = `# CLAUDE.md

${projectRules()}

# Pull request #${pr.number}: ${pr.title}

${pr.body ?? "(no description)"}

# Diff${truncated ? ` (cut off after ${MAX_DIFF_CHARS} characters)` : ""}

\`\`\`diff
${diff}
\`\`\``;

const review = await askGemini({
  apiKey: GEMINI_API_KEY,
  system,
  prompt,
  schema: {
    type: "object",
    properties: {
      summary: { type: "string" },
      comments: { type: "array", items: findingSchema },
    },
    required: ["summary", "comments"],
  },
});
const comments = bySeverity(review.comments);
const list = comments.length
  ? comments.map((c) => `- ${c.severity} \`${c.path}:${c.line}\``).join("\n")
  : "No comments.";
const footer = `\n\n---\n_Advisory review by ${MODEL}. A person decides._`;
const body = (withList) =>
  `## Gemini's review\n\n${review.summary}\n\n${withList}${footer}`;

if (process.env.DRY_RUN) {
  console.log(body(list));
  for (const c of comments)
    console.log(`\n--- ${c.path}:${c.line}\n${c.severity} ${c.body}`);
  process.exit(0);
}

const post = (payload, allowFailure = false) =>
  api(`/pulls/${PULL_REQUEST}/reviews`, {
    method: "POST",
    allowFailure,
    body: JSON.stringify({
      commit_id: pr.head.sha,
      event: "COMMENT",
      ...payload,
    }),
  });

// Comments on the lines they are about. GitHub refuses the whole review if
// one line is not in the diff; then the comments go in the review's body.
const inline = await post(
  {
    body: body(list),
    comments: comments.map((c) => ({
      path: c.path,
      line: c.line,
      side: "RIGHT",
      body: `${c.severity} ${c.body}`,
    })),
  },
  true,
);
if (inline.ok) {
  console.log("Posted the review with comments on the lines.");
} else {
  console.log(
    `GitHub refused the line comments (${inline.status}); posting them in the review instead.`,
  );
  const all = comments
    .map((c) => `### ${c.severity} \`${c.path}:${c.line}\`\n\n${c.body}`)
    .join("\n\n");
  await post({ body: body(all || "No comments.") });
  console.log("Posted the review.");
}
