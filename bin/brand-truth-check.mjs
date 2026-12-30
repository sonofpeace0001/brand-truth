#!/usr/bin/env node
// brand-truth check: compare a piece of text (an AI answer you pasted, a directory bio,
// a social profile) with the facts in facts.json and print a PASS/FAIL report.
// Zero dependencies. Node 18+.
//
// Usage:
//   node bin/brand-truth-check.mjs --facts brand-truth/facts.json <text-file> [--label "Wikipedia"] [--json] [--strict]
//   pbpaste | node bin/brand-truth-check.mjs --facts brand-truth/facts.json -

import fs from "node:fs";

const VERSION = "0.1.0";

function usage(code = 1) {
  console.error(`brand-truth check ${VERSION}

Usage: node bin/brand-truth-check.mjs --facts <facts.json> <text-file|-> [options]

  --facts <file>   facts.json written by brand-truth.mjs
  <text-file>      text to check, or - to read stdin
  --label <text>   name for the text in the report (default: the file name)
  --json           print the report as JSON
  --strict         treat warnings as failures

Exit code: 0 PASS, 1 FAIL, 2 usage or input error.`);
  process.exit(code);
}

const argv = process.argv.slice(2);
if (!argv.length || argv.includes("-h") || argv.includes("--help")) usage(argv.length ? 0 : 1);
const opts = { facts: null, label: null, json: false, strict: false };
let file = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--facts") opts.facts = argv[++i];
  else if (a === "--label") opts.label = argv[++i];
  else if (a === "--json") opts.json = true;
  else if (a === "--strict") opts.strict = true;
  else if (!file) file = a;
  else usage();
}
if (!opts.facts || !file) usage();

let doc;
try { doc = JSON.parse(fs.readFileSync(opts.facts, "utf8")); } catch (e) { console.error("brand-truth check: cannot read facts: " + e.message); process.exit(2); }
let text;
try { text = file === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(file, "utf8"); } catch (e) { console.error("brand-truth check: cannot read text: " + e.message); process.exit(2); }
const label = opts.label || (file === "-" ? "stdin" : file.split("/").pop());

const F = doc.facts || {};
const val = (k) => F[k]?.value;
const name = val("name");
const domain = (val("domain") || doc.domain || "").toLowerCase();
const aliases = (val("domain_aliases") || []).map((d) => d.toLowerCase());
const officialDomains = [domain, ...aliases].filter(Boolean);

