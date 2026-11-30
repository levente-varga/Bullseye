import type { Adapter } from "./adapter";
import type { FetchedJob } from "../types";
import { USER_AGENT } from "./http";
import { clip, htmlToText, looksRemote } from "./text";

// --- MED-EL (jobs.medel.com) ---------------------------------------------------------------------
// One company's own careers app (AWS Amplify). Its positions come from an AppSync GraphQL API
// that takes anonymous AWS credentials the site gets from Cognito for every visitor; requests
// are signed (SigV4). Only ACTIVE positions are listed on the site.
const MEDEL = {
  region: "eu-west-1",
  identityPool: "eu-west-1:278b3fe3-44b6-4c49-8865-95d61339e2f1",
  api: "https://am6fq3rfjzakvpgov3i3aym77y.appsync-api.eu-west-1.amazonaws.com/graphql",
};

/** MED-EL writes countries in German. */
const GERMAN_COUNTRIES: Record<string, string> = {
  Österreich: "Austria", Deutschland: "Germany", Schweiz: "Switzerland", Frankreich: "France", Italien: "Italy",
  Spanien: "Spain", Polen: "Poland", Tschechien: "Czechia", Ungarn: "Hungary", Niederlande: "Netherlands",
  Belgien: "Belgium", Schweden: "Sweden", Dänemark: "Denmark", Norwegen: "Norway", Finnland: "Finland",
  Vereinigtes_Königreich: "United Kingdom", Großbritannien: "United Kingdom", Vereinigte_Staaten: "United States",
  USA: "United States", Indien: "India", China: "China", Australien: "Australia", Kanada: "Canada",
};

async function medelCredentials(): Promise<{ AccessKeyId: string; SecretKey: string; SessionToken: string }> {
  const call = async <T,>(target: string, body: object): Promise<T> => {
    const res = await fetch(`https://cognito-identity.${MEDEL.region}.amazonaws.com/`, {
      method: "POST",
      headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-amz-json-1.1", "X-Amz-Target": `AWSCognitoIdentityService.${target}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`MED-EL: Cognito ${target} answered ${res.status}`);
    return (await res.json()) as T;
  };
  const { IdentityId } = await call<{ IdentityId: string }>("GetId", { IdentityPoolId: MEDEL.identityPool });
  return (await call<{ Credentials: { AccessKeyId: string; SecretKey: string; SessionToken: string } }>("GetCredentialsForIdentity", { IdentityId })).Credentials;
}

/** A POST to AppSync, signed with AWS Signature Version 4. */
async function medelQuery<T>(creds: { AccessKeyId: string; SecretKey: string; SessionToken: string }, query: string, variables: object): Promise<T> {
  const { createHash, createHmac } = await import("node:crypto");
  const body = JSON.stringify({ query, variables });
  const amz = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = amz.slice(0, 8);
  const host = new URL(MEDEL.api).host;
  const headers: Record<string, string> = { "content-type": "application/json", host, "x-amz-date": amz, "x-amz-security-token": creds.SessionToken };
  const signed = Object.keys(headers).sort();
  const sha = (s: string) => createHash("sha256").update(s).digest("hex");
  const canonical = ["POST", "/graphql", "", ...signed.map((h) => `${h}:${headers[h]}`), "", signed.join(";"), sha(body)].join("\n");
  const scope = `${day}/${MEDEL.region}/appsync/aws4_request`;
  const hmac = (k: Buffer | string, s: string) => createHmac("sha256", k).update(s).digest();
  const key = hmac(hmac(hmac(hmac(`AWS4${creds.SecretKey}`, day), MEDEL.region), "appsync"), "aws4_request");
  const signature = createHmac("sha256", key).update(["AWS4-HMAC-SHA256", amz, scope, sha(canonical)].join("\n")).digest("hex");
  const res = await fetch(MEDEL.api, {
    method: "POST",
    headers: {
      ...headers,
      "User-Agent": USER_AGENT,
      Authorization: `AWS4-HMAC-SHA256 Credential=${creds.AccessKeyId}/${scope}, SignedHeaders=${signed.join(";")}, Signature=${signature}`,
    },
    body,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`MED-EL: API answered ${res.status}`);
  const d = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (d.errors?.length) throw new Error(`MED-EL: ${d.errors[0].message}`);
  return d.data as T;
}

interface MedelPosition {
  medel_id: string;
  title: string;
  city?: string | null;
  countrycode?: string | null;
  state?: string | null;
  activity?: string | null;
  profile?: string | null;
  free_text1?: string | null;
  free_text2?: string | null;
  header_tasks?: string | null;
  header_profile?: string | null;
  updatedAt?: string | null;
}

async function fetchMedel(company: string): Promise<FetchedJob[]> {
  const creds = await medelCredentials();
  const query = `query ($limit: Int, $nextToken: String) { listOpenPositions(limit: $limit, nextToken: $nextToken) {
    items { medel_id title city countrycode state activity profile free_text1 free_text2 header_tasks header_profile updatedAt } nextToken } }`;
  const all: MedelPosition[] = [];
  let next: string | null = null;
  for (let i = 0; i < 20; i++) {
    const d: { listOpenPositions: { items: MedelPosition[]; nextToken: string | null } } = await medelQuery(creds, query, { limit: 200, nextToken: next });
    all.push(...d.listOpenPositions.items);
    next = d.listOpenPositions.nextToken;
    if (!next) break;
  }
  return all
    .filter((p) => p.state === "ACTIVE" && p.medel_id && p.title)
    .map((p) => {
      const country = p.countrycode ? (GERMAN_COUNTRIES[p.countrycode.replace(/ /g, "_")] ?? p.countrycode) : "";
      const location = [p.city, country].filter(Boolean).join(", ");
      const part = (head: string | null | undefined, html: string | null | undefined) => (html ? `${head ? `${head}\n` : ""}${htmlToText(html)}` : "");
      return {
        external_id: p.medel_id,
        title: p.title.trim(),
        company,
        location,
        remote: looksRemote(location),
        url: `https://jobs.medel.com/en/open-position/${encodeURIComponent(p.medel_id)}`,
        description: clip([part(p.header_tasks, p.activity), part(p.header_profile, p.profile), part(null, p.free_text1), part(null, p.free_text2)].filter(Boolean).join("\n\n")),
        compensation: null,
        posted_at: p.updatedAt ?? null,
      };
    });
}

export const medel: Adapter = {
  list: ({ company_name: company }) => fetchMedel(company),
  boardUrl: () => "https://jobs.medel.com/en/",
};
