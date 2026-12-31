#!/usr/bin/env bash
# The checks of this package: install, typecheck (the example too, never run), unit tests, build, package lint, then the unit
# tests again against the older AI SDK and zod majors it supports. The tests mock the HTTP layer:
# nothing here calls the ScrapeBeaver API or needs a key (the live test is `npm run test:live`).
set -euo pipefail
cd "$(dirname "$0")"

npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run lint

# peerDependencies: ai ^5 || ^6 || ^7, zod ^3.25.76 || ^4.1.8. The lock file holds the newest;
# the others are tried here, then the lock file's versions are put back.
restore() { npm ci --no-audit --no-fund --prefer-offline > /dev/null; }
trap restore EXIT
# The example's providers move with the AI SDK major, so they are swapped too (type-checked only).
for set in 'ai@6 zod@4 @ai-sdk/openai@3 @ai-sdk/anthropic@3' 'ai@5 zod@3 @ai-sdk/openai@2 @ai-sdk/anthropic@2'; do
  echo "--- with $set"
  # shellcheck disable=SC2086
  npm install --no-save --no-audit --no-fund $set > /dev/null
  npm run typecheck
  npm test
done
