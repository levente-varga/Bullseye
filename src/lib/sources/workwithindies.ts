import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { get } from "./http";
import { decodeEntities, looksRemote, remoteWhere } from "./text";

// A public, free feed, "partial" (it only shows recent ads), so ads that drop out aren't closed.
// Work With Indies: jobs at indie game studios worldwide. No API: the job cards are in
// the home page's HTML (all of them, ~100). Descriptions come from each posting page.
async function fetchWorkWithIndies(): Promise<FetchedJob[]> {
  const html = await (await get("https://www.workwithindies.com/", "text/html")).text();
  const cards = [...html.matchAll(/<a[^>]+href="(\/careers\/[^"]+)"[^>]*class="job-card[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
  if (!cards.length) throw new Error("Work With Indies: no job cards found (site layout changed?)");
  const text = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, "")).trim();
  return cards.map(([, path, body]) => {
    const mobile = body.match(/class="job-link-mobile">([\s\S]*)/)?.[1] ?? body;
    const title = text(mobile.match(/class="text-block-14">([\s\S]*?)<\/div>/)?.[1] ?? "");
    const small = [...mobile.matchAll(/class="job-card-text-smol">([\s\S]*?)<\/div>/g)].map((m) => text(m[1])).filter((t) => t !== "|");
    const [company = "Unknown studio", place = ""] = small;
    // The card says "to work from <place>" for remote roles, "to join their team in <place>" otherwise.
    const remote = /class="job-card-text">to work from/.test(body) || looksRemote(place);
    const url = `https://www.workwithindies.com${path}`;
    return {
      external_id: path.replace("/careers/", ""),
      title,
      company,
      location: remote ? remoteWhere([place]) : place,
      remote,
      url,
      description: "", // fetched from the posting page later
      compensation: null,
      posted_at: null,
    };
  }).filter((j) => j.title);
}

export const workwithindies: Adapter = {
  list: () => fetchWorkWithIndies(),
  boardUrl: () => "https://www.workwithindies.com/",
};
