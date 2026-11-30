export type Ats =
  | "greenhouse"
  | "lever"
  | "ashby"
  | "teamtailor"
  | "smartrecruiters"
  | "personio"
  | "recruitee"
  | "workable"
  | "workday"
  | "pinpoint"
  | "jobylon"
  | "apple"
  | "avature"
  | "hibob"
  | "breezy"
  | "bamboohr"
  | "phenom"
  | "rippling"
  | "inrecruiting"
  | "successfactors"
  | "radancy"
  | "haileyhr"
  | "eightfold"
  | "oracle"
  | "taleo"
  | "gem"
  | "manatal"
  | "traffit"
  | "join"
  | "jobvite"
  | "softgarden"
  | "trakstar"
  | "homerun"
  | "jazzhr"
  | "cornerstone"
  | "comeet"
  | "medel"
  | "jobtech"
  | "swedengamejobs"
  | "himalayas"
  | "workingnomads"
  | "remoteok"
  | "weworkremotely"
  | "arbeitnow"
  | "workwithindies"
  | "jobindex"
  | "magnetme"
  | "berlinstartupjobs"
  | "landingjobs"
  | "jobsch"
  | "hitmarker";

/**
 * How a source type fetches its listings, which decides what it costs to run: requests,
 * time and load on the site (fetching is free; AI scoring is counted separately).
 */
export type FetchMode = "board" | "paged" | "feed" | "search" | "newest";

export const FETCH_MODES: Record<FetchMode, { label: string; how: string; watchable: boolean }> = {
  board: { label: "Whole", how: "The whole board in one request.", watchable: true },
  paged: { label: "Paged", how: "The full list, page by page: many requests for a big board.", watchable: false },
  feed: { label: "Feed", how: "A feed of recent postings: one request or a few.", watchable: true },
  search: { label: "Search", how: "One search per target role, a few pages each: grows with your roles.", watchable: false },
  newest: {
    label: "Newest first",
    how: "Reads the newest postings back to the last successful check: a few requests on a normal day.",
    watchable: true,
  },
};

/** How each source type is configured on the Sources page. */
/**
 * fetch: how it fetches (FETCH_MODES).
 * aggregator: lists other companies' jobs (runs after direct sources, never overrides them).
 * suggests: its links are mined for direct sources to suggest.
 * partial: only shows recent ads, so ads missing from it aren't closed.
 * fixedSlug: the source has nothing to configure; this is stored as its slug (every
 *   aggregator has one: it's followed from the catalog, not configured).
 * searchable: an aggregator fetched with searches built from its followers' target roles
 *   (search-terms.ts) instead of its whole board, which is too big to fetch.
 * defaultName: the name used when the form leaves it empty.
 * blurb: one line on what it covers, for the Sources page.
 */
/**
 * How a source type is read, shown as a badge beside its brand on Sources:
 * - api:  a public data API (JSON)
 * - feed: an RSS/Atom/XML feed or a sitemap
 * - page: the web pages themselves (HTML, or the data embedded in them)
 * - key:  an API that needs the key or token the site hands every visitor
 */
export type Access = "api" | "feed" | "page" | "key";
export const ACCESS_INFO: Record<Access, { label: string; hint: string }> = {
  api: { label: "API", hint: "Read from a public data API" },
  feed: { label: "Feed", hint: "Read from an RSS/XML feed or sitemap" },
  page: { label: "Page", hint: "Read from the web pages themselves" },
  key: { label: "Key", hint: "Read from an API with the key the site gives every visitor" },
};
const ACCESS_GROUPS: Record<Access, Ats[]> = {
  api: [
    "greenhouse", "lever", "ashby", "smartrecruiters", "recruitee", "workable", "workday", "pinpoint", "breezy", "bamboohr",
    "rippling", "gem", "manatal", "traffit", "hibob", "eightfold", "oracle", "taleo", "jobtech", "himalayas", "workingnomads",
    "remoteok", "arbeitnow", "magnetme", "jobsch",
  ],
  feed: ["teamtailor", "personio", "radancy", "trakstar", "homerun", "weworkremotely", "jobindex", "berlinstartupjobs", "landingjobs", "hitmarker"],
  page: [
    "jobylon", "apple", "avature", "phenom", "inrecruiting", "haileyhr", "successfactors", "join", "jobvite", "softgarden", "jazzhr",
    "swedengamejobs", "workwithindies",
  ],
  key: ["cornerstone", "comeet", "medel"],
};
export const ATS_ACCESS = Object.fromEntries(
  (Object.entries(ACCESS_GROUPS) as [Access, Ats[]][]).flatMap(([access, list]) => list.map((a) => [a, access])),
) as Record<Ats, Access>;

