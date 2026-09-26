# Privacy Policy — Network Log Recorder

Last updated: 2026-09-26

## What this extension does
Network Log Recorder captures `fetch`/`XMLHttpRequest`/`sendBeacon`/form-submit
network activity on web pages you choose to record, so the data is not lost if
a browser tab or popup closes before you can inspect it in DevTools. You start
and stop recording manually from the extension's popup.

## Data collection and storage
- All captured data (request/response headers, bodies, URLs, timing) is stored
  **only** in your local browser profile, using the `chrome.storage.local` API.
- No data is transmitted to any external server, analytics service, or third
  party. This extension makes no network requests of its own.
- Data is grouped per website domain and remains on your device until you
  click **Download logs** (saves a JSON file to your computer via the
  browser's native download dialog) or **Clear logs** (deletes it).
- Uninstalling the extension, or clearing extension storage via Chrome
  settings, permanently deletes all captured data.

## Permissions used
- `storage` / `unlimitedStorage` — persist captured entries locally.
- `downloads` — save the exported JSON file when you click "Download logs".
- `offscreen` — required by Chrome's Manifest V3 architecture to generate the
  downloadable file from the background service worker.
- Host permissions (`<all_urls>`) — the capture script only runs on pages you
  actively choose to record; broad host access is required because recording
  can be started on any website.

## Contact
For questions about this extension, contact the developer at the email
associated with the Chrome Web Store listing.
