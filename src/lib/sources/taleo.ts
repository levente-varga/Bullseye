import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get, postJson } from "./http";
import { clip, decodeEntities, htmlToText, looksRemote, perTerm } from "./text";

// --- Taleo (Oracle Taleo career sections) ------------------------------------------------------
// Slug: "<host>/<career section>", e.g. "careers.who.int/ex" or "acme.taleo.net/2". The career
// section's page names its job board ("portal=…"); its search endpoint takes a keyword.

const TALEO_PAGE = 25;

const TALEO_MAX_PAGES = 4;

const taleoPortals = new Map<string, string>();

function taleoSite(slug: string): { host: string; section: string } {
  const [host, section] = slug.split("/");
  return { host, section };
}

async function taleoPortal(slug: string): Promise<string> {
  const known = taleoPortals.get(slug);
  if (known) return known;
  const { host, section } = taleoSite(slug);
  const html = await (await get(`https://${host}/careersection/${section}/jobsearch.ftl?lang=en`, "text/html")).text();
  const portal = html.match(/[?&]portal=(\d+)/)?.[1];
  if (!portal) throw new Error("Taleo: no job board id on the career section page");
  taleoPortals.set(slug, portal);
  return portal;
}

interface TaleoReq {
  jobId: string;
  contestNo: string;
  column: string[];
  locationsColumns?: number[];
}

async function taleoPage(slug: string, term: string | null, pageNo: number) {
  const { host } = taleoSite(slug);
  const portal = await taleoPortal(slug);
  const d = await postJson<{ requisitionList?: TaleoReq[]; pagingData?: { totalCount?: number } }>(
    `https://${host}/careersection/rest/jobboard/searchjobs?lang=en&portal=${portal}`,
    {
      multilineEnabled: false,
      sortingSelection: { sortBySelectionParam: "3", ascendingSortingOrder: "false" }, // newest first
      fieldData: { fields: { KEYWORD: term ?? "", LOCATION: "" }, valid: true },
      filterSelectionParam: { searchFilterSelections: [] },
      advancedSearchFiltersSelectionParam: { searchFilterSelections: [] },
      pageNo,
    },
    undefined,
    // Taleo's search fails (500) without the visitor's time zone, which its page sends.
    { tz: "GMT+00:00", tzname: "UTC" },
  );
  return { reqs: d.requisitionList ?? [], total: d.pagingData?.totalCount ?? 0 };
}

/** Taleo locations read "Country-City" ("Ukraine-Kyiv"): turned into "Kyiv, Ukraine". */
function taleoPlace(raw: string): string {
  let list: string[];
  try {
    const parsed = JSON.parse(raw);
    list = Array.isArray(parsed) ? parsed.map(String) : [raw];
  } catch {
    list = [raw];
  }
  return list
    .map((p) => {
      const parts = p.split("-").map((x) => x.trim()).filter(Boolean);
      return parts.length > 1 ? [...parts.slice(1).reverse(), parts[0]].join(", ") : p.trim();
    })
    .filter(Boolean)
    .join(" | ");
}

async function fetchTaleo(slug: string, company: string, terms?: string[]): Promise<FetchedJob[]> {
  const { host, section } = taleoSite(slug);
  return perTerm(terms, async (term) => {
    const out: FetchedJob[] = [];
    for (let page = 1; page <= TALEO_MAX_PAGES; page++) {
      const { reqs, total } = await taleoPage(slug, term, page);
      for (const r of reqs) {
        const location = (r.locationsColumns ?? [1]).map((i) => taleoPlace(r.column[i] ?? "")).filter(Boolean).join(" | ");
        const posted = r.column.find((c) => /^[A-Z][a-z]{2} \d{1,2}, \d{4}/.test(c));
        out.push({
          external_id: r.contestNo || r.jobId,
          title: (r.column[0] ?? "").trim(),
          company,
          location,
          remote: looksRemote(location),
          url: `https://${host}/careersection/${section}/jobdetail.ftl?job=${encodeURIComponent(r.contestNo || r.jobId)}&lang=en`,
          description: "", // from the posting page
          compensation: null,
          posted_at: posted && !Number.isNaN(Date.parse(posted)) ? new Date(posted).toISOString() : null,
        });
      }
      if (reqs.length < TALEO_PAGE || page * TALEO_PAGE >= total) break;
    }
    return out;
  });
}

/** Number of jobs in a Taleo career section (Add board shows it). */
export async function taleoTotal(slug: string): Promise<number> {
  return (await taleoPage(slug, null, 1)).total;
}

/** "careers.who.int/ex" from a Taleo career section link (jobsearch.ftl, jobdetail.ftl…), or null. */
export function taleoSlug(url: string): string | null {
  try {
    const u = new URL(url);
    const section = u.pathname.match(/^\/careersection\/([^/]+)\/[a-z]+\.ftl$/i)?.[1];
    return section && section !== "rest" ? `${u.hostname.toLowerCase()}/${section}` : null;
  } catch {
    return null;
  }
}

export const isTaleoPosting = (url: string) => /\/careersection\/[^/]+\/jobdetail\.ftl/i.test(url);

/**
 * A Taleo job's text. The posting page renders it in the browser from a hidden field
 * ("initialHistory"): URL-encoded HTML chunks separated by "!|!"; the description is the
 * longest of them.
 */
export async function fetchTaleoDescription(url: string): Promise<{ text: string }> {
  const html = await (await get(url, "text/html")).text();
  const raw = html.match(/id="initialHistory"[^>]*value="([^"]*)"/)?.[1] ?? html.match(/value="([^"]*)"[^>]*id="initialHistory"/)?.[1];
  if (!raw) throw new Error("Taleo: no job text on the posting page");
  const chunks = decodeEntities(raw)
    .split("!|!")
    // Sequence by sequence: a stray "%" (as in "100%") would make decodeURIComponent throw.
    .map((c) => c.replace(/(?:%[0-9A-F]{2})+/gi, (seq) => {
      try {
        return decodeURIComponent(seq);
      } catch {
        return seq;
      }
    }));
  const best = chunks.reduce((a, b) => (b.length > a.length ? b : a), "");
  return { text: clip(htmlToText(best.replace(/!\*!/g, ""))) };
}

export const taleo: Adapter = {
  list: ({ slug, company_name: company }, terms) => fetchTaleo(slug, company, terms),
  boardUrl: (s) => {
    const [host, section] = s.split("/");
    return `https://${host}/careersection/${section}/jobsearch.ftl?lang=en`;
  },
  posting: {
    // The posting page renders its text from a hidden field.
    claims: isTaleoPosting,
    read: (job) => fetchTaleoDescription(job.url),
  },
};