export const ATS_INFO: Record<
  Ats,
  {
    label: string;
    slugLabel: string;
    slugExample: string;
    fetch: FetchMode;
    aggregator?: boolean;
    suggests?: boolean;
    partial?: boolean;
    fixedSlug?: string;
    searchable?: boolean;
    defaultName?: string;
    blurb?: string;
  }
> = {
  greenhouse: { fetch: "board", label: "Greenhouse", slugLabel: "Board slug or URL", slugExample: "job-boards.greenhouse.io/mojangab" },
  lever: { fetch: "board", label: "Lever", slugLabel: "Board slug or URL", slugExample: "jobs.lever.co/avalanchestudios" },
  ashby: { fetch: "board", label: "Ashby", slugLabel: "Board slug or URL", slugExample: "jobs.ashbyhq.com/voodoo" },
  teamtailor: { fetch: "board", label: "Teamtailor", slugLabel: "Career site domain", slugExample: "career.paradoxplaza.com" },
  smartrecruiters: { fetch: "paged", label: "SmartRecruiters", slugLabel: "Company identifier or URL", slugExample: "jobs.smartrecruiters.com/Ubisoft2" },
  personio: { fetch: "board", label: "Personio", slugLabel: "Career site URL", slugExample: "personio.jobs.personio.de" },
  recruitee: { fetch: "board", label: "Recruitee", slugLabel: "Career site URL", slugExample: "bunq.recruitee.com" },
  workable: { fetch: "board", label: "Workable", slugLabel: "Account or URL", slugExample: "apply.workable.com/huggingface" },
  workday: {
    fetch: "search",
    label: "Workday",
    slugLabel: "Careers site URL",
    slugExample: "philips.wd3.myworkdayjobs.com/jobs-and-careers",
    searchable: true,
    // Searched by role: a job missing from one fetch isn't closed.
    partial: true,
  },
  pinpoint: { fetch: "board", label: "Pinpoint", slugLabel: "Career site URL", slugExample: "workwithus.pinpointhq.com" },
  jobylon: { fetch: "board", label: "Jobylon", slugLabel: "Company id or a posting URL", slugExample: "emp.jobylon.com/companies/2986" },
  hibob: { fetch: "board", label: "HiBob", slugLabel: "Careers site URL", slugExample: "sumodigitalltd.careers.hibob.com" },
  breezy: { fetch: "board", label: "Breezy HR", slugLabel: "Careers site URL", slugExample: "turbulent.breezy.hr" },
  phenom: {
    fetch: "search",
    label: "Phenom",
    slugLabel: "Careers site URL",
    slugExample: "join.disneycareers.com/global/en",
    searchable: true,
    // Searched by role: a job missing from one fetch isn't closed.
    partial: true,
  },
  haileyhr: { fetch: "board", label: "HaileyHR", slugLabel: "Career site URL", slugExample: "thunderfulgames.careers.haileyhr.app" },
  radancy: { fetch: "board", label: "Radancy", slugLabel: "Careers site URL", slugExample: "jobs.ikea.com/en" },
  successfactors: {
    fetch: "search",
    label: "SuccessFactors",
    slugLabel: "Career site URL",
    slugExample: "jobs.volvogroup.com",
    searchable: true,
    // Searched by role: a job missing from one fetch isn't closed.
    partial: true,
  },
  inrecruiting: {
    fetch: "board",
    label: "InRecruiting",
    slugLabel: "Career page URL",
    slugExample: "inrecruitingfr.intervieweb.it/namcobandai/en/career",
  },
  rippling: { fetch: "board", label: "Rippling", slugLabel: "Job board URL", slugExample: "ats.rippling.com/kinetic-games-careers/jobs" },
  eightfold: {
    fetch: "search",
    label: "Eightfold",
    slugLabel: "Careers site URL",
    slugExample: "jobs.ericsson.com",
    searchable: true,
    // Searched by role: a job missing from one fetch isn't closed.
    partial: true,
  },
  oracle: {
    fetch: "search",
    label: "Oracle Recruiting",
    slugLabel: "Careers site URL",
    slugExample: "eeho.fa.us2.oraclecloud.com/CX_45001",
    searchable: true,
    // Searched by role: a job missing from one fetch isn't closed.
    partial: true,
  },
  taleo: {
    fetch: "search",
    label: "Taleo",
    slugLabel: "Career section URL",
    slugExample: "careers.who.int/ex",
    searchable: true,
    // Searched by role: a job missing from one fetch isn't closed.
    partial: true,
  },
  gem: { fetch: "board", label: "Gem", slugLabel: "Job board URL", slugExample: "jobs.gem.com/gem" },
  manatal: { fetch: "paged", label: "Manatal", slugLabel: "Career page URL", slugExample: "careers-page.com/manatal" },
  traffit: { fetch: "board", label: "Traffit", slugLabel: "Career site URL", slugExample: "kubo.traffit.com" },
  join: { fetch: "paged", label: "JOIN", slugLabel: "Company page URL", slugExample: "join.com/companies/join" },
  jobvite: { fetch: "board", label: "Jobvite", slugLabel: "Careers page URL", slugExample: "jobs.jobvite.com/egnyte" },
  softgarden: { fetch: "board", label: "softgarden", slugLabel: "Career site URL", slugExample: "softgarden.softgarden.io" },
  trakstar: { fetch: "feed", label: "Trakstar Hire", slugLabel: "Careers site URL", slugExample: "trakstar.hire.trakstar.com" },
  homerun: { fetch: "feed", label: "Homerun", slugLabel: "Careers site URL", slugExample: "acme.homerun.co" },
  jazzhr: { fetch: "board", label: "JazzHR", slugLabel: "Careers page URL", slugExample: "irongalaxy.applytojob.com" },
  cornerstone: { fetch: "board", label: "Cornerstone", slugLabel: "Careers site URL", slugExample: "nintendoeurope.csod.com/1" },
  comeet: { fetch: "board", label: "Comeet", slugLabel: "Careers page URL", slugExample: "careers.overwolf.com" },
  medel: { fetch: "board", label: "MED-EL careers", slugLabel: "—", slugExample: "jobs.medel.com", fixedSlug: "jobs.medel.com", defaultName: "MED-EL" },
  bamboohr: { fetch: "board", label: "BambooHR", slugLabel: "Careers site URL", slugExample: "blazinggriffin.bamboohr.com/careers" },
  avature: {
    fetch: "paged",
    label: "Avature",
    slugLabel: "Career site URL",
    slugExample: "jobs.ea.com/en_US/careers",
  },
  apple: {
    fetch: "newest",
    label: "Apple",
    slugLabel: "—",
    slugExample: "jobs.apple.com",
    fixedSlug: "apple",
    // Reads only recent postings, so one missing from them isn't closed.
    partial: true,
    defaultName: "Apple",
  },
  jobtech: {
    fetch: "search",
    label: "JobTech / Platsbanken (aggregator)",
    slugLabel: "—",
    slugExample: "platsbanken",
    aggregator: true,
    fixedSlug: "platsbanken",
    searchable: true,
    partial: true,
    defaultName: "Platsbanken (JobTech)",
    blurb: "Sweden's public job board, every employer",
  },
  swedengamejobs: {
    fetch: "board",
    label: "Sweden Game Jobs (aggregator)",
    slugLabel: "—",
    slugExample: "swedengamejobs.com",
    aggregator: true,
    suggests: true,
    fixedSlug: "swedengamejobs.com",
    defaultName: "Sweden Game Jobs",
    blurb: "Swedish game studios",
  },
  himalayas: {
    fetch: "search",
    label: "Himalayas (aggregator)",
    slugLabel: "—",
    slugExample: "himalayas.app",
    aggregator: true,
    fixedSlug: "himalayas.app",
    searchable: true,
    partial: true,
    defaultName: "Himalayas",
    blurb: "Remote jobs worldwide",
  },
  workingnomads: {
    fetch: "board",
    label: "Working Nomads (aggregator)",
    slugLabel: "—",
    slugExample: "workingnomads.com",
    aggregator: true,
    partial: true,
    fixedSlug: "workingnomads.com",
    defaultName: "Working Nomads",
    blurb: "Remote jobs, many open to Europe",
  },
  remoteok: {
    fetch: "feed",
    label: "Remote OK (aggregator)",
    slugLabel: "—",
    slugExample: "remoteok.com",
    aggregator: true,
    partial: true,
    fixedSlug: "remoteok.com",
    defaultName: "Remote OK",
    blurb: "Remote jobs, mostly US",
  },
  weworkremotely: {
    fetch: "feed",
    label: "We Work Remotely (aggregator)",
    slugLabel: "—",
    slugExample: "weworkremotely.com",
    aggregator: true,
    fixedSlug: "weworkremotely.com",
    partial: true,
    defaultName: "We Work Remotely",
    blurb: "Remote jobs, mostly US",
  },
  arbeitnow: {
    fetch: "paged",
    label: "Arbeitnow (aggregator)",
    slugLabel: "—",
    slugExample: "arbeitnow.com",
    aggregator: true,
    partial: true,
    fixedSlug: "arbeitnow.com",
    defaultName: "Arbeitnow",
    blurb: "Europe, mostly Germany",
  },
  workwithindies: {
    fetch: "board",
    label: "Work With Indies (aggregator)",
    slugLabel: "—",
    slugExample: "workwithindies.com",
    aggregator: true,
    fixedSlug: "workwithindies.com",
    defaultName: "Work With Indies",
    blurb: "Indie game studios worldwide",
  },
  jobindex: {
    fetch: "search",
    label: "Jobindex (aggregator)",
    slugLabel: "—",
    slugExample: "jobindex.dk",
    aggregator: true,
    fixedSlug: "jobindex.dk",
    searchable: true,
    partial: true,
    defaultName: "Jobindex",
    blurb: "Denmark's largest job board",
  },
  magnetme: {
    fetch: "paged",
    label: "Magnet.me (aggregator)",
    slugLabel: "—",
    slugExample: "magnet.me",
    aggregator: true,
    fixedSlug: "magnet.me",
    partial: true,
    defaultName: "Magnet.me",
    blurb: "Netherlands and Belgium, students and graduates",
  },
  berlinstartupjobs: {
    fetch: "feed",
    label: "Berlin Startup Jobs (aggregator)",
    slugLabel: "—",
    slugExample: "berlinstartupjobs.com",
    aggregator: true,
    fixedSlug: "berlinstartupjobs.com",
    partial: true,
    defaultName: "Berlin Startup Jobs",
    blurb: "Startups in Berlin",
  },
  landingjobs: {
    fetch: "feed",
    label: "Landing.jobs (aggregator)",
    slugLabel: "—",
    slugExample: "landing.jobs",
    aggregator: true,
    fixedSlug: "landing.jobs",
    defaultName: "Landing.jobs",
    blurb: "Tech jobs in Portugal and Europe",
  },
  hitmarker: {
    fetch: "feed",
    label: "Hitmarker (aggregator)",
    slugLabel: "—",
    slugExample: "hitmarker.net",
    aggregator: true,
    fixedSlug: "hitmarker.net",
    defaultName: "Hitmarker",
    blurb: "Games and esports jobs worldwide",
  },
  jobsch: {
    fetch: "search",
    label: "jobs.ch (aggregator)",
    slugLabel: "—",
    slugExample: "jobs.ch",
    aggregator: true,
    fixedSlug: "jobs.ch",
    searchable: true,
    partial: true,
    defaultName: "jobs.ch",
    blurb: "Switzerland's largest job board",
  },
};

