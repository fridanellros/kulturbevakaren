// @vitest-environment node
import { eq } from "drizzle-orm";
import { PERSON_TEMPLATE } from "@/lib/events/default-profile";
import {
  events,
  fetchRuns,
  people,
  personEvents,
  users,
} from "@/lib/db/schema";
import { createPerson } from "@/lib/people/people";
import { upsertEvents } from "@/lib/events/store";
import {
  criteriaFingerprint,
  type SearchCriteria,
} from "@/lib/events/criteria";
import type { CulturalEvent } from "@/lib/events/types";
import type { ResolvedSource, SourceContext } from "@/lib/sources/registry";
import { setupTestDb } from "@/test/db";
import { makeEvent } from "@/test/factories";
import { fakeModel } from "@/test/fake-model";
import { setSwitchedOff } from "@/lib/sources/account-sources";
import { runFetchJob } from "./fetch-job";

const db = setupTestDb();

// The sample events are plays; this profile wants every one of them.
const anyTheatre: SearchCriteria = {
  follows: [],
  interests: [{ label: "teater", types: ["theatre"], words: [] }],
  from: "2027-01-04",
};

// 04:00 in Stockholm on 2027-01-04.
const now = () => new Date("2027-01-04T03:00:00Z");

function source(
  id: string,
  fetchEvents: (
    criteria: SearchCriteria,
    since: Date | null,
    context?: SourceContext,
  ) => Promise<CulturalEvent[]>,
): ResolvedSource {
  return { id, name: `Source ${id}`, status: "enabled", fetchEvents };
}

const working = (id: string, ...externalIds: string[]) =>
  source(id, async () =>
    externalIds.map((externalId) => makeEvent({ source: id, externalId })),
  );

const broken = (id: string, message: string) =>
  source(id, async () => {
    throw new Error(message);
  });

async function storeEndedEvent() {
  await upsertEvents(
    db,
    [makeEvent({ externalId: "ended", endDate: "2027-01-03" })],
    new Date("2027-01-01T03:00:00Z"),
  );
}

async function storedIds() {
  const rows = await db.select({ externalId: events.externalId }).from(events);
  return rows.map((row) => row.externalId).sort();
}

