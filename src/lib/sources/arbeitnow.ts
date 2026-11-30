import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, fromEpoch, htmlToText } from "./text";

// A public, free feed, "partial" (it only shows recent ads), so ads that drop out aren't closed.
// Arbeitnow: jobs in Europe, mostly Germany (on-site and remote), 300 a page, newest
// first. Reads up to 5 pages, stopping at ads older than two weeks.
const ARBEITNOW_MAX_PAGES = 5;

const ARBEITNOW_MAX_AGE_DAYS = 14;

interface ArbeitnowJob {
  slug: string;
  company_name?: string;
  title: string;
  description?: string;
  remote?: boolean;
  url: string;
  location?: string;
  created_at?: number;
}

async function fetchArbeitnow(): Promise<FetchedJob[]> {
  const cutoff = Date.now() / 1000 - ARBEITNOW_MAX_AGE_DAYS * 86_400;
  const out: FetchedJob[] = [];
  for (let page = 1; page <= ARBEITNOW_MAX_PAGES; page++) {
    // Pages are ~2MB, so give them longer than the default.
    const data = await getJson<{ data?: ArbeitnowJob[]; links?: { next?: string | null } }>(
      `https://www.arbeitnow.com/api/job-board-api?page=${page}`,
      45_000,
    );
    const jobs = data.data ?? [];
    for (const j of jobs) {
      if ((j.created_at ?? 0) < cutoff) continue;
      const place = j.location?.trim() ?? "";
      out.push({
        external_id: j.slug,
        title: j.title.trim(),
        company: j.company_name?.trim() || "Unknown company",
        location: j.remote ? [place, "Remote"].filter(Boolean).join(" / ") : place,
        remote: Boolean(j.remote),
        url: j.url,
        description: clip(htmlToText(j.description ?? "")),
        compensation: null,
        posted_at: fromEpoch(j.created_at),
      });
    }
    if (!data.links?.next || jobs.some((j) => (j.created_at ?? 0) < cutoff)) break;
  }
  return out;
}

export const arbeitnow: Adapter = {
  list: () => fetchArbeitnow(),
  boardUrl: () => "https://www.arbeitnow.com/",
};
