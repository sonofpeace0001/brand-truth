#!/usr/bin/env node
// brand-truth build: pull a company's facts from the Context.dev Brand API (and optionally
// its homepage through the Context.dev Scrape API), then write facts.json, canonical.md,
// llms.txt and check-prompts.md.
// Zero dependencies. Node 18+.
//
// Usage:
//   CONTEXT_DEV_API_KEY=... node bin/brand-truth.mjs <domain> [--out brand-truth] [--scrape] [--log file.jsonl]
//   node bin/brand-truth.mjs <domain> --from-response brand.json [--from-scrape scrape.json]

import fs from "node:fs";
import path from "node:path";

const VERSION = "0.1.0";
const BRAND_URL = process.env.CONTEXT_BRAND_URL || "https://api.context.dev/v1/brand";
const SCRAPE_URL = process.env.CONTEXT_SCRAPE_URL || "https://api.context.dev/v1/web/scrape";

function usage(code = 1) {
  console.error(`brand-truth ${VERSION}

Usage: node bin/brand-truth.mjs <domain> [options]

  <domain>                 e.g. linear.app or https://www.linear.app/pricing
  --out <dir>              output directory (default: ./brand-truth)
  --scrape                 also scrape the homepage through Context.dev (about 1 credit) for
                           the page title, meta description, canonical URL and social links
  --log <file.jsonl>       append one line per API call (no key) to this file
  --raw-dir <dir>          save raw API responses here (keep them out of public repos)
  --from-response <file>   rebuild from a saved Brand API response (no credits)
  --from-scrape <file>     reuse a saved Scrape API response (no credits)

Needs CONTEXT_DEV_API_KEY (or CONTEXT_API_KEY) in the environment for live calls.
Brand API: 10 credits per call. Scrape API: about 1 credit per call.`);
  process.exit(code);
}

const argv = process.argv.slice(2);
if (!argv.length || argv.includes("-h") || argv.includes("--help")) usage(argv.length ? 0 : 1);
const opts = { out: "brand-truth", scrape: false, log: null, rawDir: null, fromResponse: null, fromScrape: null };
let input = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--out") opts.out = argv[++i];
  else if (a === "--scrape") opts.scrape = true;
  else if (a === "--log") opts.log = argv[++i];
  else if (a === "--raw-dir") opts.rawDir = argv[++i];
  else if (a === "--from-response") opts.fromResponse = argv[++i];
  else if (a === "--from-scrape") { opts.fromScrape = argv[++i]; opts.scrape = true; }
  else if (!input && !a.startsWith("-")) input = a;
  else usage();
}
if (!input) usage();

