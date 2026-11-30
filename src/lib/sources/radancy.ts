import type { Adapter } from "./adapter";
import { describePage } from "./page";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { decodeEntities, unslug } from "./text";

// --- Radancy / TalentBrew (careers sites of IKEA and other large employers) ------------------
// Slug: "<host>/<lang>", e.g. "jobs.ikea.com/en". The site's sitemap lists every job (one
// request; robots.txt keeps bots out of /search-jobs/, so its search isn't used). Links read
// /<lang>/job/<city>/<title-slug>/<org id>/<job id>: a rough title and the city, enough for
// the title filter; the posting's structured data has the real title, location and text.

/** A Radancy job link: /<lang>/job/<city>/<title>/<org id>/<job id>. */
const RADANCY_JOB = /^https?:\/\/[^/]+\/([a-z]{2}(?:-[a-z]{2})?)\/job\/([^/]+)\/([^/]+)\/\d+\/(\d+)\/?$/i;

export const isRadancyPosting = (url: string) => RADANCY_JOB.test(url);

async function fetchRadancy(slug: string, company: string): Promise<FetchedJob[]> {
  const [host, lang = "en"] = slug.split("/");
  const xml = await (await get(`https://${host}/sitemap.xml`, "application/xml", 40_000)).text();
  const out = new Map<string, FetchedJob>();
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const url = decodeEntities(m[1]).trim();
    const j = url.match(RADANCY_JOB);
    if (!j || j[1].toLowerCase() !== lang.toLowerCase() || out.has(j[4])) continue;
    const city = unslug(j[2]);
    out.set(j[4], {
      external_id: j[4],
      title: unslug(j[3]), // replaced by the posting's own title when it's described
      company,
      location: city, // the country comes with the posting page
      remote: false,
      url,
      description: "",
      compensation: null,
      posted_at: null,
    });
  }
  if (!out.size && !/<urlset/i.test(xml)) throw new Error("Radancy: no sitemap with jobs found");
  return [...out.values()];
}

/** A Radancy careers site's base ("<host>/<lang>") from a page of it, or null. */
export function radancyBase(url: URL, html: string): string | null {
  if (!/tbcdn\.talentbrew\.com|radancy|talentbrew/i.test(html)) return null;
  const lang = url.pathname.match(/^\/([a-z]{2}(?:-[a-z]{2})?)\//i)?.[1] ?? "en";
  return `${url.hostname.toLowerCase()}/${lang.toLowerCase()}`;
}

export const radancy: Adapter = {
  list: ({ slug, company_name: company }) => fetchRadancy(slug, company),
  boardUrl: (s) => `https://${s}`,
  posting: {
    // The link only gives a rough title and the city; the posting's structured data has
    // the real title, the full location and the text.
    claims: isRadancyPosting,
    read: async (job, _source, strict) => {
      const { text, location, title } = await describePage(job.url, strict);
      return { text, location, title };
    },
    addsLocation: true,
  },
};
