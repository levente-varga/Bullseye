import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, looksRemote } from "./text";

// --- Ashby ------------------------------------------------------------------

interface AshbyJob {
  id: string;
  title: string;
  location?: string;
  secondaryLocations?: { location: string }[];
  isRemote?: boolean;
  isListed?: boolean;
  workplaceType?: string;
  jobUrl: string;
  descriptionPlain?: string;
  publishedAt?: string;
  compensation?: { compensationTierSummary?: string | null };
}

async function fetchAshby(slug: string, company: string): Promise<FetchedJob[]> {
  const data = await getJson<{ jobs: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`,
  );
  return data.jobs
    .filter((j) => j.isListed !== false)
    .map((j) => {
      const location = [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)]
        .filter(Boolean)
        .join(" | ");
      return {
        external_id: j.id,
        title: j.title.trim(),
        company,
        location,
        remote: Boolean(j.isRemote) || j.workplaceType === "Remote" || looksRemote(location),
        url: j.jobUrl,
        description: clip(j.descriptionPlain ?? ""),
        compensation: j.compensation?.compensationTierSummary ?? null,
        posted_at: j.publishedAt ?? null,
      };
    });
}

export const ashby: Adapter = {
  list: ({ slug, company_name: company }) => fetchAshby(slug, company),
  boardUrl: (s) => `https://jobs.ashbyhq.com/${s}`,
};
