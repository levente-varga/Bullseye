import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get, getJson, sleep } from "./http";
import { clip, htmlToText, looksRemote, perTerm } from "./text";

// --- Eightfold (careers sites of Netflix, Ericsson and other large employers) -------------
// Slug: the careers site host, e.g. "jobs.ericsson.com". Two APIs, both allowed by these
// sites' robots.txt: the newer /api/pcsx (Ericsson) and the older /api/apply/v2 (Netflix);
// each site enables one. Both page 10 jobs at a time and take a search query, so the site
// is searched for its followers' target roles, a few pages per role, spaced out (they
// rate-limit quick runs). Each job's details (same API) have the description.

const EIGHTFOLD_PAGE = 10;

const EIGHTFOLD_MAX_PAGES = 5;

const EIGHTFOLD_SPACING_MS = 3_000;

 // Netflix answered 429 at 2 s

interface EightfoldPosition {
  id: number;
  name: string;
  posting_name?: string;
  locations?: string[];
  location?: string;
  positionUrl?: string;
  postedTs?: number;
  t_create?: number;
  workLocationOption?: string;
  work_location_option?: string;
  jobDescription?: string;
  job_description?: string;
}

/** "Los Gatos,California,United States of America" → "Los Gatos, California, United States of America" */
const eightfoldPlace = (s: string) => s.split(",").map((p) => p.trim()).filter(Boolean).join(", ");

/**
 * The domain the newer API wants. Each site names it in its careers page ("domain=…": e.g.
 * telekom-growthhub.com for growthhub.telekom.com, morganstanley.com for
 * morganstanley.eightfold.ai). When the page can't be read (some sites answer servers
 * differently), a guess: "<company>.com" on an eightfold.ai host, else the host's last two
 * labels. Only a domain read from the page is remembered, so a failed read is retried.
 */
const eightfoldDomains = new Map<string, string>();

async function eightfoldDomain(host: string): Promise<string> {
  const known = eightfoldDomains.get(host);
  if (known) return known;
  try {
    const html = await (await get(`https://${host}/careers`, "text/html", 15_000)).text();
    const named = html.match(/[?&]domain=([a-z0-9.-]+\.[a-z]{2,})/i)?.[1]?.toLowerCase();
    if (named) {
      eightfoldDomains.set(host, named);
      return named;
    }
  } catch {
    // fall back to the guess below
  }
  return host.endsWith(".eightfold.ai") ? `${host.split(".")[0]}.com` : host.split(".").slice(-2).join(".");
}

type EightfoldApi = "pcsx" | "v2";

/** Which API a site has enabled: the newer one answers 200 with positions, else the older. */
async function eightfoldApi(host: string): Promise<EightfoldApi> {
  try {
    const d = await getJson<{ data?: { positions?: unknown[] } }>(
      `https://${host}/api/pcsx/search?domain=${await eightfoldDomain(host)}&query=&start=0`,
      15_000,
    );
    if (Array.isArray(d.data?.positions)) return "pcsx";
  } catch {
    // 403 "PCSX is not enabled": the older API
  }
  return "v2";
}

async function eightfoldPage(host: string, api: EightfoldApi, term: string | null, start: number) {
  const query = encodeURIComponent(term ?? "");
  if (api === "pcsx") {
    const d = await getJson<{ data?: { positions?: EightfoldPosition[]; count?: number } }>(
      `https://${host}/api/pcsx/search?domain=${await eightfoldDomain(host)}&query=${query}&start=${start}`,
    );
    return { positions: d.data?.positions ?? [], count: d.data?.count ?? 0 };
  }
  const d = await getJson<{ positions?: EightfoldPosition[]; count?: number }>(
    `https://${host}/api/apply/v2/jobs?query=${query}&start=${start}&num=${EIGHTFOLD_PAGE}`,
  );
  return { positions: d.positions ?? [], count: d.count ?? 0 };
}

async function fetchEightfold(host: string, company: string, terms?: string[]): Promise<FetchedJob[]> {
  const api = await eightfoldApi(host);
  return perTerm(terms, async (term) => {
    const out: FetchedJob[] = [];
    for (let page = 0; page < EIGHTFOLD_MAX_PAGES; page++) {
      await sleep(EIGHTFOLD_SPACING_MS);
      const { positions, count } = await eightfoldPage(host, api, term, page * EIGHTFOLD_PAGE);
      for (const p of positions) {
        const places = [...new Set((p.locations?.length ? p.locations : [p.location ?? ""]).map(eightfoldPlace).filter(Boolean))];
        const remote = places.some(looksRemote) || /remote/i.test(p.workLocationOption ?? p.work_location_option ?? "");
        const created = p.postedTs ?? p.t_create;
        out.push({
          external_id: String(p.id),
          title: (p.posting_name || p.name).trim(),
          company,
          location: places.join(" | "),
          remote,
          url: `https://${host}${p.positionUrl ?? `/careers/job/${p.id}`}`,
          description: "", // from the job's details
          compensation: null,
          posted_at: created ? new Date(created * 1000).toISOString() : null,
        });
      }
      if (positions.length < EIGHTFOLD_PAGE || (page + 1) * EIGHTFOLD_PAGE >= count) break;
    }
    return out;
  });
}

/** An Eightfold job's description, from its details in whichever API the site has. */
export async function fetchEightfoldDescription(host: string, id: string): Promise<{ text: string }> {
  let html: string | undefined;
  try {
    const d = await getJson<{ data?: EightfoldPosition }>(
      `https://${host}/api/pcsx/position_details?position_id=${encodeURIComponent(id)}&domain=${await eightfoldDomain(host)}`,
    );
    html = d.data?.jobDescription;
  } catch {
    html = (await getJson<EightfoldPosition>(`https://${host}/api/apply/v2/jobs/${encodeURIComponent(id)}`)).job_description;
  }
  if (!html) throw new Error("Eightfold: no description for this job");
  return { text: clip(htmlToText(html)) };
}

/** Number of jobs on an Eightfold careers site (Add board shows it). */
export async function eightfoldTotal(host: string): Promise<number> {
  return (await eightfoldPage(host, await eightfoldApi(host), null, 0)).count;
}

/** Whether a site runs Eightfold's careers API (Add board confirms a guess with it). */
export async function isEightfoldSite(host: string): Promise<boolean> {
  try {
    await eightfoldTotal(host);
    return true;
  } catch {
    return false;
  }
}

export const eightfold: Adapter = {
  list: ({ slug, company_name: company }, terms) => fetchEightfold(slug, company, terms),
  boardUrl: (s) => `https://${s}/careers`,
  posting: {
    // The job's entry in the careers API has the description.
    claims: (_url, ats) => ats === "eightfold",
    read: (job, source) => fetchEightfoldDescription(source.slug, job.external_id),
  },
};
