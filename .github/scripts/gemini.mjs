// What both Gemini reviews share: the instructions, Gemini itself and
// GitHub's API. Plain Node, no dependencies.

import { readFileSync } from "node:fs";

export const MODEL = "gemini-3.8-flash";
export const SEVERITIES = ["🔴", "🟠", "🟡", "🟢"];

/** The required settings, or a clear error naming the missing ones. */
export function settings(names) {
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Missing: ${missing.join(", ")}`);
  return Object.fromEntries(names.map((name) => [name, process.env[name]]));
}

/** The editable instructions, CLAUDE.md, and today's date. */
export function instructions(task) {
  const today = new Date().toISOString().slice(0, 10);
  return `${readFileSync(".github/gemini/review-instructions.md", "utf8")}

## This task

${task}

Today is ${today}.`;
}

export const projectRules = () => readFileSync("CLAUDE.md", "utf8");

/** A GitHub API client for one repository. */
export function github(token, repository) {
  return async (path, init = {}) => {
    const response = await fetch(
      `https://api.github.com/repos/${repository}${path}`,
      {
        ...init,
        headers: {
          authorization: `Bearer ${token}`,
          "x-github-api-version": "2022-11-28",
          ...(init.body ? { "content-type": "application/json" } : {}),
          ...init.headers,
        },
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!response.ok && !init.allowFailure)
      throw new Error(
        `GitHub answered ${response.status} to ${path}: ${(await response.text()).slice(0, 500)}`,
      );
    return response;
  };
}

/**
 * One request to Gemini, answered as JSON in the given schema. Retries when
 * Gemini is busy (503) or briefly rate limited (429).
 *
 * The answer is streamed (server-sent events): Node's fetch gives up when no
 * response headers come within 300 s, and a long review can think for
 * longer than that before it answers. Streamed, the headers come at once and
 * the thought summaries keep the connection busy until the answer.
 */
export async function askGemini({ apiKey, system, prompt, schema }) {
  console.log(`${MODEL}: asking with ${prompt.length} characters`);
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: schema,
            thinkingConfig: { includeThoughts: true },
          },
        }),
        signal: AbortSignal.timeout(900_000),
      },
    );
    if (response.ok) {
      const started = Date.now();
      const chunks = await readEvents(response);
      // Reasoning parts (thought: true) are not part of the answer.
      const text = chunks
        .flatMap((chunk) => chunk.candidates?.[0]?.content?.parts ?? [])
        .filter((part) => !part.thought)
        .map((part) => part.text ?? "")
        .join("");
      const last = chunks.at(-1) ?? {};
      if (!text)
        throw new Error(`${MODEL} gave no answer: ${JSON.stringify(last)}`);
      const usage = last.usageMetadata ?? {};
      console.log(
        `${MODEL}: ${usage.promptTokenCount} input and ${(usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0)} output tokens, streamed in ${Math.round((Date.now() - started) / 1000)} s`,
      );
      return JSON.parse(text);
    }
    const error = (await response.text()).slice(0, 500);
    if (![429, 503].includes(response.status) || attempt >= 6)
      throw new Error(`${MODEL} answered ${response.status}: ${error}`);
    const wait = 15 * 2 ** (attempt - 1);
    console.log(`${MODEL} answered ${response.status}; retrying in ${wait} s`);
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  }
}

/** The JSON of each server-sent event ("data: {...}") in a response. */
async function readEvents(response) {
  const text = await response.text();
  return text
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => JSON.parse(line.slice(5)));
}

/** A finding: severity, file, line and text. */
export const findingSchema = {
  type: "object",
  properties: {
    severity: { type: "string", enum: SEVERITIES },
    path: { type: "string" },
    line: { type: "integer" },
    body: { type: "string" },
  },
  required: ["severity", "path", "line", "body"],
};

/** Most severe first; anything without a known severity is dropped. */
export const bySeverity = (findings) =>
  findings
    .filter((f) => SEVERITIES.includes(f.severity))
    .sort(
      (a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity),
    );