describe("runFetchJob", () => {
  it("gives the criteria to the sources and stores only the events that match", async () => {
    const criteria = anyTheatre;
    let asked: SearchCriteria | undefined;
    const mixed = source("mixed", async (given) => {
      asked = given;
      return [
        makeEvent({ externalId: "play", types: ["theatre"] }),
        makeEvent({ externalId: "gig", types: ["concert"] }),
      ];
    });

    const result = await runFetchJob(db, { sources: [mixed], criteria, now });

    expect(asked).toEqual(criteria);
    expect(await storedIds()).toEqual(["play"]);
    expect(result).toMatchObject({ inserted: 1 });
  });

  it("puts a local source's events in its region, unless they give their own", async () => {
    const local: ResolvedSource = {
      id: "local",
      name: "Source local",
      status: "enabled",
      fetchEvents: async () => [
        makeEvent({ source: "local", externalId: "here", types: ["theatre"] }),
        makeEvent({
          source: "local",
          externalId: "away",
          types: ["theatre"],
          region: "sverige",
        }),
        makeEvent({
          source: "local",
          externalId: "unknown",
          types: ["theatre"],
          region: null,
        }),
      ],
      region: "stockholm",
    };

    await runFetchJob(db, { sources: [local], criteria: anyTheatre, now });

    const rows = await db
      .select({ externalId: events.externalId, region: events.region })
      .from(events)
      .orderBy(events.externalId);
    expect(rows).toEqual([
      { externalId: "away", region: "sverige" },
      { externalId: "here", region: "stockholm" },
      { externalId: "unknown", region: "stockholm" },
    ]);
  });

  it("uses the default profile when no criteria are given", async () => {
    await runFetchJob(db, {
      sources: [
        source("any", async () => [
          makeEvent({
            externalId: "landgren",
            title: "Nils Landgren Funk Unit",
            types: ["concert"],
          }),
          makeEvent({
            externalId: "play",
            title: "Hamlet",
            types: ["theatre"],
          }),
        ]),
      ],
      now,
    });

    expect(await storedIds()).toEqual(["landgren"]);
  });

  async function addPerson(follows: string[]) {
    await db
      .insert(users)
      .values({ id: "u1", name: "Anna", email: "anna@example.com" });
    const id = await createPerson(
      db,
      "u1",
      { name: "Liv", giftDate: null, ...PERSON_TEMPLATE },
      now(),
    );
    await db.update(people).set({ follows }).where(eq(people.id, id));
    return id;
  }

  const landgrenAndHamlet = () =>
    source("any", async () => [
      makeEvent({
        externalId: "landgren",
        title: "Nils Landgren Funk Unit",
        types: ["concert"],
      }),
      makeEvent({ externalId: "play", title: "Hamlet", types: ["theatre"] }),
    ]);

  it("searches for what the people want once there are people", async () => {
    await addPerson(["Hamlet"]);

    await runFetchJob(db, { sources: [landgrenAndHamlet()], now });

    expect(await storedIds()).toEqual(["play"]);
  });

  it("stores each person's matches, with the reasons, after the run", async () => {
    const personId = await addPerson(["Nils Landgren"]);

    await runFetchJob(db, { sources: [landgrenAndHamlet()], now });

    expect(
      await db
        .select({
          personId: personEvents.personId,
          reasons: personEvents.reasons,
        })
        .from(personEvents),
    ).toEqual([
      { personId, reasons: [{ kind: "follows", label: "Nils Landgren" }] },
    ]);
  });

  it("removes a source's stored events that it no longer returns as matches", async () => {
    await upsertEvents(
      db,
      [
        makeEvent({ source: "one", externalId: "kept" }),
        makeEvent({ source: "one", externalId: "gone" }),
        makeEvent({ source: "other", externalId: "other" }),
      ],
      new Date("2027-01-01T03:00:00Z"),
    );

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [
        source("one", async () => [
          makeEvent({ source: "one", externalId: "kept" }),
          makeEvent({ source: "one", externalId: "gig", types: ["concert"] }),
        ]),
        source("other", async () => [
          makeEvent({ source: "other", externalId: "other" }),
        ]),
      ],
      now,
    });

    expect(await storedIds()).toEqual(["kept", "other"]);
    expect(result).toMatchObject({ deleted: 1 });
  });

  it("counts every removed event when sources finish at the same time", async () => {
    await upsertEvents(
      db,
      ["a", "b", "c", "d"].map((id) =>
        makeEvent({ source: id, externalId: `gone-${id}` }),
      ),
      new Date("2027-01-01T03:00:00Z"),
    );
    // Every source answers at the same moment, so their deletions overlap.
    let release: () => void = () => {};
    const together = new Promise<void>((resolve) => {
      release = resolve;
    });
    const waiting = (id: string) =>
      source(id, async () => {
        await together;
        return [];
      });
    setTimeout(() => release(), 20);

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: ["a", "b", "c", "d"].map(waiting),
      now,
      parallel: 4,
    });

    expect(await storedIds()).toEqual([]);
    expect(result).toMatchObject({ deleted: 4 });
  });

  it("keeps the stored events of a source that failed", async () => {
    await upsertEvents(
      db,
      [makeEvent({ source: "down", externalId: "earlier" })],
      new Date("2027-01-01T03:00:00Z"),
    );

    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [broken("down", "no answer"), working("up", "a")],
      now,
    });

    expect(await storedIds()).toEqual(["a", "earlier"]);
  });

  it("stores events from every source, deletes ended ones and records the run", async () => {
    await storeEndedEvent();

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [working("one", "a", "b"), working("two", "c")],
      now,
    });

    expect(result).toEqual({
      status: "succeeded",
      inserted: 3,
      updated: 0,
      deleted: 1,
      sources: [
        {
          id: "one",
          status: "succeeded",
          inserted: 2,
          updated: 0,
          mode: "full",
          fingerprint: criteriaFingerprint(anyTheatre),
        },
        {
          id: "two",
          status: "succeeded",
          inserted: 1,
          updated: 0,
          mode: "full",
          fingerprint: criteriaFingerprint(anyTheatre),
        },
      ],
    });
    expect(await storedIds()).toEqual(["a", "b", "c"]);
    expect(await db.select().from(fetchRuns)).toEqual([
      expect.objectContaining({
        status: "succeeded",
        startedAt: now(),
        finishedAt: now(),
        inserted: 3,
        updated: 0,
        deleted: 1,
        error: null,
        sources: result.status === "skipped" ? null : result.sources,
      }),
    ]);
  });

  it("records each source as it finishes, so the run can be followed", async () => {
    const seen: unknown[] = [];
    const watching = (id: string) =>
      source(id, async () => {
        const [row] = await db.select().from(fetchRuns);
        seen.push(row?.sources?.map((result) => result.status));
        return [];
      });

    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [watching("one"), watching("two"), watching("three")],
      now,
      parallel: 1,
    });

    expect(seen).toEqual([
      ["waiting", "waiting", "waiting"],
      ["succeeded", "waiting", "waiting"],
      ["succeeded", "succeeded", "waiting"],
    ]);
  });

  it("reads a few sources at a time, and keeps them in order in the run", async () => {
    let going = 0;
    let most = 0;
    const slow = (id: string) =>
      source(id, async () => {
        going++;
        most = Math.max(most, going);
        await new Promise((resolve) => setTimeout(resolve, 20));
        going--;
        return [makeEvent({ source: id, externalId: id })];
      });

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: ["a", "b", "c", "d", "e"].map(slow),
      now,
      parallel: 2,
    });

    expect(most).toBe(2);
    expect(
      result.status === "skipped" ? [] : result.sources.map((s) => s.id),
    ).toEqual(["a", "b", "c", "d", "e"]);
    expect(await storedIds()).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("keeps going when one source fails, and records it as partial", async () => {
    await storeEndedEvent();

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [broken("down", "Down: HTTP 503"), working("up", "a")],
      now,
    });

    expect(result).toMatchObject({
      status: "partial",
      inserted: 1,
      deleted: 1,
      sources: [
        { id: "down", status: "failed", error: "Down: HTTP 503" },
        { id: "up", status: "succeeded", inserted: 1, updated: 0 },
      ],
    });
    expect(await storedIds()).toEqual(["a"]);
    expect(await db.select().from(fetchRuns)).toEqual([
      expect.objectContaining({ status: "partial", error: "Down: HTTP 503" }),
    ]);
  });

  it("records a failed run when every source fails, but still ages events", async () => {
    await storeEndedEvent();

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [broken("down", "Down: HTTP 503")],
      now,
    });

    expect(result).toMatchObject({ status: "failed", inserted: 0, deleted: 1 });
    expect(await db.select().from(fetchRuns)).toEqual([
      expect.objectContaining({ status: "failed", error: "Down: HTTP 503" }),
    ]);
  });

  it("does not read a source that every account has switched off", async () => {
    await db
      .insert(users)
      .values({ id: "u1", name: "Anna", email: "anna@example.com" });
    await setSwitchedOff(db, "u1", ["two"]);
    let read = false;

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [
        working("one", "a"),
        source("two", async () => {
          read = true;
          return [];
        }),
      ],
      now,
    });

    expect(read).toBe(false);
    expect(result).toMatchObject({
      status: "succeeded",
      sources: [
        { id: "one", status: "succeeded" },
        {
          id: "two",
          status: "disabled",
          reason: "switched off by every account",
        },
      ],
    });
  });

  it("reports disabled sources without running them", async () => {
    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [
        working("up", "a"),
        {
          id: "off",
          name: "Off",
          status: "disabled",
          reason: "OFF_API_KEY missing",
        },
      ],
      now,
    });

    expect(result).toMatchObject({
      status: "succeeded",
      sources: [
        { id: "up", status: "succeeded" },
        { id: "off", status: "disabled", reason: "OFF_API_KEY missing" },
      ],
    });
  });

  it("gives each source its own page cache, kept between runs", async () => {
    const seen: unknown[] = [];
    const caching = (id: string) =>
      source(id, async (_criteria, _since, context) => {
        seen.push((await context?.pages.get("https://example.com/p"))?.facts);
        await context?.pages.set("https://example.com/p", "1", { by: id });
        return [];
      });

    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [caching("a")],
      now,
    });
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [caching("a"), caching("b")],
      now,
    });

    expect(seen).toEqual([undefined, { by: "a" }, undefined]);
  });

  it("fails the run when no source is enabled", async () => {
    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [
        {
          id: "off",
          name: "Off",
          status: "disabled",
          reason: "in DISABLED_SOURCES",
        },
      ],
      now,
    });

    expect(result).toMatchObject({ status: "failed" });
    expect(await db.select().from(fetchRuns)).toEqual([
      expect.objectContaining({
        status: "failed",
        error: "No source is enabled",
      }),
    ]);
  });

  it("skips a run while another one is going, and runs again afterwards", async () => {
    let finishFirstFetch = () => {};
    const slow = source(
      "slow",
      () =>
        new Promise<CulturalEvent[]>((resolve) => {
          finishFirstFetch = () => resolve([makeEvent()]);
        }),
    );

    const first = runFetchJob(db, {
      criteria: anyTheatre,
      sources: [slow],
      now,
    });
    // The first run has taken the lock once its row exists.
    await vi.waitFor(async () =>
      expect(await db.select().from(fetchRuns)).toHaveLength(1),
    );

    expect(
      await runFetchJob(db, {
        criteria: anyTheatre,
        sources: [working("fast", "a")],
        now,
      }),
    ).toEqual({
      status: "skipped",
    });

    finishFirstFetch();
    expect((await first).status).toBe("succeeded");
    expect(
      (
        await runFetchJob(db, {
          criteria: anyTheatre,
          sources: [working("fast", "a")],
          now,
        })
      ).status,
    ).toBe("succeeded");
    expect(await db.select().from(fetchRuns)).toHaveLength(2);
  });
});

