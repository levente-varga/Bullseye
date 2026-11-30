import type { Ats, FetchedJob } from "../types";
import type { Adapter, Described, ListSource, Strict } from "./adapter";
import { USER_AGENT, requestCount } from "./http";
import { apple } from "./apple";
import { arbeitnow } from "./arbeitnow";
import { ashby } from "./ashby";
import { avature } from "./avature";
import { bamboohr } from "./bamboohr";
import { berlinstartupjobs } from "./berlinstartupjobs";
import { breezy } from "./breezy";
import { comeet } from "./comeet";
import { cornerstone } from "./cornerstone";
import { eightfold } from "./eightfold";
import { gem } from "./gem";
import { greenhouse } from "./greenhouse";
import { haileyhr } from "./haileyhr";
import { hibob } from "./hibob";
import { himalayas } from "./himalayas";
import { hitmarker } from "./hitmarker";
import { homerun } from "./homerun";
import { inrecruiting } from "./inrecruiting";
import { jazzhr } from "./jazzhr";
import { jobindex } from "./jobindex";
import { jobsch } from "./jobsch";
import { jobtech } from "./jobtech";
import { jobvite } from "./jobvite";
import { jobylon } from "./jobylon";
import { join } from "./join";
import { landingjobs } from "./landingjobs";
import { lever } from "./lever";
import { magnetme } from "./magnetme";
import { manatal } from "./manatal";
import { medel } from "./medel";
import { oracle } from "./oracle";
import { personio } from "./personio";
import { phenom } from "./phenom";
import { pinpoint } from "./pinpoint";
import { radancy } from "./radancy";
import { recruitee } from "./recruitee";
import { remoteok } from "./remoteok";
import { rippling } from "./rippling";
import { smartrecruiters } from "./smartrecruiters";
import { softgarden } from "./softgarden";
import { successfactors } from "./successfactors";
import { swedengamejobs } from "./swedengamejobs";
import { taleo } from "./taleo";
import { teamtailor } from "./teamtailor";
import { traffit } from "./traffit";
import { trakstar } from "./trakstar";
import { weworkremotely } from "./weworkremotely";
import { workable } from "./workable";
import { workday } from "./workday";
import { workingnomads } from "./workingnomads";
import { workwithindies } from "./workwithindies";

/**
 * Every job source Bullseye reads, one adapter per file in this folder (see adapter.ts).
 * Typed by Ats, so a new source type that isn't registered here doesn't compile.
 *
 * Order matters for one thing only: the first adapter whose `posting.claims` accepts a
 * posting reads it. Those come first, most specific first; the rest follow A to Z.
 */
export const ADAPTERS: Record<Ats, Adapter> = {
  // Claim postings (by the source's type, or by link, also when an aggregator lists them).
  smartrecruiters,
  workday,
  rippling,
  eightfold,
  oracle,
  taleo,
  bamboohr,
  haileyhr,
  radancy,
  landingjobs,
  hitmarker,
  avature,
  apple,
  jobylon,
  personio,
  join,
  jobvite,
  softgarden,
  jazzhr,
  magnetme,
  // Lists that carry the text (or whose postings the generic page reader handles).
  arbeitnow,
  ashby,
  berlinstartupjobs,
  breezy,
  comeet,
  cornerstone,
  gem,
  greenhouse,
  hibob,
  himalayas,
  homerun,
  inrecruiting,
  jobindex,
  jobsch,
  jobtech,
  lever,
  manatal,
  medel,
  phenom,
  pinpoint,
  recruitee,
  remoteok,
  successfactors,
  swedengamejobs,
  teamtailor,
  traffit,
  trakstar,
  weworkremotely,
  workable,
  workingnomads,
  workwithindies,
};

const ALL = Object.values(ADAPTERS);

/**
 * Fetches a source's current listings. `terms` are the searches for searchable sources
 * (ATS_INFO[ats].searchable), built from their followers' target roles; without them,
 * those fetch their newest listings.
 */
export function fetchBoard(source: ListSource, terms?: string[]): Promise<FetchedJob[]> {
  return ADAPTERS[source.ats].list(source, terms);
}

/**
 * Fetches a source's listings and counts the HTTP requests it made (retries included),
 * which the Sources page shows as what the source costs to run.
 */
export async function fetchBoardCounted(source: ListSource, terms?: string[]): Promise<{ jobs: FetchedJob[]; requests: number }> {
  const counter = { n: 0 };
  const jobs = await requestCount.run(counter, () => fetchBoard(source, terms));
  return { jobs, requests: counter.n };
}

/** The board's page for people. */
export const boardUrl = (ats: Ats, slug: string) => ADAPTERS[ats].boardUrl(slug);

/** The adapter that reads this posting, if any: by its link, or the listing source's type. */
const claimant = (url: string, ats?: Ats) => ALL.find((a) => a.posting?.claims(url, ats))?.posting;

/** Reads a posting through the system it belongs to; null when none claims it (use the generic page reader). */
export function readPosting(
  job: { external_id: string; url: string },
  source: { ats: Ats; slug: string },
  strict: Strict,
): Promise<Described> | null {
  return claimant(job.url, source.ats)?.read(job, source, strict) ?? null;
}

/**
 * Whether a listing's real location comes with its posting, so the location filter has to
 * wait: Workday lists say "Best" or "3 Locations", Jobylon lists name the city only.
 */
export const locationNeedsDetail = (url: string) => Boolean(claimant(url)?.addsLocation);

/** Whether a listing's company is guessed from its link, so the posting's own replaces it. */
export const companyFromPosting = (url: string) => Boolean(claimant(url)?.namesCompany);

/** Whether a custom domain runs a Teamtailor (/jobs.rss) or Recruitee (/api/offers/) career site. */
export async function probeHost(host: string): Promise<"teamtailor" | "recruitee" | null> {
  const ok = async (path: string, type: RegExp) => {
    try {
      const res = await fetch(`https://${host}${path}`, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(8_000),
      });
      return res.ok && type.test(res.headers.get("content-type") ?? "");
    } catch {
      return false;
    }
  };
  if (await ok("/jobs.rss", /xml/)) return "teamtailor";
  if (await ok("/api/offers/", /json/)) return "recruitee";
  return null;
}