export type JobStatus =
  | "new"
  | "filtered"
  | "scored"
  | "skipped"
  | "approved"
  | "applied"
  | "interview"
  | "offer"
  | "rejected"
  | "closed";

export const PIPELINE_STATUSES: JobStatus[] = [
  "approved",
  "applied",
  "interview",
  "offer",
  "rejected",
];

export const SCORING_MODELS = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", note: "Fast and cheapest. Default." },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", note: "Better judgment, about 20x the cost of Haiku." },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", note: "Most capable, about 40x the cost of Haiku." },
] as const;
export type ScoringModel = (typeof SCORING_MODELS)[number]["id"];
export const DEFAULT_SCORING_MODEL: ScoringModel = "claude-haiku-5-5";

/**
 * How hard a model thinks before answering (Claude's "effort"; Settings → AI). More effort
 * means more thinking, billed as output tokens, and slower answers.
 */
export const EFFORTS = [
  { id: "low", label: "Low", note: "Fastest, cheapest." },
  { id: "medium", label: "Medium", note: "Balanced." },
  { id: "high", label: "High", note: "Thinks harder; costs more." },
  { id: "xhigh", label: "Extra", note: "Extra high: for hard judgment calls." },
  { id: "max", label: "Max", note: "As much as it takes; the most expensive." },
] as const;
export type Effort = (typeof EFFORTS)[number]["id"];
export const isEffort = (v: unknown): v is Effort => EFFORTS.some((e) => e.id === v);

