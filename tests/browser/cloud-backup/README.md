# Browser compression regression

Use the Vite origin and Playwright/Chromium configuration described in ../terminal-chat/README.md, then run:

```sh
node tests/browser/cloud-backup/check.cjs
```

This creates 24 MiB of deterministic synthetic data in browser memory, disables crypto.subtle, and exercises the production gzip, chunk upload, hash verification and download functions against a synthetic API. It checks byte-exact reconstruction, bounded chunks, one non-forced publication, and rejection of a deliberately corrupted chunk. It never reads a real browser profile, uses a GitHub token, or uploads to GitHub. Transport/restore integration is separately covered in tests/cloud-backup-large.test.ts.

The output is cloud-backup-receipt.json in CHAT_TEST_OUTPUT or .integration/cloud-backup-browser.
