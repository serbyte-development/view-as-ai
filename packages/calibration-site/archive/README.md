# Archived calibration website

The public deployment switched to the three-page Alder & Form studio website on 2026-11-29.
The previous source, plans, captures, and results remain in this package so historical evidence
retains its paths. They are excluded from the default production build.

## Location of the preserved work

- `../src/`: original fixtures, registry, renderer, server implementations, and telemetry.
- `../capture/` and `../captures/`: original capture procedure and paired evidence.
- `../CALIBRATION_PLAN.md`, `../BUILD_PLAN.md`, and `../CALIBRATION_RESULTS.md`: original study records.
- `../scripts/build-calibration.mjs`: original compiler and static fixture build entry point.
- `api/`: original Vercel function entry points, moved out of Vercel's live `api/` directory.
- `vercel.json`: original deployment configuration.

The full preceding committed website is recoverable from Git commit
`7e98978d738189de329412e3fc897de5103d6e1f`. Existing local evidence edits were preserved separately
from the studio commit. Restore that commit in a separate worktree for an original dynamic
deployment; the live project now deliberately has no fixture API endpoints.

## Rebuild the archived static pages

From the repository root:

```sh
npm run build:archive --workspace @serbyte/view-as-ai-calibration-site
```

This writes the older static pages to the package's ignored `dist/`. It does not deploy them.
Run the default build to return `dist/` to the three-page studio:

```sh
npm run build --workspace @serbyte/view-as-ai-calibration-site
```

Legacy fixture validation continues to use `check:fixtures`, which explicitly invokes the archived
builder. New study validation uses `check:studio`. The Vercel Git integration always uses the
default build. Old public fixture routes return 404 after deployment; their content is retained
here instead of being redirected into unrelated studio pages.
