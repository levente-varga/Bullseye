import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { clip, htmlToText } from "./text";

// --- Apple (jobs.apple.com) -------------------------------------------------------
// Apple's own careers site. No public API, but its search pages carry their results as
// page data (20 a page). The search can't narrow by role (common words match nearly
// every posting), so it's read newest first back to the last successful check; the
// followers' filters do the rest. Descriptions come from the posting pages' data.

const APPLE_BASE = "https://jobs.apple.com/en-us";

/** Read back to the last success minus this margin: postings can appear a little late. */
const APPLE_MARGIN_MS = 24 * 3_600_000;

/** How far back the first fetch reads. */
const APPLE_FIRST_WINDOW_MS = 14 * 24 * 3_600_000;

/** At most this many pages (20 postings each) per fetch. */
const APPLE_MAX_PAGES = 50;

interface ApplePosting {
  id: string;
  positionId: string;
  type?: string;
  postingTitle: string;
  transformedPostingTitle: string;
  postDateInGMT?: string;
  jobSummary?: string;
  homeOffice?: boolean | string;
  locations?: { name?: string; city?: string; countryName?: string }[];
  team?: { teamCode?: string };
}

/** The JSON a jobs.apple.com page embeds (React Router hydration data). */
function applePageData(html: string): { loaderData?: Record<string, unknown> } {
  const m = html.match(/window\.__staticRouterHydrationData = JSON\.parse\(("(?:[^"\\]|\\.)*")\);/);
  if (!m) throw new Error("Apple: page data not found (site layout changed?)");
  return JSON.parse(JSON.parse(m[1]));
}

/** "Cupertino, United States of America"; a country-level location is just the country. */
const applePlace = (l: { name?: string; city?: string; countryName?: string }) =>
  [...new Set([l.name || l.city, l.countryName].filter(Boolean))].join(", ");

const appleTrue = (v: unknown) => v === true || v === "True" || v === "true";

async function fetchApple(since: string | null | undefined): Promise<FetchedJob[]> {
  const stop = since ? Date.parse(since) - APPLE_MARGIN_MS : Date.now() - APPLE_FIRST_WINDOW_MS;
  const out = new Map<string, FetchedJob>();
  for (let page = 1; page <= APPLE_MAX_PAGES; page++) {
    const html = await (await get(`${APPLE_BASE}/search?sort=newest&page=${page}`, "text/html")).text();
    const search = applePageData(html).loaderData?.search as { searchResults?: ApplePosting[] } | undefined;
    const results = search?.searchResults ?? [];
    for (const r of results) {
      // Retail hiring pipelines link by position id, other roles by their job number.
      const id = r.type === "PIPE" ? r.positionId : r.id;
      if (out.has(id)) continue;
      const places = (r.locations ?? []).map(applePlace).filter(Boolean);
      const remote = appleTrue(r.homeOffice);
      const team = r.team?.teamCode ? `?team=${encodeURIComponent(r.team.teamCode)}` : "";
      out.set(id, {
        external_id: id,
        title: r.postingTitle.trim(),
        company: "Apple",
        location: [...new Set(places), remote ? "Remote" : ""].filter(Boolean).join(" | "),
        remote,
        url: `${APPLE_BASE}/details/${encodeURIComponent(id)}/${r.transformedPostingTitle}${team}`,
        description: "", // the summary is boilerplate; the posting page has the real text
        compensation: null,
        posted_at: r.postDateInGMT ?? null,
      });
    }
    const oldest = results.at(-1)?.postDateInGMT;
    if (results.length < 20 || (oldest && Date.parse(oldest) < stop)) break;
  }
  return [...out.values()];
}

/** A jobs.apple.com posting's text and locations, from its page data. */
export async function fetchAppleDescription(url: string): Promise<{ text: string; location?: string }> {
  const html = await (await get(url, "text/html")).text();
  const d = (applePageData(html).loaderData?.jobDetails as { jobsData?: Record<string, unknown> } | undefined)?.jobsData;
  if (!d) throw new Error("Apple: posting data not found");
  const part = (title: string, key: string) => (typeof d[key] === "string" && d[key] ? `${title}\n${htmlToText(String(d[key]))}` : "");
  const text = [
    part("Summary", "jobSummary"),
    part("Description", "description"),
    part("Responsibilities", "responsibilities"),
    part("Minimum qualifications", "minimumQualifications"),
    part("Preferred qualifications", "preferredQualifications"),
  ]
    .filter(Boolean)
    .join("\n\n");
  const locs = (d.locations as { name?: string; city?: string; countryName?: string }[] | undefined) ?? [];
  const location = [...new Set(locs.map(applePlace).filter(Boolean))].join(" | ");
  return { text: clip(text), location: location || undefined };
}

/** A jobs.apple.com link. */
export const isAppleUrl = (url: string) => /^https?:\/\/jobs\.apple\.com\//i.test(url);

/** Number of postings on Apple's careers site, from one request (Add board shows it). */
export async function appleTotal(): Promise<number> {
  const html = await (await get(`${APPLE_BASE}/search`, "text/html")).text();
  return (applePageData(html).loaderData?.search as { totalRecords?: number } | undefined)?.totalRecords ?? 0;
}

export const apple: Adapter = {
  list: ({ last_success_at }) => fetchApple(last_success_at),
  boardUrl: () => "https://jobs.apple.com/en-us/search?sort=newest",
  posting: {
    // The posting pages render in the browser; their page data has the text.
    claims: isAppleUrl,
    read: (job) => fetchAppleDescription(job.url),
  },
};
