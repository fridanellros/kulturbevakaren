// Answer every request live, so a 200 means the server is really running.
export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json({
    status: "ok",
    version: process.env.APP_VERSION ?? "dev",
  });
}
