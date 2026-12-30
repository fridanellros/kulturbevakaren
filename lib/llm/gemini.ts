import type { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { Answer, LanguageModel, Task } from "./tasks";

/** Google's newest small model for short, high-volume tasks. */
export const GEMINI_MODEL = "gemini-3.5-flash-lite";

/**
 * The tasks through Gemini. The answer is asked for as JSON in the task's
 * schema and checked here. Use a key from a project with billing: only the
 * paid tier keeps prompts out of Google's product improvement.
 */
export function createGeminiModel(
  client: GoogleGenAI,
  model = GEMINI_MODEL,
): LanguageModel {
  return {
    name: model,
    async ask<Raw extends object, T>(task: Task<Raw, T>): Promise<Answer<T>> {
      const response = await client.models.generateContent({
        model,
        contents: task.prompt,
        config: {
          systemInstruction: task.system,
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(task.schema),
        },
      });
      const text = response.text;
      if (!text)
        throw new Error(`${model} gave no answer to the task ${task.name}`);
      return {
        value: task.finish(task.schema.parse(JSON.parse(text))),
        usage: {
          inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens:
            (response.usageMetadata?.candidatesTokenCount ?? 0) +
            (response.usageMetadata?.thoughtsTokenCount ?? 0),
        },
      };
    },
  };
}
