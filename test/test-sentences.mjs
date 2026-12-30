// Offline sentence-splitting test. Uses synthetic saved responses and no network.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "brand-truth-sentences-"));

function build(description) {
  const input = path.join(tmp, "brand.json");
  const out = path.join(tmp, "out");
  fs.writeFileSync(input, JSON.stringify({ brand: { name: "Acme", domain: "acme.example", description } }));
  const env = { ...process.env };
  delete env.CONTEXT_DEV_API_KEY;
  delete env.CONTEXT_API_KEY;
  const r = spawnSync(process.execPath, [path.join(root, "bin/brand-truth.mjs"), "acme.example", "--from-response", input, "--out", out], { env, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return {
    canonical: JSON.parse(fs.readFileSync(path.join(out, "facts.json"), "utf8")).canonical,
    md: fs.readFileSync(path.join(out, "canonical.md"), "utf8"),
    llms: fs.readFileSync(path.join(out, "llms.txt"), "utf8"),
  };
}

const cases = [
  ["Acme supports Next.js and Node.js.", "It also runs version 3.5 on acme.example.", "Contact us today.", "No final punctuation"],
  ["Acme Inc. builds developer tools.", "Tools include frameworks, e.g. Next.js and Astro.", "More are coming soon."],
  ["Acme sells tools (e.g. editors, i.e. writing apps) in the U.S. and Europe.", "Dr. Smith founded it?", "Yes!", "It is still growing"],
  ['Acme calls itself "a tool for teams."', "Is that useful?", "Yes."],
  ["Acme built next.js.", "Node.js is supported too"],
  ["Acme has one sentence without an ending"],
];

try {
  for (const s of cases) {
    const text = s.join(" ");
    const { canonical, md, llms } = build(text);
    assert.equal(canonical.short, s[0]);
    assert.equal(canonical.standard, s.slice(0, 2).join(" "));
    assert.equal(canonical.long, text);
    assert.ok(md.includes(text));
    assert.ok(llms.includes(text));
  }

  // Each committed example must preserve the full source description.
  for (const d of ["linear.app", "vercel.com", "notion.so"]) {
    const dir = path.join(root, "examples", d);
    const f = JSON.parse(fs.readFileSync(path.join(dir, "facts.json"), "utf8"));
    const desc = f.facts.description.value.replace(/\s+/g, " ").trim();
    assert.ok(f.canonical.long.startsWith(desc), d + " long description lost source text");
    for (const file of ["canonical.md", "llms.txt"]) {
      assert.ok(fs.readFileSync(path.join(dir, file), "utf8").includes(desc), d + "/" + file + " lost source text");
    }
  }
  console.log("ok    sentence splitting: " + cases.length + " offline cases and 3 committed examples");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
