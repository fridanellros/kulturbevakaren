/** Turns "A@example.com, b@example.com ," into ["a@example.com", "b@example.com"]. */
export function parseEmails(list: string | undefined): string[] {
  return (list ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/** Whether an address may sign in. No address, or an empty list, means no. */
export function isAllowedEmail(
  email: string | null | undefined,
  allowed: string[],
): boolean {
  const normalized = (email ?? "").trim().toLowerCase();
  return normalized !== "" && allowed.includes(normalized);
}
