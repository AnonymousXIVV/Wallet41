---
name: Dev server proxy setup
description: How the React dev server runs on Replit — CRA's webpack-dev-server can't bind a detectable TCP socket due to Replit's port authority; use a custom Express + webpack-dev-middleware server instead.
---

CRA's `react-scripts start` (webpack-dev-server 4.x) compiles successfully and logs "Compiled successfully! localhost:3500" but its HTTP socket is **not visible in `/proc/net/tcp`** on Replit. Replit's port authority (`/run/replit/socks/portauthority.sock`) intercepts low-level socket binds, making the port invisible to standard TCP checks. This means `waitForPort` in Replit workflows never fires and the Replit webview can't reach the app.

**Why:** Replit's port authority intercepts `bind()` syscalls, so webpack-dev-server's server.listen() succeeds internally but no real TCP socket appears. Additionally, `detect-port` sees port 5000 as "occupied" (Replit's proxy connects to it), causing CRA to fall back unless patched. Even with a patched `choosePort`, webpack-dev-server's startCallback swallows errors silently (react-scripts doesn't handle the error argument in startCallback), so no indication of failure is given.

**Fix:** Replace `react-scripts start` with a custom Express server (`scripts/dev-server.js`) that:
1. Loads CRA's webpack config via `require('../node_modules/react-scripts/config/webpack.config')`
2. Uses `webpack-dev-middleware` (already installed as a dep of webpack-dev-server) to compile and serve the bundle in-memory
3. Proxies `/api/*` to `http://127.0.0.1:8000` via `http-proxy-middleware`
4. Calls `app.listen(5000, '0.0.0.0', ...)` — this creates a **real TCP socket** that Replit's waitForPort detects

**Workflow command:** `PORT=5000 HOST=0.0.0.0 node scripts/dev-server.js`

**How to apply:** If the dev server ever needs to be rebuilt, keep this pattern. Do NOT go back to `react-scripts start` on Replit — the port authority issue will recur.
