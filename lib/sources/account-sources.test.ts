// @vitest-environment node
import { users } from "@/lib/db/schema";
import { setupTestDb } from "@/test/db";
import {
  getSwitchedOff,
  setSwitchedOff,
  sourcesNobodyWants,
} from "./account-sources";

const db = setupTestDb();

beforeEach(async () => {
  await db.insert(users).values([
    { id: "u1", name: "Anna", email: "anna@example.com" },
    { id: "u2", name: "Bo", email: "bo@example.com" },
  ]);
});

describe("account sources", () => {
  it("has every source on from the start", async () => {
    expect(await getSwitchedOff(db, "u1")).toEqual([]);
  });

  it("keeps what each account switched off, replacing what was there", async () => {
    await setSwitchedOff(db, "u1", ["fasching", "dramaten"]);
    await setSwitchedOff(db, "u1", ["dramaten", "folkoperan"]);
    await setSwitchedOff(db, "u2", ["fasching"]);

    expect(await getSwitchedOff(db, "u1")).toEqual(["dramaten", "folkoperan"]);
    expect(await getSwitchedOff(db, "u2")).toEqual(["fasching"]);
  });

  it("knows the sources that every account has switched off", async () => {
    await setSwitchedOff(db, "u1", ["fasching", "dramaten"]);
    expect(await sourcesNobodyWants(db)).toEqual([]);

    await setSwitchedOff(db, "u2", ["dramaten"]);
    expect(await sourcesNobodyWants(db)).toEqual(["dramaten"]);
  });
});
