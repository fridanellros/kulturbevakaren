import { gunzipSync } from "node:zlib";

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
export function getJson(
  sourceName: string,
  url: string,
  options: HttpOptions = {},
): Promise<unknown> {
  return get(sourceName, url, options, (response) => response.json());
}

/**
 * GETs a page as text, for sources without an API. Same retry as getJson. A
 * gzipped file (a sitemap.xml.gz) is unpacked.
 */
export function getText(
  sourceName: string,
  url: string,
  options: HttpOptions = {},
): Promise<string> {
  return get(sourceName, url, options, async (response) => {
    const bytes = Buffer.from(await response.arrayBuffer());
    const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
    return (gzipped ? gunzipSync(bytes) : bytes).toString("utf8");
  });
}

async function get<T>(
  sourceName: string,
  url: string,
  { fetchFn = fetch, timeoutMs = 15_000, retryDelayMs = 2_000 }: HttpOptions,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  try {
    return await attempt(sourceName, url, fetchFn, timeoutMs, read);
  } catch (error) {
    if (!(error instanceof TemporaryError)) throw error;
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    return attempt(sourceName, url, fetchFn, timeoutMs, read);
  }
}

async function attempt<T>(
  sourceName: string,
  url: string,
  fetchFn: Fetch,
  timeoutMs: number,
  read: (response: Response) => Promise<T>,
): Promise<T> {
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
  return read(response);
}
