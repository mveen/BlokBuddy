#!/usr/bin/env bash
# Runs tests/e2e/firebase.mjs against the Firebase emulators (Auth + Firestore). Needs node, Java 21+ and playwright.
set -euo pipefail
cd "$(dirname "$0")/.."
tools="${RULES_TOOLS_DIR:-$(mktemp -d)}"
mkdir -p "$tools"
if [ ! -d "$tools/node_modules/firebase-tools" ]; then
  (cd "$tools" && npm init -y >/dev/null && npm install --no-audit --no-fund firebase-tools@15.36.0)
fi
"$tools/node_modules/.bin/firebase" emulators:exec --only auth,firestore --project demo-studiesupport --config firebase.json 'node tests/e2e/firebase.mjs'
