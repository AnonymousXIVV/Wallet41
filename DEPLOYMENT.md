# Hostinger shared hosting deployment

## Layout

1. Run `npm run build` locally (or on CI).
2. Upload `build/` contents to `public_html/` (site root).
3. Upload the `api/` folder **outside** or beside `public_html`, with only `api/public/` web-accessible:
   - Option A: `public_html/api/` → copy `api/public/index.php` and route `/api/*` via root `.htaccess` (included in `public/.htaccess`).
   - Option B: subdomain `api.yourdomain.com` → document root = `api/public/`.
4. Ensure `api/storage/` is **writable** (SQLite DB, cache, uploads, JWT secret).
5. Run migrations once: `php api/migrate.php` (SSH or Hostinger cron).

## Environment

- PHP 8.1+ with `curl`, `pdo_sqlite`, `json`.
- No Node.js required in production.
- CRA dev proxy (`package.json` `"proxy"`) is development-only.

## Permissions

```bash
chmod 775 api/storage api/storage/cache api/storage/uploads
```

## Frontend routes

`/dashboard/*` and `/admin/*` require SPA fallback — `public/.htaccess` is copied into `build/` on `npm run build`.

## Market data

Outbound HTTPS to CryptoCompare, CoinGecko, and Yahoo Finance must be allowed from the server.
