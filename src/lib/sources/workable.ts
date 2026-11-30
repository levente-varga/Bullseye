import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, looksRemote } from "./text";

// --- Workable (widget API) ------------------------------------------------------
// Slug: the account, as in apply.workable.com/<account>.

interface WorkableJob {
  title: string;
  shortcode: string;
  url: string;
  telecommuting?: boolean;
  city?: string;
  country?: string;
  locations?: { city?: string; country?: string }[];
  description?: string;
  published_on?: string;
}

async function fetchWorkable(account: string, company: string): Promise<FetchedJob[]> {
  const data = await getJson<{ jobs: WorkableJob[] }>(
    `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(account)}?details=true`,
  );
  return data.jobs.map((j) => {
    const places = (j.locations?.length ? j.locations : [{ city: j.city, country: j.country }])
      .map((l) => [l.city, l.country].filter(Boolean).join(", "))
      .filter(Boolean);
    const location = [...new Set(places)].join(" | ");
    return {
      external_id: j.shortcode,
      title: j.title.trim(),
      company,
      location,
      remote: Boolean(j.telecommuting) || looksRemote(location),
      url: j.url,
      description: clip(htmlToText(j.description ?? "")),
      compensation: null,
      posted_at: j.published_on ? new Date(j.published_on).toISOString() : null,
    };
  });
}

export const workable: Adapter = {
  list: ({ slug, company_name: company }) => fetchWorkable(slug, company),
  boardUrl: (s) => `https://apply.workable.com/${s}`,
};