/** Thinking counts toward a request's output limit: more room at higher effort (16k max, so no streaming is needed). */
export function maxTokensFor(base: number, effort: Effort): number {
  const factor = { low: 1, medium: 2, high: 4, xhigh: 6, max: 8 }[effort];
  return Math.min(16_000, base * factor);
}

/** Skipped because the posting is gone: says nothing about taste, so the scorer never learns from it. */
export const SKIP_UNAVAILABLE = "No longer available";

export const SKIP_REASONS = [
  SKIP_UNAVAILABLE,
  "Too senior",
  "Too junior",
  "Wrong stack",
  "On-site only",
  "Wrong location",
  "Low salary",
  "Not interested in company",
  "Not interested in domain",
] as const;

export interface Profile {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  linkedin_url: string;
  github_url: string;
  website_url: string;
  /** Any other links (one per entry). */
  links: string[];
  headline: string;
  /** The structured career (lib/career-schema.ts): what the scorer reads; null until filled in. */
  career: import("./career-schema").Career | null;
  career_updated_at: string | null;
  /** The photo in the private "photos" bucket, or null. */
  photo_path: string | null;
  /** Language of CV and cover letter drafts. */
  draft_language: DraftLanguage;
  /** Put the photo on CVs. */
  cv_photo: boolean;
  cv_length: "one_page" | "two_pages";
  /** Ask 1-2 questions about the job before writing a cover letter. */
  letter_questions: boolean;
}

