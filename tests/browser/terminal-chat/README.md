# Terminal chat browser regression

Start the development server and run the real component fixtures with synthetic, in-memory saves:

```sh
npm exec vite -- --host 127.0.0.1 --port 5197 --strictPort
node tests/browser/terminal-chat/check.cjs
```

The runner accepts `PLAYWRIGHT_MODULE_ROOT` (directory containing Playwright's package.json), `CHROME_PATH` (Chromium executable), `CHAT_TEST_URL` (Vite origin), and `CHAT_TEST_OUTPUT` (receipt and screenshot directory, default `.integration/terminal-chat`). It never opens a user account or calls a paid model.

The fixture includes the production academy shell's `z-index:2147483600` from `星穹游戏终端 (1).html` and renders the real floating terminal. The previous `body`-teleported reply menu had a lower z-index and was covered by that shell; the original code fails when the runner clicks “回复这条消息”. Removing the shell made the old preview incorrectly pass.

Checks cover six viewport sizes, group/private quoting, real mouse right-click and touch long-press, Shift+F10/Escape, viewport-edge menu placement, complete wide/tall/GIF images, preview without selection, movement cancellation, functional bottom categories, a 200-item collection and search, compact manager-only removal, failed-save rollback and retry, selecting/sending a sticker, and an actor reply resolved from the saved catalogue into a complete image with caption. PNG screenshots and a JSON receipt are written to the selected output directory.

No persistent fields or backup format changed. Existing `terminal-upgrade`, `terminal-save-compatibility`, and `backup-archive` tests cover terminal records and full local/cloud backup round trips.
