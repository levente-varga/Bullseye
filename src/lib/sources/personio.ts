import type { Adapter } from "./adapter";
import { readTextAndLocation } from "./page";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { clip, decodeEntities, htmlToText, looksRemote, xmlTag } from "./text";

// --- Personio (XML feed) ------------------------------------------------------
// Slug: the career site host, e.g. "personio.jobs.personio.de" (also .com).

async function fetchPersonio(host: string, company: string): Promise<FetchedJob[]> {
  let xml: string;
  try {
    xml = await (await get(`https://${host}/xml?language=en`, "application/xml")).text();
  } catch (e) {
    // A company can switch the XML feed off (404): read its careers page instead.
    if (e instanceof Error && e.message.startsWith("404 ")) return fetchPersonioPage(host, company);
    throw e;
  }
  const positions = xml.match(/<position>[\s\S]*?<\/position>/g) ?? [];
  return positions.map((p) => {
    const id = xmlTag(p, "id");
    // <office> appears once at the top, and again inside <additionalOffices>.
    const offices = [...new Set([...p.matchAll(/<office>([\s\S]*?)<\/office>/g)].map((m) => decodeEntities(m[1].trim())))];
    const sections = [...p.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/g)].map((m) => {
      const name = decodeEntities(xmlTag(m[1], "name"));
      return `${name}\n${htmlToText(xmlTag(m[1], "value"))}`;
    });
    const created = xmlTag(p, "createdAt");
    const location = offices.join(" | ");
    return {
      external_id: id,
      title: decodeEntities(xmlTag(p, "name")),
      company,
      location,
      remote: looksRemote(location),
      url: `https://${host}/job/${id}?language=en`,
      description: clip(sections.join("\n\n")),
      compensation: null,
      posted_at: created ? new Date(created).toISOString() : null,
    };
  });
}

/**
 * A Personio careers page, for companies with the XML feed switched off: each job is a
 * link with its title and first location (matched on Personio's stable class names, not
 * the generated ones). Descriptions come from the job pages' structured data later.
 */
async function fetchPersonioPage(host: string, company: string): Promise<FetchedJob[]> {
  const html = await (await get(`https://${host}/?language=en`, "text/html")).text();
  const out = new Map<string, FetchedJob>();
  for (const card of html.split(/<a [^>]*class="[^"]*\bjob-box\b/).slice(1)) {
    const id = card.match(/^[^>]*href="\/job\/(\d+)/)?.[1];
    const title = card.match(/class="[^"]*\bjb-title\b[^"]*"[^>]*>([\s\S]*?)<\/h3>/)?.[1];
    if (!id || !title || out.has(id)) continue;
    const location = decodeEntities(card.match(/class="[^"]*jobMetaText[^"]*"[^>]*>([\s\S]*?)</)?.[1] ?? "").trim();
    out.set(id, {
      external_id: id,
      title: decodeEntities(title.replace(/<[^>]+>/g, "")).trim(),
      company,
      location,
      remote: looksRemote(location),
      url: `https://${host}/job/${id}?language=en`,
      description: "",
      compensation: null,
      posted_at: null,
    });
  }
  if (!out.size && !/jobs-group|job-box/.test(html)) throw new Error("Personio: no XML feed and no jobs found on the careers page");
  return [...out.values()];
}

/** A Personio job link. Read from a careers page, its list location is a city only. */
export const isPersonioPosting = (url: string) => /\.jobs\.personio\.(?:de|com)\/job\/\d+/i.test(url);

export const personio: Adapter = {
  list: ({ slug, company_name: company }) => fetchPersonio(slug, company),
  boardUrl: (s) => `https://${s}`,
  posting: {
    // Read from a careers page, the list names the city only: the posting adds the country.
    claims: isPersonioPosting,
    read: readTextAndLocation,
    addsLocation: true,
  },
};
