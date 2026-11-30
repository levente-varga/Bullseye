import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { clip, countryName, decodeEntities, htmlToText, unslug } from "./text";

// Landing.jobs: curated tech jobs, mostly Portugal and elsewhere in Europe. Its API is
// closed to bots in robots.txt, so the sitemap lists the jobs (landing.jobs/at/<company>/<job>:
// a rough title and the company) and each new posting's page data has the rest.
const LANDING_JOB = /^https:\/\/landing\.jobs\/at\/([^/?#]+)\/([^/?#]+)\/?$/;

export const isLandingJobsPosting = (url: string) => LANDING_JOB.test(url);

interface LandingJobAd {
  title?: string;
  company_name?: string;
  office_locations?: { city?: string | null; country_code?: string | null }[];
  allows_remote?: boolean;
  is_global_remote?: boolean;
  role_description?: string | null;
  main_requirements?: string | null;
  nice_to_have?: string | null;
  perks?: string | null;
}

async function fetchLandingJobs(): Promise<FetchedJob[]> {
  const xml = await (await get("https://landing.jobs/sitemap.xml", "application/xml", 40_000)).text();
  const out = new Map<string, FetchedJob>();
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const url = decodeEntities(m[1]).trim();
    const j = url.match(LANDING_JOB);
    if (!j || out.has(url)) continue;
    out.set(url, {
      external_id: `${j[1]}/${j[2]}`,
      title: unslug(j[2]), // replaced by the posting's own title when it's described
      company: unslug(j[1]), // likewise
      location: "", // comes with the posting page
      remote: false,
      url,
      description: "",
      compensation: null,
      posted_at: null,
    });
  }
  if (!out.size) throw new Error("Landing.jobs: no jobs in the sitemap");
  return [...out.values()];
}

/** A Landing.jobs posting's text, title, company and places, from the page's embedded data. */
export async function fetchLandingJobsPosting(url: string): Promise<{ text: string; title?: string; company?: string; location?: string; remote?: boolean }> {
  const html = await (await get(url, "text/html")).text();
  const props = html.match(/data-react-props="([^"]*jobAd[^"]*)"/)?.[1];
  const ad = props ? (JSON.parse(decodeEntities(props)) as { jobAd?: { attributes?: LandingJobAd } }).jobAd?.attributes : undefined;
  if (!ad) throw new Error("Landing.jobs: no job data on the page");
  const remote = Boolean(ad.allows_remote || ad.is_global_remote);
  const places = (ad.office_locations ?? []).map((l) => [l.city, countryName(l.country_code)].filter(Boolean).join(", ")).filter(Boolean);
  return {
    text: clip([ad.role_description, ad.main_requirements, ad.nice_to_have, ad.perks].filter(Boolean).map((h) => htmlToText(String(h))).join("\n\n")),
    title: ad.title?.trim() || undefined,
    company: ad.company_name?.trim() || undefined,
    location: [...places, remote ? "Remote" : ""].filter(Boolean).join(" | ") || undefined,
    remote,
  };
}

export const landingjobs: Adapter = {
  list: () => fetchLandingJobs(),
  boardUrl: () => "https://landing.jobs/jobs",
  posting: {
    // The sitemap gives only the link; the page's data has everything else.
    claims: isLandingJobsPosting,
    read: (job) => fetchLandingJobsPosting(job.url),
    addsLocation: true,
    namesCompany: true,
  },
};
