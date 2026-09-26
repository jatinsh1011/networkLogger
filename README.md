# Network Log Recorder

Chrome (Manifest V3) extension that captures `fetch`/`XHR`/`sendBeacon`/form-submit
traffic — with full request and response bodies where the browser allows it — so
the logs survive a popup/tab closing, and can be downloaded as JSON per domain.

## Load it in Chrome

1. Go to `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder.
4. Pin the extension for easy access.

## Usage

1. Open the site you want to capture, click the extension icon, click **Start Recording**.
   Recording is global — it applies to every open tab/domain from that point on.
2. Reproduce the flow (including anything that opens/closes a popup tab).
3. Click the extension icon again on the domain you care about and click **Download logs**
   to get a `network-logs-<domain>-<timestamp>.json` file with every captured entry.
4. Click **Clear logs** to wipe stored entries for that domain.

## How it works

- `capture-main-world.js` runs in the page's main JS world (`"world": "MAIN"`) so it can
  patch the page's real `fetch`/`XMLHttpRequest`/`sendBeacon`/form-submit methods.
- `relay.js` runs in the isolated content-script world, listens for `postMessage` events
  from the capture script, and forwards them to the background service worker — but only
  while recording is enabled.
- `background.js` is the MV3 service worker. It appends entries into `chrome.storage.local`
  keyed per domain, and drives the download flow.
- `offscreen.js` exists only because MV3 service workers can't call `URL.createObjectURL`
  directly — an offscreen document creates the Blob URL, which the service worker then
  passes to `chrome.downloads.download()`.

## Known limitations

- Real page-navigation form POSTs (not `fetch`/XHR) can only be logged on the request side —
  the browser doesn't expose the response of an actual navigation to page JS.
- Cross-origin `<img>`/`<script>`/iframe requests are logged via `PerformanceObserver`
  (url, timing, size) without bodies — same restriction DevTools has for opaque responses.
