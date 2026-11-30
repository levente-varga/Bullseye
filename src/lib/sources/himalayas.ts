import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, fromEpoch, htmlToText, perTerm, remoteWhere, salary } from "./text";

// A public, free feed, "partial" (it only shows recent ads), so ads that drop out aren't closed.
// Himalayas: remote jobs worldwide (100k+), read through its search API so only matching
// ads come in. Slug: search parameters, e.g. "q=developer&country=SE"; empty means
// "q=developer". Newest first, at most 10 pages of 20 per run.
const HIMALAYAS_MAX_PAGES = 3;

/** Its public API allows 60 requests a minute; one per second stays under it with many searches. */
const HIMALAYAS_SPACING_MS = 1000;

interface HimalayasJob {
  title: string;
  companyName?: string;
  description?: string;
  excerpt?: string;
  minSalary?: number | string | null;
  maxSalary?: number | string | null;
  currency?: string | null;
  salaryPeriod?: string | null;
  locationRestrictions?: string[];
  pubDate?: number | string;
  applicationLink?: string;
  guid: string;
}

async function fetchHimalayas(terms?: string[]): Promise<FetchedJob[]> {
  return perTerm(terms, searchHimalayas);
}

async function searchHimalayas(term: string | null): Promise<FetchedJob[]> {
  const params = new URLSearchParams({ sort: "recent" });
  if (term) params.set("q", term);
  const out = new Map<string, FetchedJob>();
  for (let page = 1; page <= HIMALAYAS_MAX_PAGES; page++) {
    params.set("page", String(page));
    await new Promise((r) => setTimeout(r, HIMALAYAS_SPACING_MS));
    const data = await getJson<{ totalCount?: number; jobs?: HimalayasJob[] }>(
      `https://himalayas.app/jobs/api/search?${params}`,
    );
    const jobs = data.jobs ?? [];
    for (const j of jobs) {
      if (!j.guid || !j.title || out.has(j.guid)) continue;
      out.set(j.guid, {
        external_id: j.guid,
        title: j.title.trim(),
        company: j.companyName?.trim() || "Unknown company",
        location: remoteWhere(j.locationRestrictions ?? []),
        remote: true,
        url: j.guid,
        description: clip(htmlToText(j.description || j.excerpt || "")),
        compensation: salary(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod),
        posted_at: fromEpoch(j.pubDate),
      });
    }
    if (jobs.length < 20 || page * 20 >= (data.totalCount ?? 0)) break;
  }
  return [...out.values()];
}

export const himalayas: Adapter = {
  list: (_source, terms) => fetchHimalayas(terms),
  boardUrl: () => "https://himalayas.app/jobs",
};
