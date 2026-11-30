import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { USER_AGENT, countRequest } from "./http";
import { clip, htmlToText } from "./text";

// --- HiBob (careers site API) ---------------------------------------------------------
// Slug: the company's careers subdomain, "<company>" in <company>.careers.hibob.com.
// One request returns every job ad with its full text; the API wants the company in a header.

interface HiBobJobAd {
  id: string;
  title: string;
  site?: string | null;
  country?: string | null;
  description?: string | null;
  responsibilities?: string | null;
  requirements?: string | null;
  benefits?: string | null;
  publishedAt?: string | null;
  workspaceType?: string | null;
  postingLocations?: { name?: string; city?: string; country?: string }[] | null;
  hideLocationInformation?: boolean | null;
}

async function fetchHiBob(company: string, name: string): Promise<FetchedJob[]> {
  countRequest();
  const res = await fetch(`https://${company}.careers.hibob.com/api/job-ad`, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT, companyIdentifier: company },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for https://${company}.careers.hibob.com/api/job-ad`);
  const data = (await res.json()) as { jobAdDetails?: HiBobJobAd[] };
  return (data.jobAdDetails ?? []).map((j) => {
    const places = (j.postingLocations ?? []).map((l) => [l.city || l.name, l.country].filter(Boolean).join(", ")).filter(Boolean);
    // "site" is the office ("United Kingdom - Sumo Digital"); the country is the useful part.
    const remote = /remote/i.test(j.workspaceType ?? "");
    const location = [...new Set(places.length ? places : [j.country ?? ""].filter(Boolean)), remote ? "Remote" : ""].filter(Boolean).join(" | ");
    const section = (title: string, html?: string | null) => (html ? `${title}\n${htmlToText(html)}` : "");
    return {
      external_id: j.id,
      title: j.title.trim(),
      company: name,
      location,
      remote,
      url: `https://${company}.careers.hibob.com/jobs/${j.id}`,
      description: clip(
        [section("About the role", j.description), section("Responsibilities", j.responsibilities), section("Requirements", j.requirements), section("Benefits", j.benefits)]
          .filter(Boolean)
          .join("\n\n"),
      ),
      compensation: null,
      posted_at: j.publishedAt ?? null,
    };
  });
}

export const hibob: Adapter = {
  list: ({ slug, company_name: company }) => fetchHiBob(slug, company),
  boardUrl: (s) => `https://${s}.careers.hibob.com/`,
};
