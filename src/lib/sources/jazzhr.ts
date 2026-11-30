import type { Adapter } from "./adapter";
import { readTextAndLocation } from "./page";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { htmlToText, looksRemote } from "./text";

// --- JazzHR (<company>.applytojob.com) ---------------------------------------------------------
// The careers page lists every job (title link, location); posting pages have the text.

async function fetchJazzHr(slug: string, company: string): Promise<FetchedJob[]> {
  const base = `https://${slug}.applytojob.com`;
  const html = await (await get(`${base}/apply`, "text/html")).text();
  const out = new Map<string, FetchedJob>();
  for (const m of html.matchAll(/<li class="list-group-item">([\s\S]*?)<\/li>\s*(?=<li class="list-group-item">|<\/ul>)/g)) {
    const link = m[1].match(/<a href="([^"]*\/apply\/([A-Za-z0-9]+)\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const location = htmlToText(m[1].match(/fa-map-marker[^>]*><\/i>([\s\S]*?)<\/li>/)?.[1] ?? "").replace(/\s+/g, " ").trim();
    out.set(link[2], {
      external_id: link[2],
      title: htmlToText(link[3]).trim(),
      company,
      location,
      remote: looksRemote(location),
      url: new URL(link[1], base).toString(),
      description: "", // from the posting page
      compensation: null,
      posted_at: null,
    });
  }
  return [...out.values()];
}

export const jazzhr: Adapter = {
  list: ({ slug, company_name: company }) => fetchJazzHr(slug, company),
  boardUrl: (s) => `https://${s}.applytojob.com/apply`,
  posting: {
    // Lists name the city only (or nothing): the posting's structured data adds the country.
    claims: (url) => /^https:\/\/[^/]+\.applytojob\.com\//.test(url),
    read: readTextAndLocation,
    addsLocation: true,
  },
};
