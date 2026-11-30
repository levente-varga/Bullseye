import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, fromEpoch, htmlToText, remoteWhere, salary } from "./text";

// A public, free feed, "partial" (it only shows recent ads), so ads that drop out aren't closed.
// Remote OK: remote jobs, mostly US companies; the feed is the latest ~100 ads.
// Its terms ask for a link back to the Remote OK posting, which is the URL we store.
interface RemoteOkJob {
  id?: string;
  position?: string;
  company?: string;
  location?: string;
  description?: string;
  url?: string;
  epoch?: number;
  salary_min?: number;
  salary_max?: number;
}

async function fetchRemoteOk(): Promise<FetchedJob[]> {
  const data = await getJson<RemoteOkJob[]>("https://remoteok.com/api");
  return data
    .filter((j) => j.id && j.position && j.url) // the first entry is the legal notice
    .map((j) => ({
      external_id: String(j.id),
      title: j.position!.trim(),
      company: j.company?.trim() || "Unknown company",
      location: remoteWhere(j.location ? [j.location] : []),
      remote: true,
      url: j.url!,
      description: clip(htmlToText(j.description ?? "")),
      compensation: salary(j.salary_min, j.salary_max),
      posted_at: fromEpoch(j.epoch),
    }));
}

export const remoteok: Adapter = {
  list: () => fetchRemoteOk(),
  boardUrl: () => "https://remoteok.com/",
};
