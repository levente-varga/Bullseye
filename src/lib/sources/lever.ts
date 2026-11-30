import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { getJson } from "./http";
import { clip, htmlToText, looksRemote } from "./text";

// --- Lever ------------------------------------------------------------------

interface LeverJob {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt?: number;
  workplaceType?: string;
  categories?: { location?: string; commitment?: string; team?: string };
  descriptionPlain?: string;
  lists?: { text: string; content: string }[];
  additionalPlain?: string;
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
}

async function fetchLever(slug: string, company: string): Promise<FetchedJob[]> {
  // Lever returns every posting with its full description in one response (800KB for
  // ~70 jobs), and it has taken anywhere from 2s to 15s+; 20s cut off real boards.
  // EU-hosted boards (jobs.eu.lever.co) have the slug "eu/<name>" and their own API host.
  const eu = slug.startsWith("eu/");
  const name = eu ? slug.slice(3) : slug;
  const data = await getJson<LeverJob[]>(
    `https://api${eu ? ".eu" : ""}.lever.co/v0/postings/${encodeURIComponent(name)}?mode=json`,
    60_000,
  );
  return data.map((j) => {
    const location = j.categories?.location ?? "";
    const lists = (j.lists ?? [])
      .map((l) => `${l.text}\n${htmlToText(l.content)}`)
      .join("\n\n");
    const s = j.salaryRange;
    return {
      external_id: j.id,
      title: j.text.trim(),
      company,
      location,
      remote: j.workplaceType === "remote" || looksRemote(location),
      url: j.hostedUrl,
      description: clip(
        [j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join("\n\n"),
      ),
      compensation:
        s && (s.min || s.max)
          ? `${s.min ?? "?"}–${s.max ?? "?"} ${s.currency ?? ""} ${s.interval ?? ""}`.trim()
          : null,
      posted_at: j.createdAt ? new Date(j.createdAt).toISOString() : null,
    };
  });
}

export const lever: Adapter = {
  list: ({ slug, company_name: company }) => fetchLever(slug, company),
  boardUrl: (s) => (s.startsWith("eu/") ? `https://jobs.eu.lever.co/${s.slice(3)}` : `https://jobs.lever.co/${s}`),
};
