#!/usr/bin/env bash
set -Eeuo pipefail

# ASTON OS 15.5 — reproducible lockfile bootstrap.
# Run from the repository root in GitHub Codespaces (Node.js 22).

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

node -e '
  const major = Number(process.versions.node.split(".")[0]);
  if (major !== 22) {
    console.error(`Expected Node.js 22; found ${process.version}`);
    process.exit(1);
  }
'

test -f package.json || { echo "ERROR: package.json not found at repository root." >&2; exit 1; }

if [[ -f npm-shrinkwrap.json ]]; then
  echo "ERROR: npm-shrinkwrap.json exists; resolve the lockfile policy before proceeding." >&2
  exit 1
fi

if [[ -f package-lock.json ]]; then
  echo "package-lock.json already exists; refusing to overwrite it."
  exit 1
fi

echo "Generating package-lock.json from the checked-in package.json..."
npm install --package-lock-only --ignore-scripts --no-audit --no-fund

echo "Checking lockfile structure and root manifest identity..."
node --input-type=module <<'NODE'
import fs from "node:fs";

const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));

if (lock.lockfileVersion !== 3) {
  throw new Error(`Expected lockfileVersion 3; got ${lock.lockfileVersion}`);
}
if (lock.name !== manifest.name || lock.version !== manifest.version) {
  throw new Error("Lockfile name/version do not match package.json.");
}
if (lock.packages?.[""]?.name !== manifest.name ||
    lock.packages?.[""]?.version !== manifest.version) {
  throw new Error("Lockfile root package metadata does not match package.json.");
}
console.log(`OK: lockfile v${lock.lockfileVersion}, ${Object.keys(lock.packages ?? {}).length} package entries.`);
NODE

echo "Verifying clean installation strictly from package-lock.json..."
npm ci --ignore-scripts --no-audit --no-fund
npm ls --all

echo
echo "Lockfile generated and npm ci verification passed."
echo "Review the diff, then commit only package-lock.json (and this helper if desired):"
echo "  git status --short"
echo "  git diff -- package-lock.json"
echo "  git add package-lock.json"
echo '  git commit -m "chore(deps): add reproducible npm lockfile"'
echo '  git push -u origin chore/add-lockfile'
