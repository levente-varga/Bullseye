import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, looksRemote, perTerm } from "./text";

// --- Oracle Recruiting Cloud (Oracle HCM "Candidate Experience" sites) ------------------------
// Slug: "<host>/<site number>", e.g. "eeho.fa.us2.oraclecloud.com/CX_45001". The site's own
// public REST API is searched by role (large employers list thousands of jobs).

const ORACLE_PAGE = 25;

const ORACLE_MAX_PAGES = 4;

interface OracleReq {
  Id: string;
  Title: string;
  PostedDate?: string | null;
  PrimaryLocation?: string | null;
  PrimaryLocationCountry?: string | null;
  WorkplaceType?: string | null;
  ShortDescriptionStr?: string | null;
  secondaryLocations?: { Name?: string }[];
}

function oracleSite(slug: string): { host: string; site: string } {
  const [host, site] = slug.split("/");
  return { host, site };
}

async function oraclePage(slug: string, term: string | null, offset: number) {
  const { host, site } = oracleSite(slug);
  const finder = [`siteNumber=${site}`, `limit=${ORACLE_PAGE}`, `offset=${offset}`, "sortBy=POSTING_DATES_DESC", term ? `keyword=${JSON.stringify(term)}` : ""]
    .filter(Boolean)
    .join(",");
  const d = await getJson<{ items?: { TotalJobsCount?: number; requisitionList?: OracleReq[] }[] }>(
    `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;${encodeURIComponent(finder).replace(/%3D/g, "=").replace(/%2C/g, ",")}`,
  );
  const item = d.items?.[0];
  return { reqs: item?.requisitionList ?? [], total: item?.TotalJobsCount ?? 0 };
}

async function fetchOracle(slug: string, company: string, terms?: string[]): Promise<FetchedJob[]> {
  const { host, site } = oracleSite(slug);
  return perTerm(terms, async (term) => {
    const out: FetchedJob[] = [];
    for (let page = 0; page < ORACLE_MAX_PAGES; page++) {
      const { reqs, total } = await oraclePage(slug, term, page * ORACLE_PAGE);
      for (const r of reqs) {
        const places = [...new Set([r.PrimaryLocation ?? "", ...(r.secondaryLocations ?? []).map((l) => l.Name ?? "")].filter(Boolean))];
        out.push({
          external_id: r.Id,
          title: r.Title.trim(),
          company,
          location: places.join(" | "),
          remote: /remote/i.test(r.WorkplaceType ?? "") || places.some(looksRemote),
          url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${r.Id}`,
          description: "", // from the job's details
          compensation: null,
          posted_at: r.PostedDate ? new Date(r.PostedDate).toISOString() : null,
        });
      }
      if (reqs.length < ORACLE_PAGE || (page + 1) * ORACLE_PAGE >= total) break;
    }
    return out;
  });
}

/**
 * An Oracle site behind a company's own domain (jobs.ef.com): its pages load from the
 * Oracle host and name the site number. The slug, "<oracle host>/<site>", or null.
 */
export function oracleFromPage(html: string): string | null {
  const host = html.match(/https:\/\/([a-z0-9.-]+\.oraclecloud\.com)(?::443)?\/hcm(?:RestApi|UI)\//i)?.[1];
  const site = html.match(/siteNumber=["']?(CX_\d+)/i)?.[1];
  return host && site ? `${host.toLowerCase()}/${site}` : null;
}

/** Number of jobs on an Oracle careers site (Add board shows it). */
export async function oracleTotal(slug: string): Promise<number> {
  return (await oraclePage(slug, null, 0)).total;
}

/** "eeho.fa.us2.oraclecloud.com/CX_45001" from any page of an Oracle careers site, or null. */
export function oracleSlug(url: string): string | null {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith(".oraclecloud.com")) return null;
    const site = u.pathname.match(/\/CandidateExperience\/[a-z]{2}(?:-[A-Za-z]{2})?\/sites\/([A-Za-z0-9_]+)/)?.[1];
    return site ? `${u.hostname.toLowerCase()}/${site}` : null;
  } catch {
    return null;
  }
}

/** An Oracle job's description, from its details in the same API. */
export async function fetchOracleDescription(slug: string, id: string): Promise<{ text: string; location?: string }> {
  const { host, site } = oracleSite(slug);
  const d = await getJson<{ items?: Record<string, string | null>[] }>(
    `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${encodeURIComponent(id)}%22,siteNumber=${site}`,
  );
  const r = d.items?.[0];
  if (!r) throw new Error(`Oracle: no details for job ${id}`);
  const text = [r.ExternalDescriptionStr, r.ExternalResponsibilitiesStr, r.ExternalQualificationsStr, r.CorporateDescriptionStr]
    .filter((x): x is string => Boolean(x))
    .map(htmlToText)
    .join("\n\n");
  return { text: clip(text), location: r.PrimaryLocation ?? undefined };
}

export const oracle: Adapter = {
  list: ({ slug, company_name: company }, terms) => fetchOracle(slug, company, terms),
  boardUrl: (s) => {
    const [host, site] = s.split("/");
    return `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/jobs`;
  },
  posting: {
    // The job's details in the same API have the text.
    claims: (_url, ats) => ats === "oracle",
    read: (job, source) => fetchOracleDescription(source.slug, job.external_id),
  },
};