const norm = (s) => s.normalize("NFKC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
const T = norm(text);

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

const STOP = new Set("a an the and or but of to in on for with by at from as is are was were be been being it its this that these those their they them there which who whom whose what when where how than then so such also can could may might will would should into over under about across through per via more most other some any all each both not no do does did has have had you your we our us one two new use uses used using make makes made get gets its it's".split(/\s+/));
function stem(w) {
  let s = w;
  if (s.length > 4 && s.endsWith("ies")) s = s.slice(0, -3) + "y";
  else if (s.length > 4 && s.endsWith("es") && !s.endsWith("ses")) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss") && !s.includes(".")) s = s.slice(0, -1);
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  return s;
}
function contentWords(s) {
  const out = new Set();
  for (const w of norm(s).toLowerCase().match(/[a-z0-9][a-z0-9'+#.-]*[a-z0-9+#]|[a-z0-9]/g) || []) {
    const c = w.replace(/^[.'-]+|[.'-]+$/g, "");
    if (!c || STOP.has(c) || c.length < 3) continue;
    out.add(stem(c));
  }
  return out;
}

const SOCIAL_HOSTS = {
  "x.com": "x", "twitter.com": "x", "linkedin.com": "linkedin", "github.com": "github",
  "youtube.com": "youtube", "instagram.com": "instagram", "facebook.com": "facebook",
  "tiktok.com": "tiktok", "threads.net": "threads", "bsky.app": "bluesky",
};
function hostOf(u) { try { return new URL(/^[a-z]+:\/\//i.test(u) ? u : "https://" + u).hostname.toLowerCase().replace(/^(www|m|mobile)\./, ""); } catch { return null; } }
function networkOfHost(h) { for (const [host, net] of Object.entries(SOCIAL_HOSTS)) if (h === host || h.endsWith("." + host)) return net; return null; }
function profileKey(u) {
  try {
    const x = new URL(/^[a-z]+:\/\//i.test(u) ? u : "https://" + u);
    let p = decodeURIComponent(x.pathname).toLowerCase().replace(/\/+$/, "");
    p = p.replace(/^\/(company|in|pages|c|channel|user)\//, "/");
    return p.replace(/^\/@/, "/");
  } catch { return u.toLowerCase(); }
}
function sameSite(h, d) { return h === d || h.endsWith("." + d); }

function findDomains(s) {
  const found = [];
  const re = /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s)\]"'<>,]*)?/gi;
  for (const m of s.matchAll(re)) {
    const raw = m[0].replace(/[.,;:!?]+$/, "");
    const h = hostOf(raw);
    if (!h) continue;
    const tld = h.split(".").pop();
    if (["js", "ts", "md", "txt", "py", "sh", "json", "css", "html"].includes(tld)) continue;
    found.push({ raw, host: h, index: m.index });
  }
  return found;
}

const results = [];
const add = (status, check, message, detail) => results.push({ status, check, message, ...(detail ? { detail } : {}) });

// 1. company name
if (!name) {
  add("SKIP", "name", "facts.json has no company name");
} else {
  const n = escapeRe(norm(name));
  // ignore the name when it is only part of a domain or URL, e.g. "vercel.com"
  const ci = new RegExp(`(^|[^\\p{L}\\p{N}._/@-])${n}(?=$|[^\\p{L}\\p{N}._/@]|\\.(?:\\s|$))`, "iu");
  const cs = new RegExp(`(^|[^\\p{L}\\p{N}._/@-])${n}(?=$|[^\\p{L}\\p{N}._/@]|\\.(?:\\s|$))`, "u");
  if (cs.test(T)) add("PASS", "name", `company name "${name}" is present`);
  else if (ci.test(T)) add("WARN", "name", `company name appears only with different capitalization (expected "${name}")`);
  else add("FAIL", "name", `company name "${name}" is missing`);
}

// 2. domains and socials
const socials = val("socials") || {};
const found = findDomains(T);
const siteMentions = [];
const socialMentions = [];
for (const f of found) {
  const net = networkOfHost(f.host);
  if (net) socialMentions.push({ ...f, net });
  else siteMentions.push(f);
}
if (siteMentions.length) {
  const wrong = [], right = [], other = [];
  const label0 = domain.split(".")[0];
  const nameLabel = name ? name.toLowerCase().replace(/[^a-z0-9]/g, "") : null;
  for (const f of siteMentions) {
    const first = f.host.split(".")[0];
    if (officialDomains.some((d) => sameSite(f.host, d))) right.push(f.host);
    else if (first === label0 || (nameLabel && first === nameLabel)) wrong.push(f.host);
    else other.push(f.host);
  }
  if (wrong.length) add("FAIL", "domain", `different domain with the company's name: ${[...new Set(wrong)].join(", ")} (official: ${officialDomains.join(", ")})`);
  else if (right.length) add("PASS", "domain", `official domain ${[...new Set(right)].join(", ")} is used`);
  else add("INFO", "domain", `domains mentioned, none of them the official one: ${[...new Set(other)].join(", ")}`);
} else {
  add("INFO", "domain", "no website domain in the text");
}

if (socialMentions.length) {
  const wrong = [], right = [], unknown = [];
  for (const f of socialMentions) {
    const key = profileKey(f.raw);
    if (!key || key === "/") continue;
    if (/^\/(popular|explore|hashtag|tags?|search|share|sharer|intent|home)\b/.test(key)) continue;
    const official = socials[f.net];
    if (!official) { unknown.push(`${f.net} ${f.raw}`); continue; }
    if (profileKey(official) === key) right.push(`${f.net} ${f.raw}`);
    else wrong.push(`${f.net} ${f.raw} (official: ${official.replace(/^https:\/\//, "")})`);
  }
  if (wrong.length) add("FAIL", "socials", `social profile does not match facts.json: ${[...new Set(wrong)].join("; ")}`);
  if (right.length) add("PASS", "socials", `matches official profile: ${[...new Set(right)].join(", ")}`);
  if (unknown.length) add("WARN", "socials", `social profile for a network not in facts.json, cannot verify: ${[...new Set(unknown)].join(", ")}`);
  if (!wrong.length && !right.length && !unknown.length) add("INFO", "socials", "social links found but none point to a profile");
} else {
  add("INFO", "socials", "no social profile links in the text");
}

// 3. years and numbers
const factText = JSON.stringify({ facts: F, canonical: doc.canonical || {} });
const factNumbers = new Set((factText.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, "")));
const years = [...new Set(T.match(/\b(?:1[6-9]|20)\d{2}\b/g) || [])];
const factYears = new Set([...factNumbers].filter((n) => /^(?:1[6-9]|20)\d{2}$/.test(n)));
if (years.length) {
  const missing = years.filter((y) => !factYears.has(y));
  const present = years.filter((y) => factYears.has(y));
  if (present.length) add("PASS", "years", `year ${present.join(", ")} appears in the fetched facts`);
  if (missing.length) add("WARN", "years", `year ${missing.join(", ")} is not in the fetched facts, so it cannot be confirmed or ruled out`);
}

const emp = val("employees");
const empRe = /\b(\d[\d,]*(?:\.\d+)?)\s*(\+)?\s*(employees|staff|people|team members|workers)\b/gi;
const empMentions = [...T.matchAll(empRe)];
if (empMentions.length) {
  if (!emp) add("WARN", "employees", `text gives an employee count (${empMentions.map((m) => m[0]).join("; ")}) but facts.json has none`);
  else {
    for (const m of empMentions) {
      const n = Number(m[1].replace(/,/g, ""));
      const lo = emp.count ?? emp.min, hi = emp.count ?? emp.max;
      const ok = m[2] ? (hi == null || n <= hi) : (lo == null || n >= lo) && (hi == null || n <= hi);
      const range = emp.count != null ? String(emp.count) : `${emp.min ?? "?"}-${emp.max ?? "?"}`;
      if (ok) add("PASS", "employees", `"${m[0]}" fits the employee figure in facts.json (${range})`);
      else add("FAIL", "employees", `"${m[0]}"` + ` is outside the employee figure in facts.json (${range})`);
    }
  }
}

const otherNums = [];
for (const m of T.matchAll(/\b\d[\d,]*(?:\.\d+)?\s*(?:%|percent|million|billion|thousand|k\b|\+)?/gi)) {
  const raw = m[0].trim();
  const n = (raw.match(/\d[\d,]*(?:\.\d+)?/) || [""])[0].replace(/,/g, "");
  if (!n || /^(?:1[6-9]|20)\d{2}$/.test(n)) continue;
  if (empMentions.some((e) => m.index >= e.index && m.index < e.index + e[0].length)) continue;
  const before = T.slice(Math.max(0, m.index - 40), m.index);
  if (/\S\/\S*$/.test(before) || /https?:\/\/\S*$/.test(before)) continue;
  otherNums.push({ raw, n });
}
if (otherNums.length) {
  const absent = otherNums.filter((x) => !factNumbers.has(x.n));
  const present = otherNums.filter((x) => factNumbers.has(x.n));
  if (present.length) add("PASS", "numbers", `number ${[...new Set(present.map((x) => x.raw))].join(", ")} appears in the fetched facts`);
  if (absent.length) add("WARN", "numbers", `number ${[...new Set(absent.map((x) => x.raw))].join(", ")} is not in the fetched facts, so it cannot be confirmed or ruled out`);
}

// 4. description drift
const canon = doc.canonical || {};
const refText = [val("description"), canon.standard, canon.long, val("slogan"), val("homepage_meta_description"), val("homepage_title"), name].filter(Boolean).join(" ");
if (!val("description") && !canon.standard) {
  add("SKIP", "description", "facts.json has no description to compare with");
} else {
  const ref = contentWords(refText);
  const txt = contentWords(T);
  // ignore domains, urls and social handles' words? keep simple
  const shared = [...txt].filter((w) => ref.has(w));
  const overlap = txt.size ? shared.length / txt.size : 0;
  const pct = Math.round(overlap * 100);
  const detail = `shared words: ${shared.sort().join(", ") || "none"}`;
  if (txt.size < 4) add("SKIP", "description", "text is too short to compare descriptions");
  else if (overlap < 0.2) add("FAIL", "description", `description drift: only ${pct}% of the text's content words appear in the company's own description (FAIL below 20%)`, detail);
  else if (overlap < 0.35) add("WARN", "description", `possible description drift: ${pct}% of the text's content words appear in the company's own description (WARN below 35%)`, detail);
  else add("PASS", "description", `${pct}% of the text's content words appear in the company's own description`, detail);
}

// report
const fails = results.filter((r) => r.status === "FAIL").length;
const warns = results.filter((r) => r.status === "WARN").length;
const verdict = fails > 0 || (opts.strict && warns > 0) ? "FAIL" : "PASS";

if (opts.json) {
  console.log(JSON.stringify({ brand: name, domain, label, verdict, fails, warnings: warns, results }, null, 2));
} else {
  console.log(`brand-truth check: ${name ?? "?"} (${domain})`);
  console.log(`text: ${label} (${T.trim().length} chars)`);
  console.log("");
  for (const r of results) {
    console.log(`[${r.status}] ${r.check}: ${r.message}`);
    if (r.detail && (r.status === "FAIL" || r.status === "WARN")) console.log(`        ${r.detail}`);
  }
  console.log("");
  console.log(`RESULT: ${verdict} (${fails} fail, ${warns} warning${warns === 1 ? "" : "s"})`);
}
process.exit(verdict === "FAIL" ? 1 : 0);
