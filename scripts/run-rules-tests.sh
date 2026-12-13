#!/usr/bin/env bash
# Tests firestore.rules against the Firestore emulator. Needs node and Java 21+.
# The test tools are installed in a temporary folder, not in the repo.
set -euo pipefail
cd "$(dirname "$0")/.."
tools="${RULES_TOOLS_DIR:-$(mktemp -d)}"
mkdir -p "$tools"
if [ ! -d "$tools/node_modules/firebase-tools" ]; then
  (cd "$tools" && npm init -y >/dev/null && npm install --no-audit --no-fund firebase-tools@15.36.0 @firebase/rules-unit-testing@5.0.2 firebase@12.19.0)
fi
if [ -e node_modules ] && [ ! -L node_modules ]; then echo "node_modules exists and is not a link" >&2; exit 1; fi
ln -sfn "$tools/node_modules" node_modules
trap 'rm -f node_modules' EXIT
"$tools/node_modules/.bin/firebase" emulators:exec --only firestore --project demo-studiesupport --config firebase.json 'node tests/rules/rules.test.mjs'
