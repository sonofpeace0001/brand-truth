# brand-truth

Give your company one description, built from its own site, and check any text about the brand against it.

brand-truth takes a domain, pulls the company's facts through the Context.dev Brand API (and optionally its homepage through the Context.dev Scrape API), and writes:

- `facts.json`: name, domain, description, slogan, socials, industries, employee range, headquarters and site links, each with the API and field it came from
- `canonical.md`: a short, standard and long company description, copied from the fetched description and split into sentences
- `llms.txt`: a draft in the [llms.txt](https://llmstxt.org/) format (H1 name, blockquote summary, link sections)
- `check-prompts.md`: prompts to paste into ChatGPT, Claude, Gemini or Perplexity to see what they say about the brand

A second script, `brand-truth-check`, compares any text (an AI answer you pasted, a directory or review profile, a social bio) with `facts.json` and prints a PASS/FAIL report.

## The problem

[@TheCoolestCool posted an AEO checklist](https://x.com/TheCoolestCool/status/2137654834606305634) that starts "AEO is so simple" and then lists what it actually takes. Two of the steps:

> fix what AI gets wrong about your brand
> use the same company description everywhere

Later steps say to test buyer prompts across ChatGPT, Gemini, Claude and Perplexity, and to rerun them every month because answers change. brand-truth handles the description and the checking part: it gives you the company's own wording as the reference, and a checker that flags text that drifts from it.

## Install

```bash
git clone https://github.com/sonofpeace0001/brand-truth.git && cd brand-truth && mkdir -p ~/.claude/skills && cp -r skill/brand-truth ~/.claude/skills/
```

For Codex, Cursor or other agents, copy `SKILL.md` into `AGENTS.md`, `CLAUDE.md` or your rules folder. The scripts need Node 18 or newer and have no dependencies.

You need a Context.dev API key in `CONTEXT_DEV_API_KEY` (`CONTEXT_API_KEY` also works). You can get a key here: https://link.context.dev/son-of-peace-free (referral link).

```bash
export CONTEXT_DEV_API_KEY=your_key_here
```

## Usage

Build the files for a domain:

```bash
node bin/brand-truth.mjs linear.app --scrape --out brand-truth
```

Output from the Linear run (the live responses were saved and replayed through the script, so the credit numbers are the ones the API reported for those calls):

```
brand-truth: Linear (linear.app)
  brand api: saved Brand API response, HTTP 200, credits 10
  homepage:  saved Scrape API response, HTTP 200, credits 1
  facts: 10 (name, domain, description, slogan, language, socials, industries, employees, headquarters, links)
  socials: x x.com/linear, youtube youtube.com/@linear, github github.com/linear, linkedin linkedin.com/company/linearapp, instagram instagram.com/linear_app, facebook facebook.com/pages/Linearapp/641126879692279
  standard: Linear is a product development system for teams and AI agents to plan, build, and review software. It brings customer feedback, plans, specifications, issues, projects, code, and reviews together in a shared system.
  credits used: 11
  wrote: examples/linear.app/{facts.json,canonical.md,llms.txt,check-prompts.md}
```

Options: `--scrape` adds the homepage (about 1 credit) for its title, meta description, canonical URL and social links. `--log file.jsonl` appends one line per API call, without the key. `--raw-dir dir` saves raw responses. `--from-response brand.json` and `--from-scrape scrape.json` rebuild the files from saved responses without using credits.

Check a text:

```bash
node bin/brand-truth-check.mjs --facts brand-truth/facts.json answer.txt
pbpaste | node bin/brand-truth-check.mjs --facts brand-truth/facts.json -
```

Options: `--label` names the text in the report, `--json` prints JSON, `--strict` treats warnings as failures. Exit code is 0 for PASS and 1 for FAIL.

## What the checker looks at

| Check | FAIL when | WARN when |
| --- | --- | --- |
| Name | the company name from facts.json does not appear as a word (a name that only appears inside a domain or URL does not count) | it appears only with different capitalization |
| Domain | the text uses a different domain that starts with the company's name, such as `linear.com` when the official domain is `linear.app` | never |
| Socials | a linked profile on X/Twitter, LinkedIn, GitHub, YouTube, Instagram, Facebook, TikTok, Threads or Bluesky differs from the one in facts.json | a profile is on a network that facts.json does not list |
| Employees | a phrase like "900 employees" falls outside the employee count or range in facts.json | the text gives a count and facts.json has none |
| Years and numbers | never | a year or number in the text is not in the fetched facts, so it cannot be confirmed or ruled out |
| Description | less than 20% of the text's content words appear in the company's own description, slogan or homepage meta description | 20% to 35% |

## Before / after

The "before" texts are real third-party descriptions: the English Wikipedia summary of each company, fetched on 2026-12-30. They are not AI answers. There was no model available to produce real ChatGPT, Claude, Gemini or Perplexity answers, so none are shown. The full lead summaries are in [examples/checks](examples/checks) and are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); see [the source and attribution notes](examples/checks/README.md).

Run these commands from the repository root to reproduce the results below (no API key or credits needed):

```bash
node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json examples/checks/linear-wikipedia.txt
node bin/brand-truth-check.mjs --facts examples/notion.so/facts.json examples/checks/notion-wikipedia.txt
node bin/brand-truth-check.mjs --facts examples/vercel.com/facts.json examples/checks/vercel-wikipedia.txt
```

**Before: Linear on Wikipedia.** The summary calls Linear "an American project management software and company" and gives a founding year.

```
brand-truth check: Linear (linear.app)
text: linear-wikipedia.txt (165 chars)

[PASS] name: company name "Linear" is present
[INFO] domain: no website domain in the text
[INFO] socials: no social profile links in the text
[WARN] years: year 2019 is not in the fetched facts, so it cannot be confirmed or ruled out
[FAIL] description: description drift: only 18% of the text's content words appear in the company's own description (FAIL below 20%)
        shared words: linear, project, software

RESULT: FAIL (1 fail, 1 warning)
```

**Before: Notion on Wikipedia.** The summary calls Notion "a productivity and note-taking application".

```
[WARN] years: year 2016 is not in the fetched facts, so it cannot be confirmed or ruled out
[FAIL] description: description drift: only 17% of the text's content words appear in the company's own description (FAIL below 20%)
        shared words: company, knowledge, notion, project, workspace

RESULT: FAIL (1 fail, 1 warning)
```

**Before: Vercel on Wikipedia.** The summary calls Vercel "an American cloud application company" and says it created Next.js. Result: PASS with 1 warning, "possible description drift: 33%".

**After: one command, one description.** `canonical.md` for Linear:

```
## Standard

Linear is a product development system for teams and AI agents to plan, build, and review software. It brings customer feedback, plans, specifications, issues, projects, code, and reviews together in a shared system.
```

Checking that standard description against facts.json:

```bash
node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json examples/checks/linear-canonical.txt
```

```
brand-truth check: Linear (linear.app)
text: linear-canonical.txt (216 chars)

[PASS] name: company name "Linear" is present
[INFO] domain: no website domain in the text
[INFO] socials: no social profile links in the text
[PASS] description: 100% of the text's content words appear in the company's own description

RESULT: PASS (0 fail, 0 warnings)
```

The canonical description passing is a sanity check, not proof of accuracy. It passes because it is the reference text.

| Company | Facts kept | Wikipedia summary | Canonical standard |
| --- | --- | --- | --- |
| Linear (linear.app) | 10 | FAIL, description 18%, year 2019 unverified | PASS |
| Vercel (vercel.com) | 13 | PASS, 1 warning, description 33% | PASS |
| Notion (notion.so) | 13 | FAIL, description 17%, year 2016 unverified | PASS |

Notion's homepage redirected to `www.notion.com`, so `notion.com` is stored as a domain alias and is not flagged as a wrong domain.

Input texts for these checks, with Wikipedia attribution: [examples/checks](examples/checks). Output files: [examples](examples). Call log: [test/results/log.jsonl](test/results/log.jsonl). The three companies used 33 credits: 3 Brand API calls at 10 credits and 3 homepage scrapes at 1 credit.

Hand-written test strings (not AI answers) cover the other checks: `linear.com` fails as a wrong domain, `twitter.com/linearapp` fails against `x.com/linear`, and "900 employees" fails against Linear's API range of 51 to 200. Run them with `bash test/run-tests.sh`.

## Limits

- The descriptions are only as good as the Context.dev data. The API can return stale or wrong fields. In a Linear response saved on 2026-12-29, the Instagram link pointed to an Instagram "popular" page and the street address was garbled. The script drops social links that are not profiles and street addresses that look garbled, and lists them under `excluded` in facts.json. Today's Linear response had neither problem. Read the output before publishing it.
- The employee range and headquarters come from the API's company data, not necessarily from the company's site.
- The description check compares words, not meaning. A correct description written in different words can score low, and a wrong description that reuses the company's words can score high. Treat drift as a prompt to read the text, not as a verdict.
- A year or number that is not in the fetched facts gets a warning. The checker cannot tell whether it is right or wrong, because the API data often has no founding year.
- The domain check only flags domains that start with the company's name. A wrong domain with an unrelated name is not detected.
- Social profiles are compared only when the text links to them. Handles written as plain text, like "@linear", are not checked.
- brand-truth does not query any AI assistant. You paste the answers in yourself.

## License

MIT. See [LICENSE](LICENSE). The Wikipedia summaries in `examples/checks/*-wikipedia.txt` are CC BY-SA 4.0; see [examples/checks/README.md](examples/checks/README.md).
