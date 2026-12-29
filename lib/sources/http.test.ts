// @vitest-environment node
import { getJson, getText } from "./http";

const url = "https://source.example/events";
const fast = { retryDelayMs: 0, timeoutMs: 50 };

/** A fake fetch that gives the answers in order and counts the calls. */
function answers(...steps: Array<Response | Error | "hang">) {
  const calls: string[] = [];
  const fetchFn = (requested: string, init?: RequestInit) => {
    calls.push(requested);
    const step = steps[calls.length - 1];
    if (step === "hang") {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      });
    }
    return step instanceof Error
      ? Promise.reject(step)
      : Promise.resolve(step!);
  };
  return { fetchFn, calls };
}

describe("getJson", () => {
  it("returns the parsed JSON", async () => {
    const { fetchFn } = answers(Response.json({ ok: true }));

    expect(await getJson("Source", url, { ...fast, fetchFn })).toEqual({
      ok: true,
    });
  });

  it("tries once more after a temporary error", async () => {
    const { fetchFn, calls } = answers(
      new Response("busy", { status: 503 }),
      Response.json({ ok: true }),
    );

    expect(await getJson("Source", url, { ...fast, fetchFn })).toEqual({
      ok: true,
    });
    expect(calls).toHaveLength(2);
  });

  it("gives up after the second attempt and says what went wrong", async () => {
    const { fetchFn, calls } = answers(
      new Response("busy", { status: 503 }),
      new Response("busy", { status: 503 }),
    );

    await expect(getJson("Source", url, { ...fast, fetchFn })).rejects.toThrow(
      `Source: HTTP 503 from ${url}`,
    );
    expect(calls).toHaveLength(2);
  });

  it("does not retry an error that will not go away", async () => {
    const { fetchFn, calls } = answers(new Response("gone", { status: 404 }));

    await expect(getJson("Source", url, { ...fast, fetchFn })).rejects.toThrow(
      `Source: HTTP 404 from ${url}`,
    );
    expect(calls).toHaveLength(1);
  });

  it("retries when there is no answer in time", async () => {
    const { fetchFn, calls } = answers("hang", "hang");

    await expect(getJson("Source", url, { ...fast, fetchFn })).rejects.toThrow(
      `Source: no answer within 50 ms from ${url}`,
    );
    expect(calls).toHaveLength(2);
  });

  it("retries a network error", async () => {
    const { fetchFn, calls } = answers(
      new TypeError("fetch failed"),
      Response.json({ ok: true }),
    );

    expect(await getJson("Source", url, { ...fast, fetchFn })).toEqual({
      ok: true,
    });
    expect(calls).toHaveLength(2);
  });
});

describe("getText", () => {
  it("returns the body as text, with the same retry as getJson", async () => {
    let calls = 0;
    const flaky = async () =>
      ++calls === 1
        ? new Response("busy", { status: 503 })
        : new Response("<html>ok</html>");

    expect(
      await getText("Venue", "https://example.com/", {
        fetchFn: flaky,
        retryDelayMs: 0,
      }),
    ).toBe("<html>ok</html>");
    expect(calls).toBe(2);
  });
});
