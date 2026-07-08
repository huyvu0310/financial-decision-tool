# Fix — "Data disappears on server restart" (port drift vs per-origin LocalStorage)

**Date**: 2026-07-06
**Component**: dev config (package.json)
**Status**: Fixed

## Root cause
Persistence was never broken — the store writes to LocalStorage (`fdp-state-v1`, v3, `createJSONStorage(localStorage)`). But `next dev` ran without a pinned port: when 3000 was occupied during a restart, Next silently hopped to 3001. LocalStorage is scoped per origin (host **and port**), so the browser on the new port saw an empty bucket — data looked lost but still lived under the old origin.

## Fix
Pinned `dev` and `start` to `-p 4000` in package.json (user-requested port). Verified HTTP 200 on :4000. Updated docs/codebase-summary.md run instructions with the per-origin rationale.

## Recovery note
Data saved under an old origin (localhost:3000/3001) can be recovered by opening the app on that origin once, using Export JSON, then Import JSON at localhost:4000.
