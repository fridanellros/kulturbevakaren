import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Answer, LanguageModel, Task } from "./tasks";

/** Small and cheap, built for short classification and extraction. */
export const CLAUDE_MODEL = "claude-haiku-5-5";

/**
 * The tasks through Claude. The answer is constrained to the task's schema
 * (structured outputs) and checked again by the SDK. Low effort: these are
 * short, simple tasks, and thinking is billed as output.
 */
export function createClaudeModel(
  client: Anthropic,
  model = CLAUDE_MODEL,
): LanguageModel {
  return {
    name: model,
    async ask<Raw extends object, T>(task: Task<Raw, T>): Promise<Answer<T>> {
      const response = await client.messages.parse({
        model,
        max_tokens: 4000,
        system: task.system,
        messages: [{ role: "user", content: task.prompt }],
        output_config: { effort: "low", format: zodOutputFormat(task.schema) },
      });
      if (response.stop_reason === "refusal" || !response.parsed_output)
        throw new Error(`${model} declined the task ${task.name}`);
      return {
        value: task.finish(task.schema.parse(response.parsed_output)),
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        },
      };
    },
  };
}
