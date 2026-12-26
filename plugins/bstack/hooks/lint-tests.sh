#!/usr/bin/env bash
# bstack hook: after the agent edits a test file, run ESLint or Biome lint on it.
# Exit 2 with the lint output tells Claude to fix the file.
# Exit 0 means: not a test file, no linter config, lint passed, or the linter could not run (the user sees a notice).
#
# Speed: no Node process for files that are not tests, and the project's own
# linter binary is called directly (npx adds about 200 ms).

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
has_setup() {
  local d="$1"
  until [ -f "$d/.bstack/config.json" ]; do
    [ "$d" = "/" ] && return 1
    d="$(dirname "$d")"
  done
}
if ! has_setup "$dir"; then
  # A git worktree has no .bstack folder: look at the same place in the main checkout.
  common="$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || exit 0
  has_setup "$(dirname "$common")/$(git -C "$dir" rev-parse --show-prefix)" || exit 0
fi

# Find the project folder: the nearest parent that has an ESLint or Biome config.
dir="$(cd "$(dirname "$file")" && pwd)"
root=""
while [ "$dir" != "/" ]; do
  for cfg in eslint.config.js eslint.config.mjs eslint.config.cjs eslint.config.ts; do
    if [ -f "$dir/$cfg" ]; then
      root="$dir"
      tool=eslint name=ESLint args=(--no-warn-ignored)
      break 2
    fi
  done
  if [ -f "$dir/biome.json" ] || [ -f "$dir/biome.jsonc" ]; then
    root="$dir"
    tool=biome name=Biome args=(lint --no-errors-on-unmatched)
    break
  fi
  dir="$(dirname "$dir")"
done

[ -z "$root" ] && exit 0

cd "$root" || exit 0

# Monorepos often install ESLint in a parent folder.
bin="$root"
until [ -x "$bin/node_modules/.bin/$tool" ]; do
  if [ "$bin" = "/" ]; then
    printf '%s\n' "{\"systemMessage\":\"[bstack] $name is not installed, so this test file was not linted. Install the packages named at the top of the $name config.\"}"
    exit 0
  fi
  bin="$(dirname "$bin")"
done

output="$("$bin/node_modules/.bin/$tool" "${args[@]}" "$file" 2>&1)"
status=$?

if [ $status -eq 1 ]; then
  {
    echo "bstack lint failed for $file. Fix these problems:"
    echo "$output"
  } >&2
  exit 2
elif [ $status -ne 0 ]; then
  printf '%s\n' "{\"systemMessage\":\"[bstack] $name could not run, so this test file was not linted. Run $name by hand to see the config error.\"}"
fi

exit 0
