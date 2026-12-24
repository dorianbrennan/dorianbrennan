#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dest="$(mktemp -d "${TMPDIR:-/tmp}/dorian-site-check.XXXXXX")"
trap 'rm -rf "$dest"' EXIT HUP INT TERM
JEKYLL_ENV=production "${JEKYLL_BIN:-jekyll}" build --source . --destination "$dest"
python3 scripts/check-pages.py "$dest"
node scripts/test-site.cjs "$dest"