/** Languages drafts can be written in (section headings are translated in code). */
export const DRAFT_LANGUAGES = [
  { id: "en", label: "English" },
  { id: "sv", label: "Swedish" },
  { id: "de", label: "German" },
  { id: "hu", label: "Hungarian" },
] as const;
export type DraftLanguage = (typeof DRAFT_LANGUAGES)[number]["id"];

/** One person's search criteria (the shared schedule and model are in Settings). */
export interface Criteria {
  user_id: string;
  roles: string[];
  locations: string[];
  remote_ok: boolean;
  include_keywords: string[];
  exclude_keywords: string[];
  preferences: string;
  score_threshold: number;
  /** Digest and watchlist alerts only mention jobs scored at or above this (can differ from the Inbox's). */
  email_threshold: number;
  followup_days: number;
  digest_email: string;
}

/** App-wide settings, admin-only: the shared schedule, the scoring model, a global spend cap. */
export interface Settings {
  /** Watchlist check interval; 0 = off. */
  watch_interval_minutes: number;
  /** Local time ("HH:MM", in `timezone`) of the daily full search + digests. */
  daily_time: string;
  daily_enabled: boolean;
  /** IANA timezone, e.g. "Europe/Budapest". */
  timezone: string;
  scoring_model: ScoringModel;
  /** Builds careers from CVs (and will write CV and cover letter drafts). */
  writing_model: ScoringModel;
  /** How hard the scoring model thinks (default low). */
  scoring_effort: Effort;
  /** How hard the writing model thinks: CV import, drafts (default medium). */
  writing_effort: Effort;
  /** AI spend across everyone per rolling 24 hours (USD): a backstop over the per-person caps. */
  max_total_daily_cost_usd: number;
  /** The caps (USD) a new member starts with. */
  default_run_cost_usd: number;
  default_daily_cost_usd: number;
  updated_at: string;
}

