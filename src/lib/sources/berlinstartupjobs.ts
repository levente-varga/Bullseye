import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { decodeEntities, xmlTag } from "./text";

// Berlin Startup Jobs: a WordPress board for Berlin startups; RSS per category, 10-12 a
// page. Slug: a category ("engineering", "design-ux", …) or "all". Titles read
// "Role // Company"; the feed has a teaser only, so descriptions come from the postings.
const BSJ_MAX_PAGES = 10;

async function fetchBerlinStartupJobs(): Promise<FetchedJob[]> {
  // Every category, newest first; followers' filters do the rest.
  const base = "https://berlinstartupjobs.com/feed/";
  const out = new Map<string, FetchedJob>();
  for (let page = 1; page <= BSJ_MAX_PAGES; page++) {
    let xml: string;
    try {
      xml = await (await get(page === 1 ? base : `${base}?paged=${page}`, "application/rss+xml")).text();
    } catch (e) {
      if (page > 1 && e instanceof Error && e.message.startsWith("404")) break; // past the last page
      throw e;
    }
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    for (const item of items) {
      const link = xmlTag(item, "link");
      if (!link || out.has(link)) continue;
      const full = decodeEntities(xmlTag(item, "title"));
      const sep = full.lastIndexOf(" // ");
      const pub = xmlTag(item, "pubDate");
      out.set(link, {
        external_id: xmlTag(item, "guid") || link,
        title: (sep > 0 ? full.slice(0, sep) : full).trim(),
        company: sep > 0 ? full.slice(sep + 4).trim() : "Unknown company",
        location: "Berlin, Germany",
        remote: false,
        url: link,
        description: "", // teaser only; the posting is fetched later
        compensation: null,
        posted_at: pub && Number.isFinite(Date.parse(pub)) ? new Date(pub).toISOString() : null,
      });
    }
    if (items.length < 10) break;
  }
  return [...out.values()];
}

export const berlinstartupjobs: Adapter = {
  list: () => fetchBerlinStartupJobs(),
  boardUrl: () => "https://berlinstartupjobs.com/",
};
