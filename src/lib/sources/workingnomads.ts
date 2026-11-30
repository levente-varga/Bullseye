import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, remoteWhere } from "./text";

// A public, free feed, "partial" (it only shows recent ads), so ads that drop out aren't closed.
// Working Nomads: a small curated remote board; its public feed is the latest ~40 ads.
interface WorkingNomadsJob {
  url: string;
  title: string;
  description?: string;
  company_name?: string;
  location?: string;
  pub_date?: string;
}

async function fetchWorkingNomads(): Promise<FetchedJob[]> {
  const jobs = await getJson<WorkingNomadsJob[]>("https://www.workingnomads.com/api/exposed_jobs/");
  return jobs
    .filter((j) => j.url && j.title)
    .map((j) => ({
      external_id: j.url,
      title: j.title.trim(),
      company: j.company_name?.trim() || "Unknown company",
      location: remoteWhere((j.location ?? "").split(/,\s*/)),
      remote: true,
      url: j.url,
      description: clip(htmlToText(j.description ?? "")),
      compensation: null,
      posted_at: j.pub_date ? new Date(j.pub_date).toISOString() : null,
    }));
}

export const workingnomads: Adapter = {
  list: () => fetchWorkingNomads(),
  boardUrl: () => "https://www.workingnomads.com/jobs",
};
