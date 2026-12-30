// @vitest-environment node
import { GoogleGenAI } from "@google/genai";
import answer from "./__fixtures__/gemini-interpret.json";
import { createGeminiModel } from "./gemini";
import { interpretTask } from "./tasks";

const requests: { url: string; body: Record<string, unknown> }[] = [];

/** Answers every request with a saved response; nothing is sent. */
function answerWith(body: unknown) {
  requests.length = 0;
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    requests.push({
      url: String(url),
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const client = () => new GoogleGenAI({ apiKey: "test-key" });
const task = interpretTask("Storband och jazz, gärna helger. Inget läskigt.");

describe("createGeminiModel", () => {
  it("sends the task's instructions, text and schema to Gemini Flash-Lite", async () => {
    answerWith(answer);

    await createGeminiModel(client()).ask(task);

    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toContain("gemini-3.5-flash-lite:generateContent");
    expect(JSON.stringify(requests[0]?.body)).toContain(task.prompt);
    expect(JSON.stringify(requests[0]?.body)).toContain(
      "Avoid words so general",
    );
    expect(JSON.stringify(requests[0]?.body)).toContain("application/json");
  });

  it("returns the checked answer and the tokens used", async () => {
    answerWith(answer);

    const result = await createGeminiModel(client()).ask(task);

    expect(result.value.interests[0]?.words).toEqual([
      "storband",
      "big band",
      "jazz",
    ]);
    expect(result.usage).toEqual({ inputTokens: 398, outputTokens: 57 });
  });

  it("refuses an answer that does not fit the schema", async () => {
    answerWith({
      ...answer,
      candidates: [
        {
          ...answer.candidates[0],
          content: { role: "model", parts: [{ text: '{"interests": 5}' }] },
        },
      ],
    });

    await expect(createGeminiModel(client()).ask(task)).rejects.toThrow();
  });

  it("fails clearly when there is no answer", async () => {
    answerWith({ ...answer, candidates: [] });

    await expect(createGeminiModel(client()).ask(task)).rejects.toThrow(
      "gemini-3.5-flash-lite gave no answer to the task interpret",
    );
  });
});
