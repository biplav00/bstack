#!/usr/bin/env bash
# bstack hook: after the agent edits a test file, run ESLint on it.
# Exit 2 with the lint output tells Claude to fix the file.
# Exit 0 means: not a test file, no ESLint config, or lint passed.

input="$(cat)"

file="$(printf '%s' "$input" | node -e '
let s = "";
process.stdin.on("data", (d) => (s += d)).on("end", () => {
  try {
    const j = JSON.parse(s);
    console.log((j.tool_input && j.tool_input.file_path) || "");
  } catch {
    console.log("");
  }
});
' 2>/dev/null)"

[ -z "$file" ] && exit 0
[ -f "$file" ] || exit 0

case "$file" in
  *.spec.ts|*.spec.js|*.e2e.ts|*.e2e.js|*.test.ts|*.test.js) ;;
  *) exit 0 ;;
esac

# Find the project folder: the nearest parent that has an ESLint config.
dir="$(cd "$(dirname "$file")" && pwd)"
root=""
while [ "$dir" != "/" ]; do
  for cfg in eslint.config.js eslint.config.mjs eslint.config.cjs eslint.config.ts; do
    if [ -f "$dir/$cfg" ]; then
      root="$dir"
      break 2
    fi
  done
  dir="$(dirname "$dir")"
done

[ -z "$root" ] && exit 0

cd "$root" || exit 0
output="$(npx --no-install eslint --no-warn-ignored "$file" 2>&1)"
status=$?

if [ $status -eq 1 ]; then
  {
    echo "bstack lint failed for $file. Fix these problems:"
    echo "$output"
  } >&2
  exit 2
fi

exit 0
