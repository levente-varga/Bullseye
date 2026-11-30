import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { looksRemote, perTerm } from "./text";

// jobs.ch: Switzerland's largest job board, through its public search API (20 a page, up
// to 10 pages). Slug: search parameters, e.g. "query=developer"; empty means that.
// The search has a short preview only; descriptions come from the postings.
const JOBSCH_MAX_PAGES = 3;

interface JobsChDoc {
  job_id: string;
  title: string;
  company_name?: string | null;
  place?: string | null;
  publication_date?: string | null;
  _links?: { detail_en?: { href?: string }; detail_de?: { href?: string } };
}

async function fetchJobsCh(terms?: string[]): Promise<FetchedJob[]> {
  return perTerm(terms, searchJobsCh);
}

async function searchJobsCh(term: string | null): Promise<FetchedJob[]> {
  const params = new URLSearchParams(term ? { query: term } : {});
  const out = new Map<string, FetchedJob>();
  for (let page = 1; page <= JOBSCH_MAX_PAGES; page++) {
    params.set("page", String(page));
    const data = await getJson<{ documents?: JobsChDoc[]; num_pages?: number }>(`https://www.jobs.ch/api/v1/public/search?${params}`);
    for (const d of data.documents ?? []) {
      const url = d._links?.detail_en?.href ?? d._links?.detail_de?.href;
      if (!url || out.has(d.job_id)) continue;
      const place = d.place?.trim() ?? "";
      out.set(d.job_id, {
        external_id: d.job_id,
        title: d.title.trim(),
        company: d.company_name?.trim() || "Unknown company",
        location: place ? `${place}, Switzerland` : "Switzerland",
        remote: looksRemote(place),
        url,
        description: "", // from the posting later
        compensation: null,
        posted_at: d.publication_date ? new Date(d.publication_date).toISOString() : null,
      });
    }
    if (page >= (data.num_pages ?? 0)) break;
  }
  return [...out.values()];
}

export const jobsch: Adapter = {
  list: (_source, terms) => fetchJobsCh(terms),
  boardUrl: () => "https://www.jobs.ch/en/vacancies/",
};
