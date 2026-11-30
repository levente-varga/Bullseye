import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { clip, decodeEntities, htmlToText, looksRemote, xmlTag } from "./text";

// --- Homerun (<company>.homerun.co) ------------------------------------------------------------
// The careers page links its Atom feed (feed.homerun.co/jobs_atom_<id>.xml), which has every
// job with its text.

async function fetchHomerun(host: string, company: string): Promise<FetchedJob[]> {
  const html = await (await get(`https://${host}/`, "text/html")).text();
  const feed = html.match(/https:\/\/feed\.homerun\.co\/[A-Za-z0-9_./-]+/)?.[0];
  if (!feed) throw new Error("Homerun: no job feed linked on the careers page");
  const xml = await (await get(feed, "application/atom+xml")).text();
  return (xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [])
    .map((entry) => {
      const url = entry.match(/<link[^>]+rel="alternate"[^>]+href="([^"]+)"/)?.[1] ?? entry.match(/<link[^>]+href="([^"]+)"/)?.[1] ?? "";
      // <location><name>Amsterdam</name></location>, one per office.
      const location = [...new Set([...entry.matchAll(/<location>([\s\S]*?)<\/location>/g)].map((l) => decodeEntities(htmlToText(xmlTag(l[1], "name") || l[1]).trim())).filter(Boolean))].join(" | ");
      const updated = xmlTag(entry, "published") || xmlTag(entry, "updated");
      return {
        external_id: xmlTag(entry, "id") || url,
        title: decodeEntities(xmlTag(entry, "title")),
        company,
        location,
        remote: looksRemote(location),
        url,
        description: clip(htmlToText(xmlTag(entry, "description") || xmlTag(entry, "content"))),
        compensation: null,
        posted_at: updated && !Number.isNaN(Date.parse(updated)) ? new Date(updated).toISOString() : null,
      };
    })
    .filter((j) => j.url && !/\/open\/?$/.test(j.url)); // the standing "open application"
}

export const homerun: Adapter = {
  list: ({ slug, company_name: company }) => fetchHomerun(slug, company),
  boardUrl: (s) => `https://${s}/`,
};
