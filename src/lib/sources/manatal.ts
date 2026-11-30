import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, looksRemote } from "./text";

// --- Manatal (career pages at careers-page.com/<company>) -------------------------------------

const MANATAL_MAX_PAGES = 20;

interface ManatalJob {
  id: number;
  hash: string;
  position_name: string;
  description?: string;
  city?: string;
  state?: string;
  country?: string;
  location_display?: string;
  is_remote?: boolean | null;
  created_at?: string;
}

async function fetchManatal(slug: string, company: string): Promise<FetchedJob[]> {
  const out: FetchedJob[] = [];
  let next: string | null = `https://api.manatal.com/open/v3/career-page/${encodeURIComponent(slug)}/jobs/`;
  for (let page = 0; next && page < MANATAL_MAX_PAGES; page++) {
    const d: { next?: string | null; results?: ManatalJob[] } = await getJson(next);
    for (const j of d.results ?? []) {
      const location = j.location_display || [j.city, j.country].filter(Boolean).join(", ");
      out.push({
        external_id: String(j.id),
        title: j.position_name.trim(),
        company,
        location,
        remote: Boolean(j.is_remote) || looksRemote(location),
        url: `https://www.careers-page.com/${slug}/job/${j.hash}`,
        description: clip(htmlToText(j.description ?? "")),
        compensation: null,
        posted_at: j.created_at ?? null,
      });
    }
    next = d.next ?? null;
  }
  return out;
}

export const manatal: Adapter = {
  list: ({ slug, company_name: company }) => fetchManatal(slug, company),
  boardUrl: (s) => `https://www.careers-page.com/${s}`,
};
