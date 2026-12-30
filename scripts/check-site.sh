#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dest="$(mktemp -d "${TMPDIR:-/tmp}/dorian-site-check.XXXXXX")"
trap 'rm -rf "$dest"' EXIT HUP INT TERM
python3 scripts/image-privacy.py --check .
python3 scripts/test-image-privacy.py
JEKYLL_ENV=production "${JEKYLL_BIN:-jekyll}" build --source . --destination "$dest"
python3 scripts/check-pages.py "$dest"
python3 scripts/image-privacy.py --check "$dest"
python3 scripts/security-check.py "$dest"
node scripts/test-site.cjs "$dest"