function normalizeDomain(s) {
  let d = s.trim();
  try { d = new URL(/^[a-z]+:\/\//i.test(d) ? d : "https://" + d).hostname; } catch { /* keep */ }
  return d.toLowerCase().replace(/^www\./, "");
}
const domain = normalizeDomain(input);

function apiKey() {
  const key = process.env.CONTEXT_DEV_API_KEY || process.env.CONTEXT_API_KEY;
  if (!key) {
    console.error("brand-truth: CONTEXT_DEV_API_KEY is not set. Export it first (free key: https://link.context.dev/son-of-peace-free, referral link).");
    process.exit(2);
  }
  return key;
}

function appendLog(entry) {
  if (!opts.log) return;
  fs.mkdirSync(path.dirname(path.resolve(opts.log)), { recursive: true });
  fs.appendFileSync(opts.log, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n");
}

function saveRaw(name, data) {
  if (!opts.rawDir) return;
  fs.mkdirSync(opts.rawDir, { recursive: true });
  fs.writeFileSync(path.join(opts.rawDir, name), JSON.stringify(data, null, 2) + "\n");
}

async function postJson(url, body) {
  const key = apiKey();
  const t0 = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": `brand-truth/${VERSION}` },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
  const credits = data?.key_metadata?.credits_consumed ?? (res.headers.get("x-credits-used") ? Number(res.headers.get("x-credits-used")) : null);
  return { ok: res.ok, status: res.status, data, credits, ms: Date.now() - t0 };
}

// ---------- helpers ----------
const SOCIAL_HOSTS = {
  "x.com": "x", "twitter.com": "x", "linkedin.com": "linkedin", "github.com": "github",
  "youtube.com": "youtube", "instagram.com": "instagram", "facebook.com": "facebook",
  "tiktok.com": "tiktok", "threads.net": "threads", "bsky.app": "bluesky",
};
function hostOf(u) {
  try { return new URL(u).hostname.toLowerCase().replace(/^(www|m|mobile)\./, ""); } catch { return null; }
}
function socialNetwork(u) {
  const h = hostOf(u);
  if (!h) return null;
  for (const [host, net] of Object.entries(SOCIAL_HOSTS)) if (h === host || h.endsWith("." + host)) return net;
  return null;
}
// Social links that are not a profile: Instagram "popular" pages, hashtags, search, share links.
function suspiciousSocial(u) {
  try {
    const p = new URL(u).pathname.toLowerCase();
    if (/^\/(popular|explore|hashtag|tags?|search|share|sharer|intent|home)\b/.test(p)) return "not a profile URL (path starts with " + p.split("/")[1] + ")";
    if (p === "/" || p === "") return "no profile path";
    return null;
  } catch { return "not a valid URL"; }
}
function cleanSocialUrl(u) {
  try {
    const x = new URL(u);
    x.protocol = "https:";
    x.search = ""; x.hash = "";
    let s = x.toString().replace(/\/$/, "");
    return s;
  } catch { return u; }
}

function sentences(text) {
  if (!text) return [];
  const t = text.replace(/\s+/g, " ").trim();
  const out = [];
  const abbreviations = /(?:^|[\s(["'\u2018\u201c])(?:Inc|Ltd|Corp|Co|LLC|Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|etc|approx|e\.g|i\.e|U\.S|U\.K)\.$/i;
  const initials = /(?:^|[\s(])(?:[A-Z]\.)+$/;
  let start = 0;
  const add = (end) => {
    const s = t.slice(start, end).trim();
    start = end;
    if (!s) return;
    if (out.length) {
      const prev = out[out.length - 1];
      // keep abbreviations (e.g. "Inc.", "e.g.", "U.S.") with the text that follows
      if (abbreviations.test(prev) || initials.test(prev)) {
        out[out.length - 1] += " " + s;
        return;
      }
    }
    out.push(s);
  };
  for (let i = 0; i < t.length; i++) {
    if (!".!?".includes(t[i])) continue;
    while (i + 1 < t.length && ".!?".includes(t[i + 1])) i++;
    let end = i + 1;
    while (end < t.length && "\"'\u201d\u2019\u00bb)]}".includes(t[end])) end++;
    // A mark inside a token, as in Next.js, Node.js or 3.5, does not end a sentence.
    if (end === t.length || /\s/.test(t[end])) {
      add(end);
      i = end - 1;
    }
  }
  add(t.length);
  return out;
}

function extractSocialLinks(markdown, baseUrl) {
  const found = {};
  if (!markdown) return found;
  for (const m of markdown.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    let href = m[1];
    try { href = new URL(href, baseUrl).toString(); } catch { continue; }
    const net = socialNetwork(href);
    if (!net || suspiciousSocial(href)) continue;
    if (!found[net]) found[net] = cleanSocialUrl(href);
  }
  return found;
}

// ---------- main ----------
async function main() {
  let brandResp, brandMeta;
  if (opts.fromResponse) {
    brandResp = JSON.parse(fs.readFileSync(opts.fromResponse, "utf8"));
    brandMeta = { source: "saved Brand API response", credits: brandResp?.key_metadata?.credits_consumed ?? null, ms: null, status: 200 };
  } else {
    const r = await postJson(BRAND_URL, { type: "by_domain", domain });
    appendLog({ tool: "brand-truth", api: "brand", endpoint: "POST /v1/brand", domain, status: r.status, credits: r.credits, ms: r.ms, cache: r.data?.cache_metadata?.status ?? null });
    if (!r.ok || !r.data?.brand) {
      console.error(`brand-truth: Brand API returned HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 300)}`);
      process.exit(3);
    }
    brandResp = r.data;
    brandMeta = { source: "Context.dev Brand API", credits: r.credits, ms: r.ms, status: r.status };
    saveRaw(`brand-${domain}.json`, brandResp);
  }
  const b = brandResp.brand || {};

  let scrapeResp = null, scrapeMeta = null;
  if (opts.scrape) {
    if (opts.fromScrape) {
      scrapeResp = JSON.parse(fs.readFileSync(opts.fromScrape, "utf8"));
      scrapeMeta = { source: "saved Scrape API response", credits: scrapeResp?.key_metadata?.credits_consumed ?? null, ms: null, status: 200 };
    } else {
      const r = await postJson(SCRAPE_URL, { url: `https://${domain}`, formats: { markdown: true }, sharedParams: { mainContentOnly: true } });
      appendLog({ tool: "brand-truth", api: "scrape", endpoint: "POST /v1/web/scrape", url: `https://${domain}`, status: r.status, credits: r.credits, ms: r.ms, ok: r.ok && r.data?.markdown?.success === true });
      if (r.ok && r.data?.markdown?.success === true) {
        scrapeResp = r.data;
        scrapeMeta = { source: "Context.dev Scrape API", credits: r.credits, ms: r.ms, status: r.status };
        saveRaw(`scrape-${domain}.json`, scrapeResp);
      } else {
        scrapeMeta = { source: "Context.dev Scrape API", credits: r.credits, ms: r.ms, status: r.status, error: "scrape failed, continuing with Brand API data only" };
      }
    }
  }

  const facts = {};
  const excluded = [];
  const put = (key, value, source, field, extra = {}) => {
    if (value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length)) return;
    facts[key] = { value, source, field, ...extra };
  };
  const BS = "Context.dev Brand API";
  const SS = "Context.dev Scrape API (homepage)";

  put("name", b.name, BS, "brand.name");
  put("domain", b.domain || domain, BS, "brand.domain");
  put("description", b.description, BS, "brand.description");
  put("slogan", b.slogan, BS, "brand.slogan");
  put("language", b.language, BS, "brand.language");

  // socials, with a sanity filter
  const socials = {};
  for (const [net, url] of Object.entries(b.socials || {})) {
    if (!url) continue;
    const why = suspiciousSocial(url);
    if (why) { excluded.push({ field: `socials.${net}`, value: url, source: BS, reason: why }); continue; }
    socials[net === "twitter" ? "x" : net] = cleanSocialUrl(url).replace(/^https:\/\/m\.facebook\.com/, "https://facebook.com");
  }
  const homepageUrl = scrapeResp?.url || `https://${domain}`;
  const pageSocials = scrapeResp ? extractSocialLinks(scrapeResp.markdown?.data, homepageUrl) : {};
  const socialNotes = {};
  for (const [net, url] of Object.entries(pageSocials)) {
    if (!socials[net]) { socials[net] = url; socialNotes[net] = SS; }
    else if (cleanSocialUrl(socials[net]).toLowerCase() !== url.toLowerCase()) socialNotes[net] = `homepage links ${url}`;
  }
  if (Object.keys(socials).length) facts.socials = { value: socials, source: BS, field: "brand.socials", ...(Object.keys(socialNotes).length ? { notes: socialNotes } : {}) };

  if (Array.isArray(b.industries) && b.industries.length) {
    put("industries", b.industries.map((i) => [i.industry, i.subindustry].filter(Boolean).join(" / ")), BS, "brand.industries");
  }
  const emp = b.employees || {};
  if (emp.count != null || emp.min != null || emp.max != null) {
    put("employees", { count: emp.count ?? null, min: emp.min ?? null, max: emp.max ?? null }, BS, "brand.employees", { note: "range or count as returned by the API; not shown on the company's site necessarily" });
  }
  if (b.address && typeof b.address === "object") {
    const a = b.address;
    const hq = {};
    if (a.street_address) {
      if (/[\u2026]/.test(a.street_address) || a.street_address.length > 60) excluded.push({ field: "address.street_address", value: a.street_address, source: BS, reason: "looks garbled" });
      else hq.street_address = a.street_address;
    }
    for (const k of ["city", "region", "postal_code", "country"]) if (a[k]) hq[k] = a[k];
    if (Object.keys(hq).length) put("headquarters", hq, BS, "brand.address");
  }
  if (b.stock?.ticker) put("stock", { ticker: b.stock.ticker, exchange: b.stock.exchange ?? null }, BS, "brand.stock");
  put("email", b.email, BS, "brand.email");
  put("phone", b.phone, BS, "brand.phone");
  const links = {};
  for (const [k, v] of Object.entries(b.links || {})) if (v) links[k] = v;
  if (Object.keys(links).length) put("links", links, BS, "brand.links");

  // homepage scrape facts
  const aliases = new Set();
  if (scrapeResp) {
    const md = scrapeResp.metadata || {};
    put("homepage_title", md.title, SS, "metadata.title");
    put("homepage_meta_description", md.description, SS, "metadata.description");
    if (md.siteName) put("homepage_site_name", md.siteName, SS, "metadata.siteName");
    const finalHost = hostOf(scrapeResp.url || "");
    const canonHost = md.canonicalUrl ? hostOf(md.canonicalUrl) : null;
    for (const h of [finalHost, canonHost]) if (h && h !== (b.domain || domain)) aliases.add(h);
    if (scrapeResp.url && finalHost && finalHost !== (b.domain || domain)) put("homepage_final_url", scrapeResp.url, SS, "url");
    if (md.canonicalUrl && canonHost && canonHost !== (b.domain || domain)) put("homepage_canonical_url", md.canonicalUrl, SS, "metadata.canonicalUrl");
  }
  if (aliases.size) facts.domain_aliases = { value: [...aliases], source: SS, field: "url / metadata.canonicalUrl", note: "other domains the homepage redirected to or names as canonical" };

  // ---------- canonical descriptions, built only from fetched facts ----------
  const name = facts.name?.value || domain;
  const desc = facts.description?.value || facts.homepage_meta_description?.value || "";
  const descSource = facts.description ? "brand.description" : (facts.homepage_meta_description ? "homepage metadata.description" : null);
  const sents = sentences(desc);
  const short = sents[0] || `${name} (${facts.domain?.value || domain}).`;
  let standard = sents.slice(0, 2).join(" ") || short;
  if (standard.length > 400 && sents.length > 1) standard = sents[0];
  const longParts = [...sents];
  const slogan = facts.slogan?.value;
  if (slogan && !desc.toLowerCase().includes(slogan.toLowerCase().replace(/\.$/, ""))) longParts.push(`Its slogan is "${slogan.replace(/\.$/, "")}".`);
  const long = longParts.join(" ") || short;
  const hq = facts.headquarters?.value;
  const hqText = hq ? [hq.city, hq.region, hq.country].filter(Boolean).join(", ") : null;

  const canon = { short, standard, long, source_field: descSource };

  // ---------- write files ----------
  const outDir = path.resolve(opts.out);
  fs.mkdirSync(outDir, { recursive: true });
  const sources = [{ id: "brand_api", name: BS, endpoint: "POST https://api.context.dev/v1/brand", request: { type: "by_domain", domain }, credits: brandMeta.credits, replayed: !!opts.fromResponse }];
  if (scrapeMeta) sources.push({ id: "homepage_scrape", name: "Context.dev Scrape API", endpoint: "POST https://api.context.dev/v1/web/scrape", request: { url: `https://${domain}` }, credits: scrapeMeta.credits, replayed: !!opts.fromScrape, ...(scrapeMeta.error ? { error: scrapeMeta.error } : {}) });

  const factsDoc = {
    schema: "brand-truth/facts/v1",
    generated_at: new Date().toISOString(),
    input: input,
    domain: facts.domain?.value || domain,
    sources,
    facts,
    excluded,
    canonical: canon,
  };
  fs.writeFileSync(path.join(outDir, "facts.json"), JSON.stringify(factsDoc, null, 2) + "\n");

  const cm = [];
  cm.push(`# ${name}: canonical company description`, "");
  cm.push(`Use the standard version everywhere: site metadata, social bios, directory and review profiles, press kit.`, "");
  cm.push("## Standard", "", standard, "");
  cm.push("## Short", "", short, "");
  cm.push("## Long", "", long, "");
  cm.push("## Where each line comes from", "");
  cm.push(`- Description text: ${descSource ? `${facts.description ? BS : SS}, \`${descSource}\`` : "no description returned"}`);
  if (slogan) cm.push(`- Slogan in the long version: ${BS}, \`brand.slogan\``);
  cm.push(`- Full fact list with sources: facts.json`, "");
  cm.push("Nothing here was written by a language model. The text is copied from the fetched description and split into sentences. Read it before publishing, because the API data can be stale or wrong.", "");
  fs.writeFileSync(path.join(outDir, "canonical.md"), cm.join("\n"));

  const site = `https://${facts.domain?.value || domain}`;
  const lt = [];
  lt.push(`# ${name}`, "", `> ${standard}`, "");
  if (long !== standard) lt.push(long, "");
  const factLines = [];
  factLines.push(`- Official site: ${site}`);
  if (facts.domain_aliases) factLines.push(`- Also served at: ${facts.domain_aliases.value.join(", ")}`);
  if (slogan) factLines.push(`- Slogan: ${slogan}`);
  if (facts.industries) factLines.push(`- Industry: ${facts.industries.value.join("; ")}`);
  if (hqText) factLines.push(`- Headquarters: ${hqText}`);
  if (facts.stock) factLines.push(`- Listed: ${facts.stock.value.exchange ?? ""} ${facts.stock.value.ticker}`.replace(/\s+/g, " "));
  lt.push(...factLines, "");
  if (Object.keys(links).length) {
    lt.push("## Pages", "");
    for (const [k, v] of Object.entries(links)) lt.push(`- [${k[0].toUpperCase() + k.slice(1)}](${v})`);
    lt.push("");
  }
  if (Object.keys(socials).length) {
    lt.push("## Profiles", "");
    for (const [k, v] of Object.entries(socials)) lt.push(`- [${k}](${v})`);
    lt.push("");
  }
  lt.push("<!-- Draft made by brand-truth from Context.dev data. Review before publishing at /llms.txt. -->", "");
  fs.writeFileSync(path.join(outDir, "llms.txt"), lt.join("\n"));

  const cp = [];
  cp.push(`# Check what AI says about ${name}`, "");
  cp.push(`Paste each prompt into ChatGPT, Claude, Gemini and Perplexity in a fresh chat with no earlier context about ${name}. Save each answer to a text file, then run:`, "");
  cp.push("```bash", `node bin/brand-truth-check.mjs --facts ${path.relative(process.cwd(), outDir) || "."}/facts.json answer.txt`, "```", "");
  cp.push("Ask the model not to browse if you want to test what it remembers. Answers from search-enabled chats reflect current web pages instead.", "");
  const prompts = [
    ["Plain description", `What is ${name}? Describe the company in two or three sentences.`],
    ["Official site and profiles", `What is the official website of ${name}, and what are its official social media accounts? List the URLs.`],
    ["Facts", `Give me the key facts about ${name}: what it does, who it is for, where it is based, when it was founded, and how many employees it has. If you are not sure about a fact, say so.`],
    ["Directory-style bio", `Write a one-paragraph company bio for ${name} as it would appear on a review site or business directory.`],
    ["Comparison", `What is the difference between ${name} and its main competitors?`],
    ["Correction check", `Here is ${name}'s own description of itself:\n\n"${standard}"\n\nDoes anything you said about ${name} conflict with this? List each conflict.`],
  ];
  for (const [title, p] of prompts) cp.push(`## ${title}`, "", "```text", p, "```", "");
  cp.push("Rerun the same prompts every month, because AI answers change. Keep a copy of each answer next to the checker report.", "");
  fs.writeFileSync(path.join(outDir, "check-prompts.md"), cp.join("\n"));

  // ---------- console ----------
  const totalCredits = (brandMeta.credits || 0) + (scrapeMeta?.credits || 0);
  const rel = path.relative(process.cwd(), outDir) || ".";
  console.log(`brand-truth: ${name} (${facts.domain?.value || domain})`);
  console.log(`  brand api: ${brandMeta.source}, HTTP ${brandMeta.status}${brandMeta.ms != null ? `, ${brandMeta.ms} ms` : ""}, credits ${brandMeta.credits ?? "?"}`);
  if (scrapeMeta) console.log(`  homepage:  ${scrapeMeta.source}, HTTP ${scrapeMeta.status}${scrapeMeta.ms != null ? `, ${scrapeMeta.ms} ms` : ""}, credits ${scrapeMeta.credits ?? "?"}${scrapeMeta.error ? ", " + scrapeMeta.error : ""}`);
  console.log(`  facts: ${Object.keys(facts).length} (${Object.keys(facts).join(", ")})`);
  if (excluded.length) for (const e of excluded) console.log(`  excluded: ${e.field} = ${e.value} (${e.reason})`);
  console.log(`  socials: ${Object.entries(socials).map(([k, v]) => k + " " + v.replace(/^https:\/\//, "")).join(", ") || "none"}`);
  console.log(`  standard: ${standard}`);
  console.log(`  credits used: ${totalCredits}`);
  console.log(`  wrote: ${rel}/{facts.json,canonical.md,llms.txt,check-prompts.md}`);
}

main().catch((e) => { console.error("brand-truth: " + (e?.message || e)); process.exit(1); });
