import type { Adapter } from "./adapter";
import { describePage } from "./page";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { decodeEntities, unslug, xmlTag } from "./text";

// Hitmarker: games and esports jobs worldwide. Its job list and search load from
// /actions/, which robots.txt closes; its job sitemap (allowed) lists every posting,
// most recently changed first, 5,000 a page. The first page, limited to the last 30 days,
// is the fresh part. A link is the company and title run together with an id
// (hitmarker.net/jobs/playstation-developer-product-manager-staff-level-5732280), so the
// rough title includes the company's words; the posting's structured data has the real
// title, company, place and text, read once a posting passes someone's filters.
const HITMARKER_JOB = /^https:\/\/hitmarker\.net\/jobs\/([a-z0-9-]+)-(\d+)\/?$/;

export const isHitmarkerPosting = (url: string) => HITMARKER_JOB.test(url);

const HITMARKER_DAYS = 30;

async function fetchHitmarker(): Promise<FetchedJob[]> {
  const xml = await (await get("https://hitmarker.net/sitemap-jobs.xml/p1", "application/xml", 40_000)).text();
  const since = Date.now() - HITMARKER_DAYS * 86_400_000;
  const out = new Map<string, FetchedJob>();
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const url = decodeEntities(xmlTag(m[1], "loc"));
    const j = url.match(HITMARKER_JOB);
    const changed = Date.parse(xmlTag(m[1], "lastmod"));
    if (!j || out.has(j[2]) || (changed && changed < since)) continue;
    out.set(j[2], {
      external_id: j[2],
      title: unslug(j[1]), // company + title until the posting is read
      company: "", // from the posting
      location: "", // likewise
      remote: false,
      url,
      description: "",
      compensation: null,
      posted_at: null,
    });
  }
  if (!out.size) throw new Error("Hitmarker: no jobs in the sitemap");
  return [...out.values()];
}

export const hitmarker: Adapter = {
  list: () => fetchHitmarker(),
  boardUrl: () => "https://hitmarker.net/jobs",
  posting: {
    // The sitemap gives only the link; the posting's structured data has the title,
    // company, place and text.
    claims: isHitmarkerPosting,
    read: (job) => describePage(job.url),
    addsLocation: true,
    namesCompany: true,
  },
};
