import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { decodeEntities, looksRemote, perTerm, xmlTag } from "./text";

// Jobindex: Denmark's largest job board, through its search RSS (20 a page). Slug: search
// parameters, e.g. "q=developer"; empty means "q=developer". Titles read "Role, Company";
// descriptions come from the posting later (the feed has a short teaser only).
const JOBINDEX_MAX_PAGES = 3;

async function fetchJobindex(terms?: string[]): Promise<FetchedJob[]> {
  return perTerm(terms, searchJobindex);
}

async function searchJobindex(term: string | null): Promise<FetchedJob[]> {
  const params = new URLSearchParams(term ? { q: term } : {});
  const out = new Map<string, FetchedJob>();
  for (let page = 1; page <= JOBINDEX_MAX_PAGES; page++) {
    params.set("page", String(page));
    // 40s: its searches are sometimes slow (20s timed out twice in a run).
    const xml = await (await get(`https://www.jobindex.dk/jobsoegning.rss?${params}`, "application/rss+xml", 40_000)).text();
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    for (const item of items) {
      const link = decodeEntities(xmlTag(item, "link"));
      const id = link.match(/\/vis-job\/([a-z0-9]+)/i)?.[1] ?? link;
      if (!link || out.has(id)) continue;
      const full = decodeEntities(xmlTag(item, "title"));
      const comma = full.lastIndexOf(", ");
      const teaser = decodeEntities(xmlTag(item, "description"));
      const area = decodeEntities(teaser.match(/jix_robotjob--area[^>]*>([^<]*)</)?.[1] ?? "").trim();
      const pub = xmlTag(item, "pubDate");
      out.set(id, {
        external_id: id,
        title: (comma > 0 ? full.slice(0, comma) : full).trim(),
        company: comma > 0 ? full.slice(comma + 2).trim() : "Unknown company",
        location: area ? `${area}, Denmark` : "Denmark",
        remote: looksRemote(area),
        url: link,
        description: "", // the feed only has a teaser; the posting is fetched later
        compensation: null,
        posted_at: pub && Number.isFinite(Date.parse(pub)) ? new Date(pub).toISOString() : null,
      });
    }
    if (items.length < 20) break;
  }
  return [...out.values()];
}

export const jobindex: Adapter = {
  list: (_source, terms) => fetchJobindex(terms),
  boardUrl: () => "https://www.jobindex.dk/jobsoegning",
};
