# Checker input examples

Each `.txt` file here is an input for `bin/brand-truth-check.mjs`.

- `<company>-wikipedia.txt`: the unchanged lead summary returned by the English Wikipedia summary API on 2026-12-30. These are third-party descriptions, not AI answers.
- `<company>-canonical.txt`: the standard description from the company's `canonical.md`.

Run these from the repository root:

```bash
node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json examples/checks/linear-wikipedia.txt
node bin/brand-truth-check.mjs --facts examples/notion.so/facts.json examples/checks/notion-wikipedia.txt
node bin/brand-truth-check.mjs --facts examples/vercel.com/facts.json examples/checks/vercel-wikipedia.txt
```

To check a canonical description, use the matching `<company>-canonical.txt` file. The checker exits with 1 on FAIL and 0 on PASS.

## Wikipedia sources and license

The Wikipedia texts are by Wikipedia contributors and are licensed under [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/). They are not covered by this repository's MIT license.

- `linear-wikipedia.txt`: [Linear (company)](<https://en.wikipedia.org/wiki/Linear_(company)>), English Wikipedia ([contributors and history](<https://en.wikipedia.org/wiki/Linear_(company)?action=history>), [revision 1388589145](https://en.wikipedia.org/w/index.php?oldid=1388589145)).
- `notion-wikipedia.txt`: [Notion (productivity software)](<https://en.wikipedia.org/wiki/Notion_(productivity_software)>), English Wikipedia ([contributors and history](<https://en.wikipedia.org/wiki/Notion_(productivity_software)?action=history>), [revision 1390854739](https://en.wikipedia.org/w/index.php?oldid=1390854739)).
- `vercel-wikipedia.txt`: [Vercel](<https://en.wikipedia.org/wiki/Vercel>), English Wikipedia ([contributors and history](<https://en.wikipedia.org/wiki/Vercel?action=history>), [revision 1392824420](https://en.wikipedia.org/w/index.php?oldid=1392824420)).
