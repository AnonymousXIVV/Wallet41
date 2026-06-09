/**
 * CRA development proxy + response-header middleware.
 *
 * Two jobs:
 *  1. Proxy /api/* requests to the PHP backend (also declared in package.json
 *     "proxy", but express middleware takes precedence when this file exists).
 *  2. Set Cache-Control: no-store on every .js/.chunk.js response so the
 *     browser never serves a stale chunk reference after a hot-reload rebuild.
 *     Without this, webpack's hash-named vendor chunks (e.g. the FontAwesome
 *     chunk) cause ChunkLoadErrors whenever the bundle rebuilds and the hash
 *     changes while the browser still holds the old bundle.js in cache.
 */
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function (app) {
  app.use(
    '/api',
    createProxyMiddleware({
      target: 'http://127.0.0.1:8000',
      changeOrigin: true,
    })
  );

  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });
};
