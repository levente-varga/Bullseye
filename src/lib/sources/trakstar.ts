import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { clip, decodeEntities, htmlToText, looksRemote, xmlTag } from "./text";

// --- Trakstar Hire, formerly Recruiterbox (<company>.hire.trakstar.com) ------------------------
// Each careers site publishes an RSS feed of its openings (/jobfeeds/<company>).

async function fetchTrakstar(slug: string, company: string): Promise<FetchedJob[]> {
  const xml = await (await get(`https://${slug}.hire.trakstar.com/jobfeeds/${slug}`, "application/rss+xml")).text();
  return (xml.match(/<item>[\s\S]*?<\/item>/g) ?? []).map((item) => {
    const link = decodeEntities(xmlTag(item, "link"));
    const location = decodeEntities(
      xmlTag(item, "job:location") || [xmlTag(item, "job:city"), xmlTag(item, "job:state"), xmlTag(item, "job:country")].filter(Boolean).join(", "),
    );
    const pub = xmlTag(item, "pubDate");
    return {
      external_id: xmlTag(item, "guid") || link,
      title: decodeEntities(xmlTag(item, "title")),
      company,
      location,
      remote: looksRemote(location) || /remote/i.test(xmlTag(item, "job:is_remote") || xmlTag(item, "job:remote")),
      url: link,
      description: clip(htmlToText(xmlTag(item, "description"))),
      compensation: null,
      posted_at: pub && !Number.isNaN(Date.parse(pub)) ? new Date(pub).toISOString() : null,
    };
  });
}

export const trakstar: Adapter = {
  list: ({ slug, company_name: company }) => fetchTrakstar(slug, company),
  boardUrl: (s) => `https://${s}.hire.trakstar.com/`,
};
