# Workflow handoff

- Canonical handoff: https://github.com/pyw31337/macmini-workflow-handoff
- Read the canonical repository `AGENTS.md` and latest `inventory/workflows.json` before changing automated jobs.
- Any change to `.github/workflows/`, collection cadence, deployment triggers, secrets names, or local scheduler replacements must update this file and the canonical handoff repository in the same change.
- Never commit secret values, `.env` files, tokens, cookies, or machine-specific paths.

The authoritative workflow files remain in this repository under `.github/workflows/`. GitHub-hosted Actions do not depend on the old Mac.

## 2026-11-30 iMac local jobs

- `tools/local-culture-worker/run-culture-intelligence.sh` runs daily at 05:35 KST on the home iMac. The downloaded input and reports go to the UUID-verified iMac vault. Generated previews stay in the dedicated checkout. The preview uses the last valid input during a source outage and leaves poster enrichment to the publication job. Git publication is disabled for this job, and the Mac mini job is disabled.
- `tools/local-media-worker/run-local-photo-analysis.mjs` supports the iMac's local inbox. Fixed the duplicate Swift dictionary key that caused a crash before Vision could inspect a photo. The local worker retains suggestions on this computer.
- To return a local job to the Mac mini, stop the iMac job first and verify the old Mac mini plist and inputs before enabling it.

- culture-sync-daily.yml publishes normalized derivatives from the CultureFlow feed at 04:43 KST. CultureFlow owns collection and its GitHub fallback starts at 03:00 KST. To roll back the reservation, restore the previous cron and check the next source snapshot timestamp.

- The CultureFlow projection checks the owner version at 04:43 and 18:43 KST. Scheduled repeats fetch only the small owner manifest. A new version is staged locally and promoted after both archive reads agree and the quality check succeeds. The recorded version refers to the input; a category with a failed quality check retains its earlier snapshot. Roll back by restoring the earlier workflow at 04:43 KST.
