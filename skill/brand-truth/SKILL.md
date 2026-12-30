---
name: brand-truth
description: Build one canonical company description from the company's own site through Context.dev, write facts.json, canonical.md, llms.txt and check prompts, then check AI answers, directory bios and social bios against those facts. Use when asked to fix what AI gets wrong about a brand, make the company description consistent, write an llms.txt, or audit brand descriptions.
---

# brand-truth

Use this when someone wants AI assistants and directories to describe their company the same way the company describes itself.

## Steps

1. Get the company's domain from the user. Do not guess it.
2. Build the brand files:

   ```bash
   node <brand-truth>/bin/brand-truth.mjs <domain> --scrape --out brand-truth
   ```

   This needs `CONTEXT_DEV_API_KEY`. It costs 10 credits for the Brand API plus about 1 credit for the homepage scrape. Never print the key.
3. Read `brand-truth/facts.json`. Check `excluded` for social links or addresses the script dropped, and check `socials.notes` for profiles where the homepage links somewhere else. Tell the user about anything that looks wrong. Do not silently fix it.
4. Show the user `brand-truth/canonical.md`. The standard version is the one to use everywhere. Ask the user to confirm it before it goes into bios, metadata or profiles. Do not add facts that are not in facts.json, such as founding years, customer counts or funding.
5. Show `brand-truth/llms.txt` as a draft. The user decides whether to publish it at `/llms.txt`.
6. To check what others say about the brand, use the prompts in `brand-truth/check-prompts.md`. Ask the user to paste each AI answer or directory bio into a text file. Do not write an answer yourself and present it as what an AI assistant said.
7. Run the checker on each text:

   ```bash
   node <brand-truth>/bin/brand-truth-check.mjs --facts brand-truth/facts.json <file>
   ```

   Report every FAIL and WARN line. A WARN on a year or number means the fetched facts do not contain it, not that it is wrong.
8. For each real conflict, point to the page that probably causes it (an old directory profile, an outdated bio) and suggest updating that page to the standard description.

## Rules

- Only use facts that are in facts.json, and say where each came from.
- The checker compares words. It does not understand meaning. Say so when you report a description drift result.
- Keep the API key out of files, logs and replies.
