import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, countryName, htmlToText, looksRemote } from "./text";

// --- Traffit (Polish ATS: <company>.traffit.com) ----------------------------------------------

interface TraffitPost {
  id: number;
  url: string;
  valid_start?: string;
  options?: Record<string, string>;
  advert?: {
    name?: string;
    values?: { field_id: string; value: string }[];
    locations?: { locality?: string; region1?: string; iso?: string }[];
  };
}

async function fetchTraffit(host: string, company: string): Promise<FetchedJob[]> {
  const posts = await getJson<TraffitPost[]>(`https://${host}/public/job_posts/published`);
  return posts.map((p) => {
    const places = [...new Set((p.advert?.locations ?? []).map((l) => [l.locality, countryName(l.iso?.toUpperCase())].filter(Boolean).join(", ")).filter(Boolean))];
    const location = places.join(" | ") || p.options?.x_location || "";
    const text = (p.advert?.values ?? [])
      .filter((v) => typeof v.value === "string" && /<|\s/.test(v.value) && v.value.length > 40)
      .map((v) => htmlToText(v.value))
      .join("\n\n");
    const remote = looksRemote(location) || /zdaln|remote/i.test(JSON.stringify(p.options ?? {}));
    return {
      external_id: String(p.id),
      title: (p.advert?.name ?? "").trim(),
      company,
      location,
      remote,
      url: p.url,
      description: clip(text),
      compensation: null,
      posted_at: p.valid_start ? new Date(p.valid_start.replace(" ", "T") + "Z").toISOString() : null,
    };
  });
}

export const traffit: Adapter = {
  list: ({ slug, company_name: company }) => fetchTraffit(slug, company),
  boardUrl: (s) => `https://${s}/career/`,
};
