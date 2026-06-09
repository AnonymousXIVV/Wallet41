'use strict';

process.env.BABEL_ENV = 'development';
process.env.NODE_ENV = 'development';
process.env.PUBLIC_URL = '';

const path = require('path');
const express = require('express');
const webpack = require('webpack');
const webpackDevMiddleware = require('webpack-dev-middleware');
const { createProxyMiddleware } = require('http-proxy-middleware');
const chalk = require('react-dev-utils/chalk');
const clearConsole = require('react-dev-utils/clearConsole');

// Load CRA's env into process.env
require('../node_modules/react-scripts/config/env');

const configFactory = require('../node_modules/react-scripts/config/webpack.config');
const paths = require('../node_modules/react-scripts/config/paths');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = parseInt(process.env.PORT, 10) || 5000;

const webpackConfig = configFactory('development');

// Remove the entry points that reference webpack-dev-server's HMR client
// since we're not using webpack-dev-server
if (Array.isArray(webpackConfig.entry)) {
  webpackConfig.entry = webpackConfig.entry.filter(
    (e) => typeof e !== 'string' || !e.includes('webpack-dev-server')
  );
}

const compiler = webpack(webpackConfig);

let isFirstBuild = true;

compiler.hooks.invalid.tap('devServer', () => {
  clearConsole();
  console.log('Compiling...');
});

compiler.hooks.done.tap('devServer', (stats) => {
  clearConsole();
  const statsData = stats.toJson({ all: false, warnings: true, errors: true });

  if (statsData.errors && statsData.errors.length > 0) {
    console.log(chalk.red('Failed to compile.\n'));
    statsData.errors.forEach((e) => console.log(typeof e === 'string' ? e : e.message || JSON.stringify(e)));
  } else if (statsData.warnings && statsData.warnings.length > 0) {
    console.log(chalk.yellow('Compiled with warnings.\n'));
    statsData.warnings.forEach((w) => console.log(typeof w === 'string' ? w : w.message || JSON.stringify(w)));
  } else {
    if (isFirstBuild) {
      isFirstBuild = false;
      console.log(chalk.green('Compiled successfully!'));
      console.log();
      console.log('You can now view the app in the browser.');
      console.log();
      console.log(`  ${chalk.bold('Local:')}  http://localhost:${PORT}`);
      console.log();
    } else {
      console.log(chalk.green('Compiled successfully!'));
    }
  }
});

const app = express();

// Proxy /api/* to PHP backend
app.use(
  '/api',
  createProxyMiddleware({
    target: 'http://127.0.0.1:8000',
    changeOrigin: true,
    logLevel: 'warn',
  })
);

// webpack-dev-middleware serves the compiled bundle in-memory
const devMiddleware = webpackDevMiddleware(compiler, {
  publicPath: webpackConfig.output.publicPath || '/',
  stats: 'none',
});

app.use(devMiddleware);

// No-cache headers to prevent stale chunks
app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// Serve public static assets
app.use(express.static(paths.appPublic));

// SPA fallback — serve webpack's in-memory compiled index.html for all non-asset routes
app.get('*', (_req, res) => {
  const indexPath = path.join(webpackConfig.output.path, 'index.html');
  const outputFs = devMiddleware.context.outputFileSystem;
  if (outputFs && typeof outputFs.readFile === 'function') {
    outputFs.readFile(indexPath, (err, data) => {
      if (err) {
        res.sendFile(path.join(paths.appPublic, 'index.html'));
      } else {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(data);
      }
    });
  } else {
    res.sendFile(path.join(paths.appPublic, 'index.html'));
  }
});

const server = app.listen(PORT, HOST, (err) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`Dev server listening on port ${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Kill the existing process and try again.`);
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});

process.on('SIGTERM', () => { server.close(); process.exit(0); });
process.on('SIGINT', () => { server.close(); process.exit(0); });
