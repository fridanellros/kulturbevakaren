import { createAuthClient } from "better-auth/react";

/** Better Auth in the browser. It talks to /api/auth on the same address. */
export const authClient = createAuthClient();
