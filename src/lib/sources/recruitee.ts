import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, looksRemote } from "./text";

// --- Recruitee (JSON API) -----------------------------------------------------
// Slug: the career site host, "<company>.recruitee.com" or a custom domain.

interface RecruiteeOffer {
  id: number;
  title: string;
  status?: string;
  careers_url: string;
  location?: string;
  locations?: { city?: string; name?: string; country?: string }[];
  remote?: boolean;
  hybrid?: boolean;
  description?: string;
  requirements?: string;
  published_at?: string;
  salary?: { min?: string | null; max?: string | null; period?: string; currency?: string } | null;
}

async function fetchRecruitee(host: string, company: string): Promise<FetchedJob[]> {
  const data = await getJson<{ offers: RecruiteeOffer[] }>(`https://${host}/api/offers/`);
  return data.offers
    .filter((o) => !o.status || o.status === "published")
    .map((o) => {
      const places = (o.locations ?? []).map((l) => [l.city || l.name, l.country].filter(Boolean).join(", ")).filter(Boolean);
      const location = places.length ? [...new Set(places)].join(" | ") : (o.location ?? "");
      const s = o.salary;
      return {
        external_id: String(o.id),
        title: o.title.trim(),
        company,
        location,
        remote: Boolean(o.remote) || looksRemote(location),
        url: o.careers_url,
        description: clip([o.description, o.requirements].filter(Boolean).map((h) => htmlToText(h!)).join("\n\n")),
        compensation: s && (s.min || s.max) ? `${s.min ?? "?"}–${s.max ?? "?"} ${s.currency ?? ""} per ${s.period ?? "year"}`.trim() : null,
        posted_at: o.published_at ? new Date(o.published_at.replace(" UTC", "Z").replace(" ", "T")).toISOString() : null,
      };
    });
}

export const recruitee: Adapter = {
  list: ({ slug, company_name: company }) => fetchRecruitee(slug, company),
  boardUrl: (s) => `https://${s}`,
};