describe("runFetchJob writing one-liners", () => {
  const withText = (id: string, ...externalIds: string[]) =>
    source(id, async () =>
      externalIds.map((externalId) =>
        makeEvent({
          source: id,
          externalId,
          description: "",
          sourceText: `Exempeltext om ${externalId}.`,
        }),
      ),
    );

  it("writes a one-liner for each matched event when there is a model, and reports how it went", async () => {
    const { model, prompts } = fakeModel({
      oneLiner: "En mening.",
      minAge: null,
    });

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [withText("a", "one", "two")],
      model,
      now,
    });

    expect(result).toMatchObject({ oneLiners: { written: 2, failed: 0 } });
    expect(prompts).toHaveLength(2);
    expect(
      (await db.select({ oneLiner: events.oneLiner }).from(events)).map(
        (row) => row.oneLiner,
      ),
    ).toEqual(["En mening.", "En mening."]);
  });

  it("does not ask for events that do not match", async () => {
    const { model, prompts } = fakeModel({
      oneLiner: "En mening.",
      minAge: null,
    });

    await runFetchJob(db, {
      criteria: { ...anyTheatre, interests: [] },
      sources: [withText("a", "one")],
      model,
      now,
    });

    expect(prompts).toHaveLength(0);
  });

  it("still succeeds when the model fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { model } = fakeModel(new Error("overloaded"));

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [withText("a", "one")],
      model,
      now,
    });

    expect(result).toMatchObject({
      status: "succeeded",
      inserted: 1,
      oneLiners: { written: 0, failed: 1 },
    });
    vi.restoreAllMocks();
  });

  it("writes none without a model", async () => {
    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [withText("a", "one")],
      now,
    });

    expect(result).not.toHaveProperty("oneLiners");
    expect((await db.select().from(events))[0]?.oneLiner).toBeNull();
  });
});

