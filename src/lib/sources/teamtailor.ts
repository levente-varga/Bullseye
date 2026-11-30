import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { clip, decodeEntities, htmlToText, xmlTag } from "./text";

// --- Teamtailor (RSS) --------------------------------------------------------

async function fetchTeamtailor(host: string, company: string): Promise<FetchedJob[]> {
  const xml = await (await get(`https://${host}/jobs.rss`, "application/rss+xml")).text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map((item) => {
    const link = xmlTag(item, "link");
    const locations = [...item.matchAll(/<tt:name>([\s\S]*?)<\/tt:name>/g)].map((m) => decodeEntities(m[1].trim()));
    const remoteStatus = xmlTag(item, "remoteStatus");
    const pub = xmlTag(item, "pubDate");
    return {
      external_id: xmlTag(item, "guid") || link,
      title: decodeEntities(xmlTag(item, "title")),
      company,
      location: locations.join(" | "),
      remote: remoteStatus === "fully" || remoteStatus === "hybrid",
      url: link,
      description: clip(htmlToText(xmlTag(item, "description"))),
      compensation: null,
      posted_at: pub ? new Date(pub).toISOString() : null,
    };
  });
}

export const teamtailor: Adapter = {
  list: ({ slug, company_name: company }) => fetchTeamtailor(slug, company),
  boardUrl: (s) => `https://${s}/jobs`,
};
