import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get, getJson } from "./http";
import { clip, countryName, htmlToText, looksRemote } from "./text";

// --- Comeet (careers pages with COMEET.init) -----------------------------------------------------
// Slug: the careers page that embeds Comeet, e.g. "careers.overwolf.com". The page's
// COMEET.init gives a public token and the company uid for Comeet's documented careers API,
// which lists every position with its details (description, responsibilities, requirements).
interface ComeetPosition {
  uid: string;
  name: string;
  url_active_page?: string | null;
  url_comeet_hosted_page?: string | null;
  location?: { name?: string | null; city?: string | null; country?: string | null } | null;
  workplace_type?: string | null;
  time_updated?: string | null;
  details?: { name: string; value: string | null }[] | null;
}

/** The token and company uid from a page's COMEET.init (also when it sits in escaped JSON). */
export function comeetConfig(html: string): { token: string; uid: string } | null {
  const plain = html.replace(/\\+"/g, '"');
  const token = plain.match(/COMEET\.init\(\{[^}]*?"token"\s*:\s*"([A-Z0-9]+)"/i)?.[1];
  const uid = plain.match(/COMEET\.init\(\{[^}]*?"company-uid"\s*:\s*"([A-Z0-9.]+)"/i)?.[1];
  return token && uid ? { token, uid } : null;
}

/** Comeet's links carry a source tag ("?src=LinkedIn"): not ours to pass on. */
const withoutSrc = (link: string) => {
  try {
    const u = new URL(link);
    u.searchParams.delete("src");
    return u.toString();
  } catch {
    return link;
  }
};

async function fetchComeet(slug: string, company: string): Promise<FetchedJob[]> {
  const page = /^https?:\/\//.test(slug) ? slug : `https://${slug}`;
  const cfg = comeetConfig(await (await get(page, "text/html")).text());
  if (!cfg) throw new Error("Comeet: no COMEET.init token on the careers page (site changed?)");
  const positions = await getJson<ComeetPosition[]>(
    `https://www.comeet.co/careers-api/2.0/company/${encodeURIComponent(cfg.uid)}/positions?token=${encodeURIComponent(cfg.token)}&details=true`,
  );
  return positions.map((p) => {
    const l = p.location ?? {};
    const place = [l.city || l.name, countryName(l.country)].filter(Boolean).join(", ");
    const remote = /remote/i.test(p.workplace_type ?? "") || looksRemote(place);
    const text = (p.details ?? [])
      .filter((d) => d.value)
      .map((d) => `${d.name}\n${htmlToText(String(d.value))}`)
      .join("\n\n");
    return {
      external_id: p.uid,
      title: p.name.trim(),
      company,
      location: remote && !/remote/i.test(place) ? [place, "Remote"].filter(Boolean).join(" / ") : place,
      remote,
      url: withoutSrc(p.url_active_page || p.url_comeet_hosted_page || page),
      description: clip(text),
      compensation: null,
      posted_at: p.time_updated ?? null,
    };
  });
}

export const comeet: Adapter = {
  list: ({ slug, company_name: company }) => fetchComeet(slug, company),
  boardUrl: (s) => (/^https?:\/\//.test(s) ? s : `https://${s}`),
};
