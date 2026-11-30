import { AsyncLocalStorage } from "node:async_hooks";

/** HTTP for the source adapters: one identifying user agent, retries, and request counting. */

export const USER_AGENT = "BullseyeBot/1.0 (+https://github.com/levente-varga/Bullseye)";

/**
 * GET with one retry when the server hiccups (5xx, timeout, dropped connection: Lever's
 * API returns the odd 502 for big boards) or rate-limits (429). Other 4xx aren't retried.
 */
export async function get(url: string, accept: string, timeoutMs = 20_000, post?: { json: unknown; headers?: Record<string, string> }): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    countRequest();
    try {
      res = await fetch(url, {
        // A JSON POST (Workday's list API) gets the same retries and counting as a GET.
        ...(post ? { method: "POST", body: JSON.stringify(post.json) } : {}),
        headers: { Accept: accept, "User-Agent": USER_AGENT, ...(post ? { "Content-Type": "application/json", ...post.headers } : {}) },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      if (attempt < 2) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      throw e;
    }
    if (res.ok) return res;
    // A rate limit (429) waits as long as the site asks (Retry-After, capped), then retries.
    if ((res.status >= 500 && attempt < 2) || (res.status === 429 && attempt < 3)) {
      const after = Number(res.headers.get("retry-after"));
      await res.body?.cancel();
      await sleep(res.status === 429 ? Math.min(Number.isFinite(after) && after > 0 ? after * 1000 : 10_000, 60_000) : RETRY_DELAY_MS);
      continue;
    }
    throw new Error(`${res.status} ${res.statusText} for ${url}`);
  }
}

const RETRY_DELAY_MS = 5_000;

/** Counts the HTTP requests of one fetchBoardCounted() call (retries included). */
export const requestCount = new AsyncLocalStorage<{ n: number }>();

export const countRequest = () => {
  const c = requestCount.getStore();
  if (c) c.n++;
};

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getJson<T>(url: string, timeoutMs?: number): Promise<T> {
  return (await (await get(url, "application/json", timeoutMs)).json()) as T;
}

export async function postJson<T>(url: string, json: unknown, timeoutMs?: number, headers?: Record<string, string>): Promise<T> {
  return (await (await get(url, "application/json", timeoutMs, { json, headers })).json()) as T;
}
