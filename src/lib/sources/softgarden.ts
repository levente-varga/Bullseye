import type { Adapter } from "./adapter";
import { readTextAndLocation } from "./page";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { decodeEntities, htmlToText, looksRemote } from "./text";

// --- softgarden (<company>.softgarden.io) ------------------------------------------------------
// The vacancies page lists every job (title link, city); posting pages have structured data.

async function fetchSoftgarden(host: string, company: string): Promise<FetchedJob[]> {
  const html = await (await get(`https://${host}/en/vacancies`, "text/html")).text();
  const out = new Map<string, FetchedJob>();
  for (const m of html.matchAll(/<div class="matchElement[^"]*" id="job_id_(\d+)">([\s\S]*?)(?=<div class="matchElement|<\/body>)/g)) {
    const [, id, block] = m;
    const link = block.match(/<a href="([^"]*\/job\/\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const cities = [...block.matchAll(/<span class="location-view-item">([\s\S]*?)<\/span>/g)].map((c) => htmlToText(c[1]).trim()).filter(Boolean);
    const location = [...new Set(cities)].join(" | ");
    const href = decodeEntities(link[1]).replace(/^\.\.\//, "/").replace(/[?&]jobDbPVId=\d+/, "");
    out.set(id, {
      external_id: id,
      title: htmlToText(link[2]).trim(),
      company,
      location,
      remote: looksRemote(location),
      url: new URL(href, `https://${host}/`).toString(),
      description: "", // from the posting page
      compensation: null,
      posted_at: null,
    });
  }
  if (!out.size && !/matchElement|no (current )?(vacancies|jobs)|keine/i.test(html)) throw new Error("softgarden: no job list on the vacancies page (layout changed?)");
  return [...out.values()];
}

export const softgarden: Adapter = {
  list: ({ slug, company_name: company }) => fetchSoftgarden(slug, company),
  boardUrl: (s) => `https://${s}/en/vacancies`,
  posting: {
    // Lists name the city only (or nothing): the posting's structured data adds the country.
    claims: (url) => /^https:\/\/[^/]+\.softgarden\.io\//.test(url),
    read: readTextAndLocation,
    addsLocation: true,
  },
};
