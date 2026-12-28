export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface HttpOptions {
  fetchFn?: Fetch;
  /** How long to wait for each attempt. */
  timeoutMs?: number;
  /** Pause before the single retry. */
  retryDelayMs?: number;
}

/** An error worth one more try: no answer, network trouble, 5xx or 429. */
class TemporaryError extends Error {}

/**
 * GETs JSON from a source. Temporary errors get one retry after a short pause;
 * other errors (such as 404) fail at once. Error messages start with `sourceName`.
 */
export async function getJson(
  sourceName: string,
  url: string,
  {
    fetchFn = fetch,
    timeoutMs = 15_000,
    retryDelayMs = 2_000,
  }: HttpOptions = {},
): Promise<unknown> {
  try {
    return await attempt(sourceName, url, fetchFn, timeoutMs);
  } catch (error) {
    if (!(error instanceof TemporaryError)) throw error;
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    return attempt(sourceName, url, fetchFn, timeoutMs);
  }
}

async function attempt(
  sourceName: string,
  url: string,
  fetchFn: Fetch,
  timeoutMs: number,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new TemporaryError(
        `${sourceName}: no answer within ${timeoutMs} ms from ${url}`,
      );
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new TemporaryError(
      `${sourceName}: network error from ${url}: ${reason}`,
    );
  }

  if (!response.ok) {
    const message = `${sourceName}: HTTP ${response.status} from ${url}`;
    const temporary = response.status >= 500 || response.status === 429;
    throw temporary ? new TemporaryError(message) : new Error(message);
  }
  return response.json();
}
