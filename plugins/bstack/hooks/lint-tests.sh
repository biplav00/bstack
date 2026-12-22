#!/usr/bin/env bash
# bstack hook: after the agent edits a test file, run ESLint on it.
# Exit 2 with the lint output tells Claude to fix the file.
# Exit 0 means: not a test file, no ESLint config, or lint passed.
#
# Speed: no Node process for files that are not tests, and the project's own
# ESLint binary is called directly (npx adds about 200 ms).

input="$(cat)"

# First "file_path" in the JSON input. Plain shell tools only.
file="$(printf '%s' "$input" | grep -o '"file_path"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 | sed 's/.*:[[:space:]]*"\(.*\)"$/\1/')"

[ -z "$file" ] && exit 0

case "$file" in
  *.spec.[jt]s|*.spec.[jt]sx|*.spec.mjs|*.test.[jt]s|*.test.[jt]sx|*.test.mjs|*.e2e.[jt]s|*.e2e.[jt]sx|*.e2e.mjs|*.cy.[jt]s|*.cy.[jt]sx|*.cy.mjs) ;;
  *) exit 0 ;;
esac

[ -f "$file" ] || exit 0

# Only in projects set up with /bstack:init: the plugin is installed for every project.
dir="$(cd "$(dirname "$file")" && pwd)"
until [ -f "$dir/.bstack/config.json" ]; do
  [ "$dir" = "/" ] && exit 0
  dir="$(dirname "$dir")"
done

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

if [ -x "$root/node_modules/.bin/eslint" ]; then
  output="$("$root/node_modules/.bin/eslint" --no-warn-ignored "$file" 2>&1)"
else
  output="$(npx --no-install eslint --no-warn-ignored "$file" 2>&1)"
fi
status=$?

if [ $status -eq 1 ]; then
  {
    echo "bstack lint failed for $file. Fix these problems:"
    echo "$output"
  } >&2
  exit 2
fi

exit 0
