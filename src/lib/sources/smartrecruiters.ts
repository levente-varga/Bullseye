import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText } from "./text";

// --- SmartRecruiters ----------------------------------------------------------

interface SrPosting {
  id: string;
  name: string;
  releasedDate?: string;
  company?: { identifier: string; name: string };
  location?: { fullLocation?: string; city?: string; country?: string; remote?: boolean; hybrid?: boolean };
}

async function fetchSmartRecruiters(company: string, name: string, country: string | null): Promise<FetchedJob[]> {
  const out: FetchedJob[] = [];
  const base = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company)}/postings`;
  for (let offset = 0; offset < 2000; offset += 100) {
    const q = new URLSearchParams({ limit: "100", offset: String(offset) });
    if (country) q.set("country", country.toLowerCase());
    const page = await getJson<{ content: SrPosting[]; totalFound: number }>(`${base}?${q}`);
    for (const j of page.content) {
      out.push({
        external_id: j.id,
        title: j.name.trim(),
        company: name,
        location: j.location?.fullLocation ?? [j.location?.city, j.location?.country].filter(Boolean).join(", "),
        remote: Boolean(j.location?.remote || j.location?.hybrid),
        url: `https://jobs.smartrecruiters.com/${company}/${j.id}`,
        description: "", // the list API has no description; fetched for new postings only
        compensation: null,
        posted_at: j.releasedDate ?? null,
      });
    }
    if (offset + 100 >= page.totalFound) break;
  }
  return out;
}

/** Description for one SmartRecruiters posting (detail API). */
export async function fetchSmartRecruitersDescription(company: string, id: string): Promise<string> {
  const d = await getJson<{ jobAd?: { sections?: Record<string, { title?: string; text?: string }> } }>(
    `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company)}/postings/${encodeURIComponent(id)}`,
  );
  const s = d.jobAd?.sections ?? {};
  return clip(
    ["jobDescription", "qualifications", "additionalInformation", "companyDescription"]
      .map((k) => s[k])
      .filter((x) => x?.text)
      .map((x) => `${x!.title ?? ""}\n${htmlToText(x!.text!)}`)
      .join("\n\n"),
  );
}

export const smartrecruiters: Adapter = {
  list: ({ slug, company_name: company, country }) => fetchSmartRecruiters(slug, company, country),
  boardUrl: (s) => `https://jobs.smartrecruiters.com/${s}`,
  posting: {
    claims: (_url, ats) => ats === "smartrecruiters",
    read: async (job, source) => ({ text: await fetchSmartRecruitersDescription(source.slug, job.external_id) }),
  },
};
