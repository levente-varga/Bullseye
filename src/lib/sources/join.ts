import type { Adapter } from "./adapter";
import { readTextAndLocation } from "./page";
import type { FetchedJob } from "../types";
import { get } from "./http";

// --- JOIN (join.com/companies/<company>) -------------------------------------------------------
// The company page's embedded data lists the jobs, a page at a time; the posting pages have
// structured data for the text.

const JOIN_MAX_PAGES = 20;

interface JoinJob {
  idParam: string;
  id: number;
  title: string;
  createdAt?: string;
  workplaceType?: string | null;
  remoteType?: string | null;
  city?: { cityName?: string; countryName?: string } | null;
}

async function fetchJoin(slug: string, company: string): Promise<FetchedJob[]> {
  const out: FetchedJob[] = [];
  for (let page = 1; page <= JOIN_MAX_PAGES; page++) {
    const html = await (await get(`https://join.com/companies/${encodeURIComponent(slug)}?page=${page}`, "text/html")).text();
    const data = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    if (!data) throw new Error("JOIN: no page data (layout changed?)");
    const jobs = JSON.parse(data)?.props?.pageProps?.pageData?.jobs as { items?: JoinJob[]; pagination?: { pageCount?: number } } | undefined;
    if (!jobs) throw new Error("JOIN: no job list in the page data");
    for (const j of jobs.items ?? []) {
      const remote = /remote/i.test(`${j.workplaceType ?? ""} ${j.remoteType ?? ""}`);
      const place = [j.city?.cityName, j.city?.countryName].filter(Boolean).join(", ");
      out.push({
        external_id: String(j.id),
        title: j.title.trim(),
        company,
        location: [place, remote ? "Remote" : ""].filter(Boolean).join(" | "),
        remote,
        url: `https://join.com/companies/${slug}/${j.idParam}`,
        description: "", // from the posting page
        compensation: null,
        posted_at: j.createdAt ?? null,
      });
    }
    if (page >= (jobs.pagination?.pageCount ?? 1)) break;
  }
  return out;
}

export const join: Adapter = {
  list: ({ slug, company_name: company }) => fetchJoin(slug, company),
  boardUrl: (s) => `https://join.com/companies/${s}`,
  posting: {
    // Lists name the city only (or nothing): the posting's structured data adds the country.
    claims: (url) => /^https:\/\/join\.com\/companies\//.test(url),
    read: readTextAndLocation,
    addsLocation: true,
  },
};
