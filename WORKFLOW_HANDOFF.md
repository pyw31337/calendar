# Workflow handoff

- Canonical handoff: https://github.com/pyw31337/macmini-workflow-handoff
- Read the canonical repository `AGENTS.md` and latest `inventory/workflows.json` before changing automated jobs.
- Any change to `.github/workflows/`, collection cadence, deployment triggers, secrets names, or local scheduler replacements must update this file and the canonical handoff repository in the same change.
- Never commit secret values, `.env` files, tokens, cookies, or machine-specific paths.

The authoritative workflow files remain in this repository under `.github/workflows/`. GitHub-hosted Actions do not depend on the old Mac.

## 2026-11-30 iMac local jobs

- `tools/local-culture-worker/run-culture-intelligence.sh` runs daily at 02:20 KST on the home iMac. Its report and generated files stay in the dedicated checkout. Git publication is disabled for this job, and the Mac mini job is disabled.
- `tools/local-media-worker/run-local-photo-analysis.mjs` supports the iMac's local inbox. Fixed the duplicate Swift dictionary key that caused a crash before Vision could inspect a photo. The local worker retains suggestions on this computer.
- To return a local job to the Mac mini, stop the iMac job first and verify the old Mac mini plist and inputs before enabling it.
