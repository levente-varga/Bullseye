import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { USER_AGENT, getJson, postJson, sleep } from "./http";
import { clip, htmlToText, looksRemote, perTerm } from "./text";

// --- Workday (careers site API) ---------------------------------------------------
// Slug: "<tenant>.wd<N>.myworkdayjobs.com/<site>", e.g. "philips.wd3.myworkdayjobs.com/jobs-and-careers".
// The list has no descriptions and often no country, and multi-location jobs only say
// "3 Locations". The detail API fills all three in, only for new postings that pass the title filter.

const WORKDAY_PAGE = 20;

 // the API's maximum
/** Pages per search term (100 jobs). */
const WORKDAY_MAX_PAGES = 5;

const WORKDAY_SPACING_MS = 1_000;

/** Splits a Workday slug into its API base and the public site base. */
export function workdayBase(slug: string): { api: string; site: string } {
  const [host, site] = slug.split("/");
  const tenant = host.split(".")[0];
  return { api: `https://${host}/wday/cxs/${tenant}/${site}`, site: `https://${host}/${site}` };
}

interface WorkdayPosting {
  title: string;
  externalPath: string;
  locationsText?: string;
  postedOn?: string;
}

interface WorkdayDetail {
  jobPostingInfo?: {
    jobDescription?: string;
    location?: string;
    additionalLocations?: string[];
    country?: { descriptor?: string };
    remoteType?: string;
  };
}

/** "Posted Today" / "Posted Yesterday" / "Posted 5 Days Ago" / "Posted 30+ Days Ago" → an ISO date. */
function workdayPostedOn(text: string | undefined, now = Date.now()): string | null {
  if (!text) return null;
  if (/today/i.test(text)) return new Date(now).toISOString();
  if (/yesterday/i.test(text)) return new Date(now - 86_400_000).toISOString();
  const days = text.match(/(\d+)\+?\s+days?/i);
  return days ? new Date(now - Number(days[1]) * 86_400_000).toISOString() : null;
}

/**
 * Searched for the followers' target roles (Workday's search narrows by role), one page
 * at a time, spaced out: reading big boards whole, five pages at once, drew 429s (the
 * Xbox, Activision Blizzard and King boards share one tenant).
 */
async function fetchWorkday(slug: string, company: string, terms?: string[]): Promise<FetchedJob[]> {
  const { api, site } = workdayBase(slug);
  let first = true;
  const postings = new Map<string, WorkdayPosting>();
  await perTerm(terms, async (term) => {
    for (let page = 0; page < WORKDAY_MAX_PAGES; page++) {
      if (!first) await sleep(WORKDAY_SPACING_MS);
      first = false;
      const d = await postJson<{ total?: number; jobPostings?: WorkdayPosting[] }>(`${api}/jobs`, {
        limit: WORKDAY_PAGE,
        offset: page * WORKDAY_PAGE,
        searchText: term ?? "",
        appliedFacets: {},
      });
      const list = d.jobPostings ?? [];
      for (const p of list) if (!postings.has(p.externalPath)) postings.set(p.externalPath, p);
      // Only the first page reports the total.
      if (list.length < WORKDAY_PAGE || (page === 0 && (d.total ?? 0) <= WORKDAY_PAGE)) break;
    }
    return [];
  });

  return [...postings.values()].map((p) => {
    // "3 Locations" stays as is here; the detail fetch for new postings fills in the places.
    const location = p.locationsText ?? "";
    return {
      external_id: p.externalPath,
      title: p.title.trim(),
      company,
      location,
      remote: looksRemote(location),
      url: `${site}${p.externalPath}`,
      description: "", // fetched for new postings only
      compensation: null,
      posted_at: workdayPostedOn(p.postedOn),
    };
  });
}

/** Description and real places for one Workday posting (detail API). */
export async function fetchWorkdayPosting(slug: string, externalPath: string): Promise<{ text: string; location: string }> {
  const info = (await getJson<WorkdayDetail>(`${workdayBase(slug).api}${externalPath}`)).jobPostingInfo;
  const places = [info?.location, ...(info?.additionalLocations ?? [])].filter(Boolean) as string[];
  const country = info?.country?.descriptor;
  // The list often says just "Best" or "3 Locations": add the country so location filters can
  // match. It's the primary location's country, so only that one gets it ("Vancouver" isn't in the US).
  const location = places.map((p, i) => (i === 0 && country && !p.includes(country) ? `${p}, ${country}` : p)).join(" | ");
  return { text: clip(htmlToText(info?.jobDescription ?? "")), location };
}

/** A Workday posting URL as source slug + posting path, e.g. for aggregator links. */
export function workdayFromUrl(url: string): { slug: string; path: string } | null {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith(".myworkdayjobs.com")) return null;
    const segments = u.pathname.split("/").filter(Boolean);
    const at = segments.findIndex((s) => !/^[a-z]{2}-[A-Z]{2}$/.test(s)); // skip a locale like en-US
    if (at < 0 || segments[at + 1] !== "job") return null;
    return { slug: `${u.hostname.toLowerCase()}/${segments[at]}`, path: `/${segments.slice(at + 1).join("/")}` };
  } catch {
    return null;
  }
}

/** Number of open postings on a Workday site, from one request (Add source shows it). */
export async function workdayTotal(slug: string): Promise<number> {
  const { api } = workdayBase(slug);
  const res = await fetch(`${api}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({ limit: 1, offset: 0, searchText: "", appliedFacets: {} }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${api}/jobs`);
  return ((await res.json()) as { total?: number }).total ?? 0;
}

export const workday: Adapter = {
  list: ({ slug, company_name: company }, terms) => fetchWorkday(slug, company, terms),
  boardUrl: (s) => `https://${s}`,
  posting: {
    // Workday pages render in the browser, so the page itself has no text: its API has it.
    // Also for Workday links found on an aggregator.
    claims: (url, ats) => ats === "workday" || workdayFromUrl(url) !== null,
    read: async (job, source) => {
      const wd = source.ats === "workday" ? { slug: source.slug, path: job.external_id } : workdayFromUrl(job.url)!;
      const { text, location } = await fetchWorkdayPosting(wd.slug, wd.path);
      return { text, location: location || undefined };
    },
    addsLocation: true, // lists say "Best" or "3 Locations"
  },
};
