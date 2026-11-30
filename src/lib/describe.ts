import type { Described } from "./sources/adapter";
import { readPosting } from "./sources";
import { describePage } from "./sources/page";
import type { Source } from "./types";

export { PostingClosedError, THIN_THRESHOLD } from "./sources/page";

/**
 * Finds a description for listings whose source doesn't include one (SmartRecruiters and
 * Workday lists, aggregator entries). Only runs for new listings that passed the
 * title/location filters, so each posting is fetched once.
 *
 * The system a posting belongs to reads it (its adapter's `posting`, see sources/), with
 * its real location, title or company when the list didn't have them right; any other
 * posting is read from its page (structured data first, then the page text).
 */
export async function describe(
  source: Pick<Source, "ats" | "slug">,
  job: { external_id: string; url: string },
  /**
   * structuredOnly: a page must carry a real posting (a known job system, or the page's
   * JobPosting data), not just text. For companies' own pages behind aggregator links,
   * where a careers page can show the same general text for every job.
   */
  opts: { structuredOnly?: boolean; title?: string } = {},
): Promise<Described> {
  const strict = opts.structuredOnly ? { title: opts.title } : null;
  return (await readPosting(job, source, strict)) ?? { text: (await describePage(job.url, strict)).text };
}
