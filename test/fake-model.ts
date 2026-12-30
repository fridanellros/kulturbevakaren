import type { LanguageModel } from "@/lib/llm/tasks";

/**
 * A language model for tests: answers every task with `raw` (checked against
 * the task's schema, as the real ones do), or fails with `error`. Records the
 * prompts it was sent. No test calls a real model.
 */
export function fakeModel(raw: object | Error) {
  const prompts: string[] = [];
  const model: LanguageModel = {
    name: "fake-model",
    async ask(task) {
      prompts.push(task.prompt);
      if (raw instanceof Error) throw raw;
      return {
        value: task.finish(task.schema.parse(raw)),
        usage: { inputTokens: 1, outputTokens: 1 },
      };
    },
  };
  return { model, prompts };
}

/** What the model might answer for "Storband och jazz, gärna helger. Inget läskigt." */
export const JAZZ_ANSWER = {
  interests: [
    {
      label: "storband och jazz",
      types: ["concert"],
      words: ["storband", "big band", "jazz"],
    },
  ],
  avoid: ["skräck"],
  age: "",
  when: "helger",
};
