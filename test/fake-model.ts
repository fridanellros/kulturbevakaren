import type { LanguageModel } from "@/lib/llm/tasks";

/**
 * A language model for tests: answers every task with `raw` (checked against
 * the task's schema, as the real ones do), or fails when it is an Error. `raw`
 * may be a function of the prompt, to answer each task differently. Records
 * the prompts it was sent. No test calls a real model.
 */
export function fakeModel(
  raw: object | Error | ((prompt: string) => object | Error),
) {
  const prompts: string[] = [];
  const model: LanguageModel = {
    name: "fake-model",
    async ask(task) {
      prompts.push(task.prompt);
      const answer = typeof raw === "function" ? raw(task.prompt) : raw;
      if (answer instanceof Error) throw answer;
      return {
        value: task.finish(task.schema.parse(answer)),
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
  skipTypes: [],
  age: "",
  when: "helger",
};