/** Someone who may use the app. Their AI spend caps (USD; 0 = no scoring) are set by the admin. */
export interface Member {
  user_id: string;
  email: string;
  is_admin: boolean;
  max_run_cost_usd: number;
  max_daily_cost_usd: number;
  created_at: string;
}

export const WATCH_INTERVALS: { minutes: number; label: string }[] = [
  { minutes: 0, label: "Off" },
  { minutes: 15, label: "Every 15 minutes" },
  { minutes: 30, label: "Every 30 minutes" },
  { minutes: 60, label: "Every hour" },
  { minutes: 120, label: "Every 2 hours" },
  { minutes: 240, label: "Every 4 hours" },
  { minutes: 360, label: "Every 6 hours" },
  { minutes: 720, label: "Every 12 hours" },
];

export interface Source {
  id: string;
  ats: Ats;
  slug: string;
  company_name: string;
  watchlist: boolean;
  enabled: boolean;
  last_checked_at: string | null;
  last_error: string | null;
  /** Listings returned by the last successful check (an aggregator dropping to 0 is flagged). */
  last_job_count: number | null;
  /** HTTP requests the last successful fetch made. */
  last_request_count: number | null;
  /** When a fetch last succeeded (Apple reads back to here). */
  last_success_at?: string | null;
  /** Optional ISO country code filter (SmartRecruiters). */
  country: string | null;
}

export interface SourceSuggestion {
  id: string;
  /** An Ats value, or "custom" for career sites Bullseye has no adapter for. */
  ats: Ats | "custom";
  slug: string;
  company_name: string;
  job_count: number;
  status: "new" | "added" | "dismissed";
}

export interface Job {
  id: string;
  /** null for a job added by hand (Pipeline → Add a job). */
  source_id: string | null;
  external_id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  url: string;
  description: string;
  compensation: string | null;
  posted_at: string | null;
  first_seen_at: string;
  status: JobStatus;
  status_changed_at: string;
  filter_reason: string | null;
  score: number | null;
  scored_at?: string | null;
  score_summary: string | null;
  score_pros: string[] | null;
  score_cons: string[] | null;
  applied_at: string | null;
  followed_up_at: string | null;
  notified_at: string | null;
  dedupe_key: string | null;
  /** True when no real description could be found; the score is based on title and location only. */
  thin: boolean;
}

/**
 * The job columns list views show. Lists stay light: no descriptions (up to 12k
 * characters each), and the scorer's reasoning is loaded only when a row is opened
 * (getJobDetails), because every row is sent twice (HTML + React data).
 */
export const JOB_LIST_COLUMNS =
  "id, source_id, title, company, location, remote, url, compensation, first_seen_at, status, status_changed_at, " +
  "score, scored_at, thin, applied_at, followed_up_at";

export interface JobDetails {
  url: string;
  /** Checklist ratings (role, skills, level, location, taste; 0-max, max absent = old 0-10), or null for jobs scored before checklists. */
  score_checks: { key: string; rating: number; max?: number; note: string }[] | null;
  score_summary: string | null;
  score_pros: string[] | null;
  score_cons: string[] | null;
  /** For aggregator listings: where the description came from (null for direct sources). */
  description_source: "company" | "aggregator" | null;
  /** The aggregator's name, when description_source is set. */
  aggregator: string | null;
}

export interface Run {
  id: string;
  kind: "watchlist" | "full" | "score" | "digest";
  started_at: string;
  finished_at: string | null;
  stats: Record<string, number>;
  error: string | null;
}

/** A listing as returned by an ATS adapter, before it hits the database. */
export interface FetchedJob {
  external_id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  url: string;
  description: string;
  compensation: string | null;
  posted_at: string | null;
}
