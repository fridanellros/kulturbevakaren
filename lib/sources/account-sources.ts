import { asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { switchedOffSources, users } from "@/lib/db/schema";

/** The sources the account has switched off, by id. */
export async function getSwitchedOff(
  db: Db,
  userId: string,
): Promise<string[]> {
  const rows = await db
    .select({ sourceId: switchedOffSources.sourceId })
    .from(switchedOffSources)
    .where(eq(switchedOffSources.userId, userId))
    .orderBy(asc(switchedOffSources.sourceId));
  return rows.map((row) => row.sourceId);
}

/** Replaces what the account has switched off. */
export async function setSwitchedOff(
  db: Db,
  userId: string,
  sourceIds: string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(switchedOffSources)
      .where(eq(switchedOffSources.userId, userId));
    const unique = [...new Set(sourceIds)];
    if (unique.length > 0)
      await tx
        .insert(switchedOffSources)
        .values(unique.map((sourceId) => ({ userId, sourceId })));
  });
}

/** The sources every account has switched off: the job does not read them. */
export async function sourcesNobodyWants(db: Db): Promise<string[]> {
  const rows = await db
    .select({ sourceId: switchedOffSources.sourceId })
    .from(switchedOffSources)
    .groupBy(switchedOffSources.sourceId)
    .having(sql`count(*) = (SELECT count(*) FROM ${users})`)
    .orderBy(asc(switchedOffSources.sourceId));
  return rows.map((row) => row.sourceId);
}
