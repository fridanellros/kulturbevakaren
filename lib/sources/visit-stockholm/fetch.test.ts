// @vitest-environment node
import exhibitions from "./__fixtures__/exhibitions.json";
import musicPage1 from "./__fixtures__/music-page-1.json";
import musicPage2 from "./__fixtures__/music-page-2.json";
import operaMusicals from "./__fixtures__/opera-musicals.json";
import theatre from "./__fixtures__/theatre.json";
import type { SearchCriteria } from "@/lib/events/criteria";
import { EVENT_TYPES, type EventType } from "@/lib/events/types";
import { fetchAllEvents } from "./fetch";

const interestedIn = (...types: EventType[]): SearchCriteria => ({
  follows: [],
  interests: [{ label: "test", types, words: [] }],
  from: "2026-12-01",
});
const everything = interestedIn(...EVENT_TYPES);

const BASE = "https://api.visitstockholm.com/api/public-v1/events/";
const emptyPage = { next: null, results: [] };

const responses: Record<string, unknown> = {
  [`${BASE}?subcategory=theatre&page=1`]: theatre,
  [`${BASE}?subcategory=dance&page=1`]: emptyPage,
  [`${BASE}?subcategory=opera-musicals&page=1`]: operaMusicals,
  [`${BASE}?subcategory=film&page=1`]: emptyPage,
  [`${BASE}?subcategory=stand-up-spoken-word&page=1`]: emptyPage,
  [`${BASE}?categories=exhibitions&page=1`]: exhibitions,
  [`${BASE}?categories=music&page=1`]: musicPage1,
  [`${BASE}?categories=music&page=2`]: musicPage2,
};

/** Serves the sample responses, and fails on any URL we did not expect. */
async function fakeFetch(url: string): Promise<Response> {
  if (!(url in responses)) throw new Error(`Unexpected URL: ${url}`);
  return Response.json(responses[url]);
}

describe("fetchAllEvents", () => {
  it("only asks the queries for the wanted types", async () => {
    const asked: string[] = [];
    const recording = (url: string) => {
      asked.push(url);
      return fakeFetch(url);
    };

    await fetchAllEvents(interestedIn("theatre", "musical"), recording);

    expect(asked).toEqual([
      `${BASE}?subcategory=theatre&page=1`,
      `${BASE}?subcategory=opera-musicals&page=1`,
    ]);
  });

  it("asks every query when names are followed, since they can be of any type", async () => {
    const asked: string[] = [];
    const recording = (url: string) => {
      asked.push(url);
      return fakeFetch(url);
    };

    await fetchAllEvents(
      { ...interestedIn("theatre"), follows: ["Cirkus Cirkör"] },
      recording,
    );

    expect(asked).toHaveLength(Object.keys(responses).length);
  });

  it("fetches every query and follows the pages", async () => {
    const events = await fetchAllEvents(everything, fakeFetch);

    expect(events.map((e) => e.title)).toContain(
      "Nyårsgala på Folkoperan 2026",
    );
  });

  it("returns each event once, with the types from every query that found it", async () => {
    const events = await fetchAllEvents(everything, fakeFetch);

    // 8 results in the samples, one of them found by both theatre and music.
    expect(events).toHaveLength(7);
    const mammaMia = events.find(
      (e) => e.externalId === "491c390e-a691-4dd4-99d6-c9d9147427c7",
    );
    expect(mammaMia?.types).toEqual(["theatre", "concert"]);
  });

  it("gives opera and musical to the opera-musicals subcategory", async () => {
    const events = await fetchAllEvents(everything, fakeFetch);

    const falstaff = events.find((e) => e.title === "Falstaff");
    expect(falstaff?.types).toEqual(["opera", "musical"]);
  });

  it("throws when the API answers with an error status", async () => {
    const failingFetch = async () => new Response("down", { status: 503 });

    await expect(
      fetchAllEvents(everything, failingFetch, { retryDelayMs: 0 }),
    ).rejects.toThrow(
      `Visit Stockholm: HTTP 503 from ${BASE}?subcategory=theatre&page=1`,
    );
  });
});

describe("fetchAllEvents with a source that never answers", () => {
  it("gives up after the timeout with a clear error", async () => {
    // Like a server that accepts the connection but never answers.
    const hangingFetch = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      });

    await expect(
      fetchAllEvents(everything, hangingFetch, {
        timeoutMs: 50,
        retryDelayMs: 0,
      }),
    ).rejects.toThrow(
      `Visit Stockholm: no answer within 50 ms from ${BASE}?subcategory=theatre&page=1`,
    );
  });
});
