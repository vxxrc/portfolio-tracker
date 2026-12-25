#!/usr/bin/env bash
# Encrypts the latest data and pushes it to the website. Never prints holdings.
# Usage: publish_site.sh <holdings folder|.jsonl> <live.json|.jsonl> <key.json|.jsonl>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
url=https://github.com/vxxrc/portfolio-tracker
manage=https://claude.ai/artifact/VHe9uAs59EiRTJHza2YbLE
dir="$(mktemp -d)"; trap 'rm -rf "$dir"' EXIT
git clone -q --depth 1 "$url" "$dir/site"
node "$here/encrypt.mjs" "$1" "$2" "$3" "$dir/site/docs/data.json" "$manage"
cd "$dir/site"
git add docs/data.json
git diff --cached --quiet && { echo "nothing new"; exit 0; }
[ "$(git diff --cached --name-only)" = docs/data.json ] || { echo "unexpected files staged" >&2; exit 1; }
git commit -q -m "Update encrypted data"
git push -q origin HEAD:main
echo "website updated: $(git rev-parse --short HEAD)"
