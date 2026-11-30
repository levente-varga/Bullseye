import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";

// --- Breezy HR (JSON list) ---------------------------------------------------------------
// Slug: the company's subdomain, "<company>" in <company>.breezy.hr. The list has no
// descriptions; the posting pages' structured data has them.

interface BreezyPosition {
  id: string;
  name: string;
  url: string;
  published_date?: string;
  location?: { city?: string; country?: { name?: string }; is_remote?: boolean; name?: string };
  locations?: { city?: string; country?: { name?: string }; is_remote?: boolean }[];
  salary?: string;
}

async function fetchBreezy(company: string, name: string): Promise<FetchedJob[]> {
  const positions = await getJson<BreezyPosition[]>(`https://${company}.breezy.hr/json`);
  return positions.map((p) => {
    const locs = p.locations?.length ? p.locations : p.location ? [p.location] : [];
    const places = locs.map((l) => [l.city, l.country?.name].filter(Boolean).join(", ")).filter(Boolean);
    const remote = locs.some((l) => l.is_remote);
    return {
      external_id: p.id,
      title: p.name.trim(),
      company: name,
      location: [...new Set(places), remote ? "Remote" : ""].filter(Boolean).join(" | "),
      remote,
      url: p.url,
      description: "", // from the posting page
      compensation: p.salary?.trim() || null,
      posted_at: p.published_date ?? null,
    };
  });
}

export const breezy: Adapter = {
  list: ({ slug, company_name: company }) => fetchBreezy(slug, company),
  boardUrl: (s) => `https://${s}.breezy.hr/`,
};
