import type { Adapter } from "./adapter";
import { readTextAndLocation } from "./page";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { htmlToText, looksRemote } from "./text";

// --- Jobvite (jobs.jobvite.com/<company>) ------------------------------------------------------
// The careers page lists every job in a table (title link, location); posting pages have
// structured data for the text.

async function fetchJobvite(slug: string, company: string): Promise<FetchedJob[]> {
  const html = await (await get(`https://jobs.jobvite.com/${encodeURIComponent(slug)}/jobs`, "text/html")).text();
  const out = new Map<string, FetchedJob>();
  for (const row of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
    const link = row.match(/<td class="jv-job-list-name">\s*<a href="([^"]*\/job\/([A-Za-z0-9]+))"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const location = htmlToText(row.match(/<td class="jv-job-list-location">([\s\S]*?)<\/td>/)?.[1] ?? "").replace(/\s+/g, " ").trim();
    out.set(link[2], {
      external_id: link[2],
      title: htmlToText(link[3]).trim(),
      company,
      location,
      remote: looksRemote(location),
      url: new URL(link[1], "https://jobs.jobvite.com").toString(),
      description: "", // from the posting page
      compensation: null,
      posted_at: null,
    });
  }
  if (!out.size && !/jv-job-list|no (current )?(openings|jobs)/i.test(html)) throw new Error("Jobvite: no job list on the careers page (layout changed?)");
  return [...out.values()];
}

export const jobvite: Adapter = {
  list: ({ slug, company_name: company }) => fetchJobvite(slug, company),
  boardUrl: (s) => `https://jobs.jobvite.com/${s}/jobs`,
  posting: {
    // Lists name the city only (or nothing): the posting's structured data adds the country.
    claims: (url) => /^https:\/\/jobs\.jobvite\.com\//.test(url),
    read: readTextAndLocation,
    addsLocation: true,
  },
};
