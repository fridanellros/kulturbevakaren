// @vitest-environment node
import Anthropic from "@anthropic-ai/sdk";
import answer from "./__fixtures__/claude-interpret.json";
import { claudeFromConfig, createClaudeModel } from "./claude";
import { interpretTask, oneLinerTask } from "./tasks";

/** A client whose requests are answered with a saved response, never sent. */
function clientAnswering(body: unknown) {
  const requests: { url: string; body: Record<string, unknown> }[] = [];
  const client = new Anthropic({
    apiKey: "test-key",
    maxRetries: 0,
    fetch: async (url, init) => {
      requests.push({
        url: String(url),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });
  return { client, requests };
}

const task = interpretTask("Storband och jazz, gärna helger. Inget läskigt.");

describe("createClaudeModel", () => {
  it("sends the task's instructions, text and schema to Claude Haiku at low effort", async () => {
    const { client, requests } = clientAnswering(answer);

    await createClaudeModel(client).ask(task);

    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toContain("/v1/messages");
    expect(requests[0]?.body).toMatchObject({
      model: "claude-haiku-5-5",
      system: task.system,
      messages: [{ role: "user", content: task.prompt }],
      output_config: { effort: "low", format: { type: "json_schema" } },
    });
  });

  it("returns the checked answer and the tokens used", async () => {
    const { client } = clientAnswering(answer);

    expect(await createClaudeModel(client).ask(task)).toEqual({
      value: {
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
      },
      usage: { inputTokens: 412, outputTokens: 61 },
    });
  });

  it("refuses an answer that does not fit the schema", async () => {
    const wrong = {
      ...answer,
      content: [{ type: "text", text: '{"oneLiner": 5}' }],
    };
    const { client } = clientAnswering(wrong);

    await expect(
      createClaudeModel(client).ask(
        oneLinerTask({ title: "x", venueName: null, types: [], text: "" }),
      ),
    ).rejects.toThrow();
  });

  it("fails clearly when Claude declines", async () => {
    const { client } = clientAnswering({
      ...answer,
      content: [],
      stop_reason: "refusal",
    });

    await expect(createClaudeModel(client).ask(task)).rejects.toThrow(
      "claude-haiku-5-5 declined the task interpret",
    );
  });
});

describe("claudeFromConfig", () => {
  it("gives no model when the language model is off", () => {
    expect(
      claudeFromConfig({ enabled: false, reason: "ANTHROPIC_API_KEY missing" }),
    ).toBeNull();
  });

  it("gives Claude Haiku when there is a key", () => {
    expect(
      claudeFromConfig({ enabled: true, apiKey: "sk-ant-test" })?.name,
    ).toBe("claude-haiku-5-5");
  });
});
