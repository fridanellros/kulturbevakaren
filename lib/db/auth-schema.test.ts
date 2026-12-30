// @vitest-environment node
import { getSchema } from "better-auth/db";
import { getTableColumns } from "drizzle-orm";
import { authSchema } from "./schema";

const expected = getSchema({
  socialProviders: { google: { clientId: "id", clientSecret: "secret" } },
});

describe.each(Object.entries(expected))("auth table %s", (model, table) => {
  const columns: Record<string, { notNull: boolean }> = getTableColumns(
    authSchema[model as keyof typeof authSchema],
  );

  it("has every field Better Auth needs, and an id", () => {
    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining(["id", ...Object.keys(table.fields)]),
    );
  });

  it("requires the fields Better Auth requires", () => {
    for (const [field, attributes] of Object.entries(table.fields)) {
      expect({ field, notNull: columns[field]?.notNull }).toEqual({
        field,
        notNull: attributes.required === true,
      });
    }
  });
});
