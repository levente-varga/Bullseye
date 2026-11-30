import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { clip, decodeEntities, htmlToText, remoteWhere, xmlTag } from "./text";

// A public, free feed, "partial" (it only shows recent ads), so ads that drop out aren't closed.
// We Work Remotely: remote jobs, mostly US; RSS of the latest ads. Slug: a category feed
// (e.g. "remote-full-stack-programming-jobs"), or "all" for every category.
async function fetchWeWorkRemotely(): Promise<FetchedJob[]> {
  // Every category: the whole feed is ~100 recent ads; followers' filters do the rest.
  const url = "https://weworkremotely.com/remote-jobs.rss";
  const xml = await (await get(url, "application/rss+xml")).text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map((item) => {
    const link = xmlTag(item, "link");
    // Titles read "Company: Role".
    const full = decodeEntities(xmlTag(item, "title"));
    const i = full.indexOf(": ");
    const region = decodeEntities(xmlTag(item, "region"));
    const country = decodeEntities(xmlTag(item, "country"));
    const pub = xmlTag(item, "pubDate");
    return {
      external_id: xmlTag(item, "guid") || link,
      title: (i > 0 ? full.slice(i + 2) : full).trim(),
      company: i > 0 ? full.slice(0, i).trim() : "Unknown company",
      location: remoteWhere([country || region].filter((x) => x && !/anywhere in the world/i.test(x))),
      remote: true,
      url: link,
      description: clip(htmlToText(decodeEntities(xmlTag(item, "description")))),
      compensation: null,
      posted_at: pub ? new Date(pub).toISOString() : null,
    };
  });
}

export const weworkremotely: Adapter = {
  list: () => fetchWeWorkRemotely(),
  boardUrl: () => "https://weworkremotely.com/",
};
