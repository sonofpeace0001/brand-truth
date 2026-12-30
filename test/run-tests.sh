#!/usr/bin/env bash
# Offline checks. Rebuilds the examples from saved responses if RAW_DIR is set, then runs the checker.
set -u
cd "$(dirname "$0")/.."
fail=0
expect() { # expect <exit code> <description> -- command...
  local want=$1 desc=$2; shift 3
  "$@" >/dev/null 2>&1; local got=$?
  if [ "$got" = "$want" ]; then echo "ok    $desc (exit $got)"; else echo "FAIL  $desc (exit $got, wanted $want)"; fail=1; fi
}
if [ -n "${RAW_DIR:-}" ]; then
  for d in linear.app vercel.com notion.so; do
    node bin/brand-truth.mjs $d --from-response "$RAW_DIR/brand-$d.json" --from-scrape "$RAW_DIR/scrape-$d.json" --out "examples/$d" >/dev/null || fail=1
  done
fi
for d in linear.app vercel.com notion.so; do
  for f in facts.json canonical.md llms.txt check-prompts.md; do
    [ -s "examples/$d/$f" ] && echo "ok    examples/$d/$f exists" || { echo "FAIL  examples/$d/$f missing"; fail=1; }
  done
  n=$(basename $d .app); n=$(basename $n .com); n=$(basename $n .so)
  std=$(mktemp); python3 -c "import json;print(json.load(open('examples/$d/facts.json'))['canonical']['standard'])" > "$std"
  expect 0 "$d canonical standard passes" -- node bin/brand-truth-check.mjs --facts examples/$d/facts.json "$std"
  rm -f "$std"
done
# checker behaviour on small hand-written inputs (these are test strings, not AI answers)
t=$(mktemp)
printf 'Linear (linear.com) is a product development system for teams.\n' > "$t"
expect 1 "wrong domain fails" -- node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json "$t"
printf 'Linear is a product development system for teams. Follow https://twitter.com/linearapp\n' > "$t"
expect 1 "wrong social profile fails" -- node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json "$t"
printf 'Linear is a product development system for teams and has 900 employees.\n' > "$t"
expect 1 "employee count outside the API range fails" -- node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json "$t"
printf 'Acme builds rockets for weekend launches and sells model kits.\n' > "$t"
expect 1 "missing name fails" -- node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json "$t"
printf 'See linear.app for details.\n' > "$t"
expect 1 "name only inside the domain does not count as the name" -- node bin/brand-truth-check.mjs --facts examples/linear.app/facts.json "$t"
rm -f "$t"
node test/test-sentences.mjs || fail=1

# The Wikipedia summaries in examples/checks are inputs. Check the reported overlap and status.
node --input-type=module -e '
import { spawnSync } from "node:child_process";
const cases = [
  ["linear", "linear.app", 1, "18%", "FAIL"],
  ["notion", "notion.so", 1, "17%", "FAIL"],
  ["vercel", "vercel.com", 0, "33%", "PASS"],
];
let bad = false;
for (const [c, d, code, pct, status] of cases) {
  const r = spawnSync(process.execPath, ["bin/brand-truth-check.mjs", "--facts", "examples/" + d + "/facts.json", "examples/checks/" + c + "-wikipedia.txt"], { encoding: "utf8" });
  const line = r.stdout.split(String.fromCharCode(10)).find(l => l.includes("] description:")) || "";
  const canonical = spawnSync(process.execPath, ["bin/brand-truth-check.mjs", "--facts", "examples/" + d + "/facts.json", "examples/checks/" + c + "-canonical.txt"], { encoding: "utf8" });
  if (r.status === code && line.includes(" " + pct + " ") && r.stdout.includes("RESULT: " + status) && canonical.status === 0) {
    console.log("ok    " + c + " Wikipedia example: " + status + ", " + pct + "; canonical example passes");
  } else {
    console.log("FAIL  " + c + " Wikipedia or canonical example");
    console.log(r.stdout + r.stderr + canonical.stdout + canonical.stderr);
    bad = true;
  }
}
process.exit(bad ? 1 : 0);
' || fail=1

exit $fail
