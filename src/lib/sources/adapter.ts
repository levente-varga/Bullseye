import type { FetchedJob, Source } from "../types";

/** What a source needs to list its jobs. */
export type ListSource = Pick<Source, "ats" | "slug" | "company_name" | "country" | "last_success_at">;

/** A posting's text, plus whatever the list didn't have right. */
export interface Described {
  text: string;
  location?: string;
  company?: string;
  remote?: boolean;
  title?: string;
}

/**
 * Set for companies' own pages behind aggregator links: page text only counts when the
 * page carries a real posting (see describe() in ../describe.ts). Null: any page text will do.
 */
export type Strict = { title?: string } | null;

/**
 * One job source (an ATS, a careers site or an aggregator). Each lives in its own file in
 * this folder and is registered in index.ts.
 */
export interface Adapter {
  /** The source's current listings. `terms` are searches, for sources that search (ATS_INFO.searchable). */
  list(source: ListSource, terms?: string[]): Promise<FetchedJob[]>;
  /** The board's page for people, linked from the Sources page. */
  boardUrl(slug: string): string;
  /**
   * How this system's postings are read, when a list lacks the text. A posting is claimed
   * by its link (also when an aggregator lists it) or, without one to tell, by the type
   * of the source that listed it. Unclaimed postings get the generic page reader.
   */
  posting?: {
    claims(url: string, ats?: Source["ats"]): boolean;
    read(job: { external_id: string; url: string }, source: Pick<Source, "ats" | "slug">, strict: Strict): Promise<Described>;
    /** The list's location is incomplete (city only, "3 Locations"): the location filter waits for the posting's. */
    addsLocation?: boolean;
    /** The list's company is a guess from the link: the posting's own replaces it. */
    namesCompany?: boolean;
  };
}
