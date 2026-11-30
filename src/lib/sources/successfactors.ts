import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get, sleep } from "./http";
import { clip, countryName, decodeEntities, htmlToText, looksRemote, perTerm, xmlTag } from "./text";

// --- SAP SuccessFactors career sites (Volvo Group and other large employers) ---------------
// Slug: the career site host, e.g. "jobs.volvogroup.com". Its search pages list 100 jobs
// each (title, link, location); searched for the followers' target roles, a few pages per
// role. (robots.txt keeps bots out of /services/, where its RSS lives.) The job pages'
// structured data has the description.

const SF_PAGE = 100;

const SF_MAX_PAGES = 3;

const SF_SPACING_MS = 1_000;

/** "Ji'nan, CN, 250102" → "Ji'nan, China": country codes named, postal codes dropped. */
function sfPlace(raw: string): string {
  return raw
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p && !/^\d[\d\s-]*$/.test(p))
    .map((p) => (/^[A-Z]{2}$/.test(p) ? countryName(p) : p))
    .join(", ");
}

/**
 * Newer sites (e.g. Canon Production Printing) fill their search page with JavaScript from
 * /services/, which robots.txt closes. Those still publish every job in the Google Jobs
 * feed at /sitemap_index.xml (allowed): title, link, id and the full description. Sites
 * that never set locations say "DefaultSFJobLocation"; that's dropped, and the place is
 * left to the description (the filter lets unknown locations through to scoring).
 */
const SF_DEFAULT_LOCATION = /DefaultSFJobLocation/i;

async function fetchSuccessFactorsFeed(host: string, company: string): Promise<FetchedJob[]> {
  const xml = await (await get(`https://${host}/sitemap_index.xml`, "application/xml")).text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.flatMap((item) => {
    const link = decodeEntities(xmlTag(item, "link"));
    const id = xmlTag(item, "g:id") || link.match(/\/(\d+)\/?$/)?.[1];
    if (!id || !link) return [];
    const location = SF_DEFAULT_LOCATION.test(xmlTag(item, "g:location")) ? "" : sfPlace(decodeEntities(xmlTag(item, "g:location")));
    return [
      {
        external_id: id,
        // "Junior Software Engineer (Venlo, NL)": the place in brackets is the location field.
        title: decodeEntities(xmlTag(item, "title")).replace(/\s*\([^()]*\)\s*$/, "").trim(),
        company,
        location,
        remote: looksRemote(location),
        url: link,
        description: clip(htmlToText(xmlTag(item, "description"))),
        compensation: null,
        posted_at: null,
      },
    ];
  });
}

/** Whether a search page lists its jobs in the page itself (older Career Site Builder). */
const sfListsInPage = (html: string) => html.includes('<tr class="data-row"') || /of <b>\d+<\/b>/.test(html);

/** Whether some XML is a SuccessFactors Google Jobs feed: items with g:id linking to /job/…/<id>/. */
export const isSuccessFactorsFeed = (xml: string) => /<g:id>\d+<\/g:id>/.test(xml) && /<link>[^<]*\/job\/[^<]+\/\d+\/<\/link>/.test(xml);

/** The search page, or null when it's refused (some sites' bot defence) or fails. */
async function sfSearchPage(host: string): Promise<string | null> {
  try {
    return await (await get(`https://${host}/search/?q=&startrow=0`, "text/html")).text();
  } catch {
    return null;
  }
}

async function fetchSuccessFactors(host: string, company: string, terms?: string[]): Promise<FetchedJob[]> {
  const probe = await sfSearchPage(host);
  if (!probe || !sfListsInPage(probe)) return fetchSuccessFactorsFeed(host, company);
  let first = false; // the probe above was the first request
  return perTerm(terms, async (term) => {
    const out: FetchedJob[] = [];
    for (let page = 0; page < SF_MAX_PAGES; page++) {
      if (!first) await sleep(SF_SPACING_MS);
      first = false;
      const params = new URLSearchParams({ q: term ?? "", startrow: String(page * SF_PAGE) });
      const html = await (await get(`https://${host}/search/?${params}`, "text/html")).text();
      const rows = html.split(/<tr class="data-row"/).slice(1);
      for (const row of rows) {
        const a = row.match(/<a[^>]+href="(\/job\/[^"]+\/(\d+)\/)"[^>]*>([\s\S]*?)<\/a>/);
        if (!a) continue;
        const loc = row.match(/<span class="jobLocation">([\s\S]*?)<\/span>/)?.[1] ?? "";
        const location = sfPlace(decodeEntities(loc.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " "));
        out.push({
          external_id: a[2],
          title: decodeEntities(a[3].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim(),
          company,
          location,
          remote: looksRemote(location),
          url: `https://${host}${decodeEntities(a[1])}`,
          description: "", // from the job page's structured data
          compensation: null,
          posted_at: null,
        });
      }
      const total = Number(html.match(/of <b>(\d+)<\/b>/)?.[1] ?? 0);
      if (rows.length < SF_PAGE || (page + 1) * SF_PAGE >= total) break;
    }
    return out;
  });
}

/** Whether a page comes from a SuccessFactors career site (Career Site Builder). */
export const isSuccessFactorsPage = (html: string) => /rmkcdn\.successfactors|jobs2web|sfjobs/i.test(html);

/** Number of jobs on a SuccessFactors career site, from one search page (Add board shows it). */
export async function successFactorsTotal(host: string): Promise<number> {
  const html = await sfSearchPage(host);
  if (html && sfListsInPage(html)) return Number(html.match(/of <b>(\d+)<\/b>/)?.[1] ?? 0);
  return (await fetchSuccessFactorsFeed(host, "")).length;
}

export const successfactors: Adapter = {
  list: ({ slug, company_name: company }, terms) => fetchSuccessFactors(slug, company, terms),
  boardUrl: (s) => `https://${s}/search/`,
};
