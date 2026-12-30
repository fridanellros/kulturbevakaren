// @vitest-environment node
import { readSignedInUser } from "./session";

const headers = new Headers({ cookie: "better-auth.session_token=abc" });
const allowed = ["anna@example.com"];

const session = (email: string) => async () => ({
  user: {
    id: "u1",
    name: "Anna",
    email,
    image: "https://example.com/anna.png",
    emailVerified: true,
  },
  session: { token: "secret-token" },
});

describe("readSignedInUser", () => {
  it("gives only the id, name and email of a signed-in user on the list", async () => {
    expect(
      await readSignedInUser(session("anna@example.com"), headers, allowed),
    ).toEqual({ id: "u1", name: "Anna", email: "anna@example.com" });
  });

  it("passes the request's headers to the session lookup", async () => {
    let seen: Headers | undefined;

    await readSignedInUser(
      async (given) => {
        seen = given;
        return null;
      },
      headers,
      allowed,
    );

    expect(seen?.get("cookie")).toBe("better-auth.session_token=abc");
  });

  it("is nobody without a session", async () => {
    expect(await readSignedInUser(async () => null, headers, allowed)).toBe(
      null,
    );
  });

  it("is nobody when the address has been taken off the list", async () => {
    expect(
      await readSignedInUser(session("anna@example.com"), headers, []),
    ).toBe(null);
  });

  it("is nobody when the session cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(
      await readSignedInUser(
        async () => {
          throw new Error("database down");
        },
        headers,
        allowed,
      ),
    ).toBe(null);
  });
});
