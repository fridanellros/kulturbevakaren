/**
 * Compares Claude and Gemini on our two language model tasks (roadmap step
 * 14a), on a sample of stored events and made-up free texts, and writes the
 * answers side by side to a Markdown file for a person to judge.
 *
 *   npm run compare:models -- <output.md>
 *
 * Costs a few cents per provider. Calls each provider one request at a time.
 * A dev tool: the app does not use it.
 */
import { writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { and, asc, eq, gt, ne, sql } from "drizzle-orm";
import { createDb } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import { createClaudeModel } from "@/lib/llm/claude";
import { createGeminiModel } from "@/lib/llm/gemini";
import {
  interpretTask,
  type LanguageModel,
  oneLinerTask,
  type Task,
} from "@/lib/llm/tasks";

// Made up for the comparison: no one's real interests.
const FREE_TEXTS = [
  "Storband och jazz, gärna helger. Inget läskigt.",
  "Teater för barn 8–12 år, gärna med akrobatik eller musik. Helst på helger.",
  "Klassisk musik och opera, gärna matinéer.",
  "Standup och improvisationsteater, gärna på engelska",
  "Samtida dans och performance, men inte klassisk balett",
];

/** US dollars per million tokens, input and output (from the price pages, 2026-12-30). */
const PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5],
  "gemini-3.5-flash-lite": [0.3, 2.5],
};

const output = process.argv[2];
if (!output) throw new Error("Usage: npm run compare:models -- <output.md>");
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is missing");

const models: LanguageModel[] = [];
if (process.env.ANTHROPIC_API_KEY)
  models.push(createClaudeModel(new Anthropic()));
if (process.env.GEMINI_API_KEY)
  models.push(
    createGeminiModel(new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })),
  );
if (models.length === 0) throw new Error("No API key in .env");

const { db, pool } = createDb(databaseUrl);
const pick = (where: ReturnType<typeof and>, limit: number) =>
  db
    .select({
      title: events.title,
      source: events.source,
      venueName: events.venueName,
      types: events.types,
      description: events.description,
    })
    .from(events)
    .where(where)
    .orderBy(asc(sql`md5(${events.externalId})`))
    .limit(limit);
const sample = [
  ...(await pick(
    and(
      eq(events.source, "visit-stockholm"),
      gt(sql`length(${events.description})`, 120),
    ),
    20,
  )),
  ...(await pick(and(ne(events.source, "visit-stockholm")), 10)),
];
await pool.end();

interface Run<T> {
  value?: T;
  error?: string;
  ms: number;
}
const totals = new Map(
  models.map((m) => [
    m.name,
    { inputTokens: 0, outputTokens: 0, ms: 0, errors: 0 },
  ]),
);

async function run<Raw extends object, T>(
  model: LanguageModel,
  task: Task<Raw, T>,
): Promise<Run<T>> {
  const started = Date.now();
  const total = totals.get(model.name)!;
  try {
    const { value, usage } = await model.ask(task);
    total.inputTokens += usage.inputTokens;
    total.outputTokens += usage.outputTokens;
    return { value, ms: Date.now() - started };
  } catch (error) {
    total.errors += 1;
    return {
      error: error instanceof Error ? error.message : String(error),
      ms: Date.now() - started,
    };
  } finally {
    total.ms += Date.now() - started;
  }
}

const cell = (text: string) =>
  text.replaceAll("|", "\\|").replaceAll("\n", " ");
const lines: string[] = [
  "# Claude or Gemini: our two tasks side by side",
  "",
  `Models: ${models.map((m) => m.name).join(", ")}. Run ${new Date().toISOString()}.`,
  "",
  "## 1. Reading the free text",
  "",
];

for (const freeText of FREE_TEXTS) {
  lines.push(
    `### "${freeText}"`,
    "",
    "| Model | Interests (types: words) | Avoids | Age | When |",
    "|---|---|---|---|---|",
  );
  for (const model of models) {
    const result = await run(model, interpretTask(freeText));
    const v = result.value;
    lines.push(
      v
        ? `| ${model.name} | ${cell(v.interests.map((i) => `**${i.label}** (${i.types.join(", ")}: ${i.words.join(", ") || "alla"})`).join("<br>"))} | ${cell(v.avoid.join(", "))} | ${cell(v.age)} | ${cell(v.when)} |`
        : `| ${model.name} | Error: ${cell(result.error ?? "")} | | | |`,
    );
  }
  lines.push("");
}

lines.push(
  "## 2. One-liners",
  "",
  "Empty means the model found too little to say. Venue events (not Visit Stockholm) only have facts here, so empty is the right answer for most of them.",
  "",
);
for (const event of sample) {
  lines.push(
    `### ${event.title}`,
    "",
    `${event.source}, ${event.venueName ?? "okänd scen"}. Text given: ${event.description.length} characters.`,
    "",
  );
  for (const model of models) {
    const result = await run(
      model,
      oneLinerTask({
        title: event.title,
        venueName: event.venueName,
        types: event.types,
        text: event.description,
      }),
    );
    lines.push(
      `- **${model.name}:** ${result.error ? `Error: ${result.error}` : (result.value ?? "_(empty)_")}`,
    );
  }
  lines.push("");
}

lines.push(
  "## Tokens, cost and time",
  "",
  "| Model | Input tokens | Output tokens | Cost (USD) | Total time | Errors |",
  "|---|---|---|---|---|---|",
);
for (const [name, t] of totals) {
  const [inPrice, outPrice] = PRICES[name] ?? [0, 0];
  const cost = (t.inputTokens * inPrice + t.outputTokens * outPrice) / 1e6;
  lines.push(
    `| ${name} | ${t.inputTokens} | ${t.outputTokens} | ${cost.toFixed(4)} | ${(t.ms / 1000).toFixed(1)} s | ${t.errors} |`,
  );
}

writeFileSync(output, `${lines.join("\n")}\n`);
console.log(`Wrote ${output}`);
for (const [name, t] of totals) console.log(name, t);
