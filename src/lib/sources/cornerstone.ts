import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get, postJson, sleep } from "./http";
import { countryName, looksRemote } from "./text";

// --- Cornerstone OnDemand (<corp>.csod.com) -----------------------------------------------------
// Slug: "<corp>.csod.com/<career site id>", e.g. "nintendoeurope.csod.com/1". The careers page
// hands every visitor a token (csod.context) for Cornerstone's job search API; the list has a
// summary only, and each posting's page carries the full text as JobPosting data. robots.txt
// asks for 10 seconds between requests.
const CSOD_DELAY_MS = 10_000;

const CSOD_PAGE = 100;

export const isCornerstonePosting = (url: string) => /^https:\/\/[a-z0-9-]+\.csod\.com\/ux\/ats\/careersite\/\d+\/home\/requisition\/\d+/i.test(url);

async function fetchCornerstone(slug: string, company: string): Promise<FetchedJob[]> {
  const [host, site = "1"] = slug.split("/");
  const corp = host.split(".")[0];
  const html = await (await get(`https://${host}/ux/ats/careersite/${site}/home?c=${encodeURIComponent(corp)}`, "text/html")).text();
  const raw = html.match(/csod\.context=(\{.*?\});/)?.[1];
  if (!raw) throw new Error("Cornerstone: no page context with a token (site layout changed?)");
  const ctx = JSON.parse(raw) as { token: string; endpoints: { cloud: string }; cultureID?: number; cultureName?: string };
  const out: FetchedJob[] = [];
  for (let page = 1; page <= 20; page++) {
    await sleep(CSOD_DELAY_MS);
    const d = await postJson<{ data?: { totalCount?: number; requisitions?: { requisitionId: number; displayJobTitle: string; postingEffectiveDate?: string; locations?: { city?: string; country?: string }[] }[] } }>(
      `${ctx.endpoints.cloud}rec-job-search/external/jobs`,
      {
        careerSiteId: Number(site), careerSitePageId: Number(site), pageNumber: page, pageSize: CSOD_PAGE,
        cultureId: ctx.cultureID ?? 1, cultureName: ctx.cultureName ?? "en-US", searchText: "",
        states: [], countryCodes: [], cities: [], placeID: "", radius: null, postingsWithinDays: null,
        customFieldCheckboxKeys: [], customFieldDropdowns: [], customFieldRadios: [],
      },
      undefined,
      { Authorization: `Bearer ${ctx.token}` },
    );
    const reqs = d.data?.requisitions ?? [];
    for (const r of reqs) {
      const location = (r.locations ?? []).map((l) => [l.city, countryName(l.country)].filter(Boolean).join(", ")).filter(Boolean).join(" | ");
      const [m, dd, y] = (r.postingEffectiveDate ?? "").split("/");
      out.push({
        external_id: String(r.requisitionId),
        title: r.displayJobTitle.trim(),
        company,
        location,
        remote: looksRemote(location),
        url: `https://${host}/ux/ats/careersite/${site}/home/requisition/${r.requisitionId}?c=${encodeURIComponent(corp)}`,
        description: "", // the posting page has the full text (JobPosting data)
        compensation: null,
        posted_at: y && m && dd ? new Date(Date.UTC(Number(y), Number(m) - 1, Number(dd))).toISOString() : null,
      });
    }
    if (reqs.length < CSOD_PAGE || out.length >= (d.data?.totalCount ?? 0)) break;
  }
  return out;
}

/** A Cornerstone careers-site link as its source slug ("<corp>.csod.com/<site id>"), or null. */
export function cornerstoneSlug(url: URL): string | null {
  if (!url.hostname.endsWith(".csod.com")) return null;
  const site = url.pathname.match(/\/ux\/ats\/careersite\/(\d+)\//)?.[1];
  return site ? `${url.hostname.toLowerCase()}/${site}` : null;
}

export const cornerstone: Adapter = {
  list: ({ slug, company_name: company }) => fetchCornerstone(slug, company),
  boardUrl: (s) => {
    const [host, site = "1"] = s.split("/");
    return `https://${host}/ux/ats/careersite/${site}/home?c=${host.split(".")[0]}`;
  },
};
