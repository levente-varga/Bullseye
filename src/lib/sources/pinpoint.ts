import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, looksRemote } from "./text";

// --- Pinpoint (JSON feed) -----------------------------------------------------------
// Slug: the career site host, "<company>.pinpointhq.com".

interface PinpointPosting {
  id: string;
  title: string;
  url: string;
  description?: string | null;
  key_responsibilities?: string | null;
  key_responsibilities_header?: string | null;
  skills_knowledge_expertise?: string | null;
  skills_knowledge_expertise_header?: string | null;
  benefits?: string | null;
  benefits_header?: string | null;
  workplace_type?: string | null;
  location?: { city?: string | null; name?: string | null; province?: string | null } | null;
  compensation_visible?: boolean;
  compensation_minimum?: number | null;
  compensation_maximum?: number | null;
  compensation_currency?: string | null;
  compensation_frequency?: string | null;
}

async function fetchPinpoint(host: string, company: string): Promise<FetchedJob[]> {
  const data = await getJson<{ data: PinpointPosting[] }>(`https://${host}/postings.json`);
  return data.data.map((j) => {
    const l = j.location ?? {};
    // `name` is the location's label: a country or region, or just "Remote".
    const location = [l.city, l.name && l.name !== l.city ? l.name : null].filter(Boolean).join(", ");
    const section = (header: string | null | undefined, html: string | null | undefined) =>
      html ? `${header ? `${header}\n` : ""}${htmlToText(html)}` : "";
    const pay =
      j.compensation_visible && (j.compensation_minimum || j.compensation_maximum)
        ? `${j.compensation_minimum ?? "?"}–${j.compensation_maximum ?? "?"} ${j.compensation_currency ?? ""} ${j.compensation_frequency ?? ""}`.trim()
        : null;
    return {
      external_id: String(j.id),
      title: j.title.trim(),
      company,
      location,
      remote: j.workplace_type === "remote" || j.workplace_type === "hybrid" || looksRemote(location),
      url: j.url,
      description: clip(
        [
          section(null, j.description),
          section(j.key_responsibilities_header, j.key_responsibilities),
          section(j.skills_knowledge_expertise_header, j.skills_knowledge_expertise),
          section(j.benefits_header, j.benefits),
        ]
          .filter(Boolean)
          .join("\n\n"),
      ),
      compensation: pay,
      posted_at: null, // the feed has no publish date
    };
  });
}

export const pinpoint: Adapter = {
  list: ({ slug, company_name: company }) => fetchPinpoint(slug, company),
  boardUrl: (s) => `https://${s}`,
};
