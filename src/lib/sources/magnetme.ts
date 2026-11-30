import type { Adapter } from "./adapter";
import { describePage } from "./page";
import type { FetchedJob } from "../types";
import { getJson } from "./http";

// Magnet.me: jobs, traineeships and internships in the Netherlands and Belgium, mostly for
// students and graduates. Its public API lists live postings (filtered, 100 a page) but
// not company names: those, and the description, come from the posting page later.
// Slug: filter parameters, e.g. "jobFunctions=IT"; empty means "jobFunctions=IT".
const MAGNETME_PAGE = 100;

/** All live postings (~27,000): Magnet.me has no text search, only fixed job categories. */
const MAGNETME_MAX_PAGES = 400;

interface MagnetOpportunity {
  id: number;
  name: string;
  remote?: boolean;
  publishedAt?: string | null;
  geolocation?: { city?: string; translatedCountry?: string; country?: string } | null;
}

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function fetchMagnetMe(): Promise<FetchedJob[]> {
  const params = new URLSearchParams({ state: "PUBLISHED" });
  params.set("limit", String(MAGNETME_PAGE));
  const out: FetchedJob[] = [];
  for (let page = 0; page < MAGNETME_MAX_PAGES; page++) {
    params.set("offset", String(page * MAGNETME_PAGE));
    const data = await getJson<{ data?: MagnetOpportunity[]; totalSize?: number }>(`https://magnet.me/api/opportunities?${params}`);
    const rows = data.data ?? [];
    for (const o of rows) {
      const g = o.geolocation ?? {};
      const place = [g.city, g.translatedCountry || g.country].filter(Boolean).join(", ");
      out.push({
        external_id: String(o.id),
        title: o.name.trim(),
        company: "", // filled in from the posting page
        location: o.remote ? [place, "Remote"].filter(Boolean).join(" / ") : place,
        remote: Boolean(o.remote),
        url: `https://magnet.me/en/opportunity/${o.id}/${slugify(o.name) || "opportunity"}`,
        description: "",
        compensation: null,
        posted_at: o.publishedAt ?? null,
      });
    }
    if (rows.length < MAGNETME_PAGE || (page + 1) * MAGNETME_PAGE >= (data.totalSize ?? 0)) break;
  }
  return out;
}

export const magnetme: Adapter = {
  list: () => fetchMagnetMe(),
  boardUrl: () => "https://magnet.me/en/opportunities",
  posting: {
    // The API has no company names; the list already has the full location ("Utrecht,
    // Netherlands"), which the page would shorten to a country code.
    claims: (url) => /^https:\/\/magnet\.me\/en\/opportunity\//.test(url),
    read: async (job, _source, strict) => {
      const { text, company } = await describePage(job.url, strict);
      return { text, company };
    },
  },
};
