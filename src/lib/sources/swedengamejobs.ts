import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";

// --- Sweden Game Jobs (aggregator) ---------------------------------------------

interface SgjJob {
  id: string;
  title: string;
  externalUrl: string;
  externalId?: string;
  createdAt?: string;
  cities?: string[];
  category?: string;
  company?: { name?: string };
}

async function fetchSwedenGameJobs(): Promise<FetchedJob[]> {
  const html = await (await get("https://www.swedengamejobs.com/", "text/html")).text();
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Sweden Game Jobs: page data not found (site layout changed?)");
  type Query = { queryKey: unknown; state: { data: unknown } };
  const queries: Query[] = JSON.parse(m[1])?.props?.pageProps?.trpcState?.json?.queries ?? [];
  const q = queries.find((x) => JSON.stringify(x.queryKey).includes("getAll"));
  const jobs = q?.state?.data;
  if (!Array.isArray(jobs)) throw new Error("Sweden Game Jobs: job list not found (site layout changed?)");
  return (jobs as SgjJob[])
    .filter((j) => j.externalUrl && j.title)
    .map((j) => {
      const cities = (j.cities ?? []).filter(Boolean);
      return {
        external_id: j.id,
        title: j.title.trim(),
        company: j.company?.name ?? "Unknown studio",
        location: cities.length ? cities.map((c) => (/remote/i.test(c) ? c : `${c}, Sweden`)).join(" | ") : "Sweden",
        remote: cities.some((c) => /remote/i.test(c)),
        url: j.externalUrl,
        description: "", // aggregator has no description; fetched from the original posting later
        compensation: null,
        posted_at: j.createdAt ?? null,
      };
    });
}

export const swedengamejobs: Adapter = {
  list: () => fetchSwedenGameJobs(),
  boardUrl: () => "https://www.swedengamejobs.com/",
};
