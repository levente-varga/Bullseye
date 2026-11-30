import type { FetchedJob } from "../types";

/** Parsing and list helpers shared by the source adapters. */

const MAX_DESCRIPTION = 12_000;

export function htmlToText(html: string): string {
  return decodeEntities(
    decodeEntities(html) // Greenhouse double-encodes its HTML
      .replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const NAMED_ENTITIES: Record<string, string> = {
  mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
  bull: "•", middot: "·", euro: "€", pound: "£",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&(mdash|ndash|hellip|rsquo|lsquo|rdquo|ldquo|bull|middot|euro|pound);/g, (_, n: string) => NAMED_ENTITIES[n])
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

export const clip = (s: string) => s.slice(0, MAX_DESCRIPTION);

/**
 * Searchable aggregators run one search per term (built from their followers' target
 * roles, see search-terms.ts), or one newest-first fetch when there are no terms.
 * Results are merged by external id.
 */
export async function perTerm(terms: string[] | undefined, search: (term: string | null) => Promise<FetchedJob[]>): Promise<FetchedJob[]> {
  const out = new Map<string, FetchedJob>();
  for (const term of terms?.length ? terms : [null]) {
    for (const j of await search(term)) if (!out.has(j.external_id)) out.set(j.external_id, j);
  }
  return [...out.values()];
}

export const looksRemote = (s: string) => /\bremote\b/i.test(s);

/** The text inside the first <tag> of some XML (CDATA unwrapped). */
export function xmlTag(xml: string, tag: string): string {
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  if (!m) return "";
  return m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim();
}

/** "san-sebastian-de-los-reyes" → "San Sebastian De Los Reyes". */
export const unslug = (s: string) =>
  decodeURIComponent(s)
    .replace(/-+/g, " ")
    .trim()
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/** A Unix time in seconds as an ISO date; null when missing. */
export const fromEpoch = (v: unknown): string | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : null;
};

export function salary(min: unknown, max: unknown, currency?: string | null, period?: string | null): string | null {
  const lo = Number(min) || 0;
  const hi = Number(max) || 0;
  if (!lo && !hi) return null;
  const fmt = (n: number) => n.toLocaleString("en-US");
  const range = lo && hi && lo !== hi ? `${fmt(lo)}–${fmt(hi)}` : fmt(lo || hi);
  return [range, currency || "USD", period && period !== "annual" ? `/ ${period}` : null].filter(Boolean).join(" ");
}

/** "Remote" plus where it's open to: "Remote, worldwide" or "Remote (Sweden, Germany)". */
export function remoteWhere(places: string[]): string {
  const p = places.map((x) => x.trim()).filter(Boolean);
  return p.length ? `Remote (${p.join(", ")})` : "Remote, worldwide";
}

export const countryName = (code?: string | null) => {
  if (!code) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};
