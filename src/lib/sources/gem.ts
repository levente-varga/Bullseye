import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, looksRemote } from "./text";

// --- Gem (job boards at jobs.gem.com/<board>) --------------------------------------------------

interface GemJob {
  id: string;
  title: string;
  absolute_url: string;
  content_plain?: string;
  content?: string;
  location?: { name?: string };
  location_type?: string;
  offices?: { location?: { name?: string } }[];
  first_published_at?: string;
}

async function fetchGem(board: string, company: string): Promise<FetchedJob[]> {
  const jobs = await getJson<GemJob[]>(`https://api.gem.com/job_board/v0/${encodeURIComponent(board)}/job_posts/`);
  return jobs.map((j) => {
    const places = [...new Set([j.location?.name ?? "", ...(j.offices ?? []).map((o) => o.location?.name ?? "")].filter(Boolean))];
    const remote = /remote/i.test(j.location_type ?? "") || places.some(looksRemote);
    return {
      external_id: j.id,
      title: j.title.trim(),
      company,
      location: [...places, remote && !places.some(looksRemote) ? "Remote" : ""].filter(Boolean).join(" | "),
      remote,
      url: j.absolute_url,
      description: clip(j.content_plain ?? htmlToText(j.content ?? "")),
      compensation: null,
      posted_at: j.first_published_at ?? null,
    };
  });
}

export const gem: Adapter = {
  list: ({ slug, company_name: company }) => fetchGem(slug, company),
  boardUrl: (s) => `https://jobs.gem.com/${s}`,
};