describe("runFetchJob reading only what is new", () => {
  const at = (iso: string) => () => new Date(iso);
  const monday = "2027-01-04T03:00:00Z";
  const thursday = "2027-01-07T03:00:00Z";
  const nextMonday = "2027-01-11T03:00:00Z";

  /** A source that can read changes, and remembers what it was asked. */
  function changing(id: string, externalIds: string[]) {
    const asked: Array<Date | null> = [];
    const resolved: ResolvedSource = {
      id,
      name: `Source ${id}`,
      status: "enabled",
      readsChangesSince: true,
      fetchEvents: async (_criteria, since) => {
        asked.push(since);
        return externalIds.map((externalId) =>
          makeEvent({ source: id, externalId }),
        );
      },
    };
    return { resolved, asked };
  }

  it("reads everything the first time", async () => {
    const { resolved, asked } = changing("c", ["a"]);

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [resolved],
      now: at(monday),
    });

    expect(asked).toEqual([null]);
    expect(result).toMatchObject({ sources: [{ mode: "full" }] });
  });

  it("reads only what changed since the last successful run with the same search, and keeps the rest", async () => {
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [changing("c", ["a", "b"]).resolved],
      now: at(monday),
    });
    const { resolved, asked } = changing("c", ["c"]);

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [resolved],
      now: at(thursday),
    });

    expect(asked).toEqual([new Date(monday)]);
    expect(result).toMatchObject({ deleted: 0, sources: [{ mode: "new" }] });
    expect(await storedIds()).toEqual(["a", "b", "c"]);
  });

  it("reads everything again when the search has changed", async () => {
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [changing("c", ["a"]).resolved],
      now: at(monday),
    });
    const { resolved, asked } = changing("c", ["a"]);

    await runFetchJob(db, {
      criteria: { ...anyTheatre, follows: ["Nils Landgren"] },
      sources: [resolved],
      now: at(thursday),
    });

    expect(asked).toEqual([null]);
  });

  it("reads everything when the last full read is six days old or more, and removes what is gone", async () => {
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [changing("c", ["a", "b"]).resolved],
      now: at(monday),
    });
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [changing("c", []).resolved],
      now: at(thursday),
    });
    const { resolved, asked } = changing("c", ["a"]);

    const result = await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [resolved],
      now: at(nextMonday),
    });

    expect(asked).toEqual([null]);
    expect(await storedIds()).toEqual(["a"]);
    expect(result).toMatchObject({ sources: [{ mode: "full" }] });
  });

  it("does not count a failed run as read", async () => {
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [changing("c", ["a"]).resolved],
      now: at(monday),
    });
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [
        {
          id: "c",
          name: "Source c",
          status: "enabled",
          readsChangesSince: true,
          fetchEvents: async () => {
            throw new Error("down");
          },
        },
      ],
      now: at("2027-01-05T03:00:00Z"),
    });
    const { resolved, asked } = changing("c", ["a"]);

    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [resolved],
      now: at(thursday),
    });

    expect(asked).toEqual([new Date(monday)]);
  });

  it("always reads everything from a source that cannot read changes", async () => {
    const asked: Array<Date | null> = [];
    const plain = source("p", async (_criteria, since) => {
      asked.push(since);
      return [];
    });

    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [plain],
      now: at(monday),
    });
    await runFetchJob(db, {
      criteria: anyTheatre,
      sources: [plain],
      now: at(thursday),
    });

    expect(asked).toEqual([null, null]);
  });
});
