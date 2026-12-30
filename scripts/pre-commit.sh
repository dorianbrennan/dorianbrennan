#!/bin/sh
# Install in .git/hooks/pre-commit; sanitise staged images before Git records them.
set -eu
cd "$(git rev-parse --show-toplevel)"
python3 scripts/image-privacy.py --clean-staged
