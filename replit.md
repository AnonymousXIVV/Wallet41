# Chain-IQ Frontend

Chain-IQ is a web-based platform for cryptocurrency management, offering a user-facing wallet/dashboard and a multi-layered administrative CRM.

## Run & Operate

- **Run development server:** `npm start` (React dev server on port 5000)
- **Run backend API:** `php api/migrate.php && php -S 0.0.0.0:8000 -t api/public` (PHP dev server on port 8000)
- **Build for production:** `npm build`
- **Required Env Vars:** _Populate as you build_

## Stack

- **Framework:** React 19 (Create React App), React Router v7
- **Styling:** Tailwind CSS v3, custom CSS modules
- **State Management:** React Context API (DataContext, NotificationContext)
- **Icons:** FontAwesome v6
- **ORM:** PDO (PHP backend, SQLite)
- **Validation:** Server-side (PHP), client-side (React forms)
- **Build Tool:** Create React App
- **Package Manager:** npm

## Where things live

- **User-facing application:** `src/user/`
- **Admin CRM application:** `src/admin-app/`
- **API Backend (PHP):** `api/`
    - **Entry point:** `api/public/index.php`
    - **Database schema:** `api/migrations/0001_init.sql` (and subsequent migrations)
    - **JWT handling:** `api/src/Jwt.php`
    - **Password hashing:** `api/src/Password.php`
    - **Audit logging:** `api/src/AuditLog.php`
- **Shared API client logic:** `src/api.js` (user), `src/admin-app/adminApi.js` (admin)
- **Platform-wide default settings:** `src/platformDefaults.js`
- **Frontend Routing:** `src/App.js` (root), `src/user/`, `src/admin-app/`
- **User-specific CSS:** `src/user/App.css`
- **Admin-specific CSS:** `src/admin-app/admin.css`

## Architecture decisions

- **Separate User and Admin Bundles:** User and admin applications are entirely separate React bundles, lazy-loaded to prevent CSS and component conflicts and minimize initial load times.
- **Backend-Driven Configuration:** All platform settings (branding, fees, themes) are persisted in the database and fetched from the backend, eliminating client-side localStorage reliance for critical configuration.
- **Unified People Table:** Leads and users are stored in the same `users` table, simplifying data models and enabling seamless transitions from prospect to customer.
- **Server-Side Auth Token Revocation:** Password changes, account blocks, and "logout everywhere" actions instantly invalidate all outstanding JWTs server-side by bumping a `token_version` claim.
- **Role-Based Data Siloing:** Backend API endpoints for admin data (e.g., leads, staff, transactions) are strictly siloed based on the logged-in admin's role and office/team assignment, enforced by `Lib/LeadSilo.php` and `UserAcl`.

## Product

- **User Wallet & Dashboard:** Manage crypto assets, view transaction history, apply for virtual/physical cards, and manage account preferences.
- **Admin CRM (Super Admin Panel):** Comprehensive management of leads, agents, team leaders, office managers, audit logs, and performance tracking.
- **Secure Authentication:** JWT-based authentication with optional cookie/CSRF, Argon2id password hashing, rate limiting, and password reset/email verification flows.
- **KYC Management:** Client-side KYC document upload and status tracking, with admin-side review and approval/rejection workflows.
- **Card Management:** User-initiated card freeze/block, admin-initiated card issuance, upgrades, revocation, and detailed card audit trails.
- **Messaging System:** Client-to-agent messaging with unread counts and read receipts.
- **Withdrawal & Trade Flows:** KYC-gated cryptocurrency withdrawals with hold mechanisms, and cross-asset trading with real-time pricing.
- **Platform Customization:** Super Admins can customize platform branding, fees, and themes via a dedicated settings panel with live preview and audit history.
- **Audit Logging:** Comprehensive audit trail for all sensitive client and admin actions, with tamper-detection mechanisms.

## User preferences

- _Populate as you build_

## Gotchas

- **Admin Lead Impersonation:** The "login as lead" functionality on the admin side relies on `sessionStorage['chainiq_impersonate_lead']` for demo data if no admin token is present.
- **API Proxy:** The development environment uses a proxy in `package.json` to forward `/api/*` requests to the PHP backend. This is crucial for local development setup.
- **Card Display Numbers:** Sensitive card details (PAN, CVV, expiry) are never persisted directly; the UI synthesizes deterministic display numbers from the real card ID for PCI compliance.

## Pointers

- **React Documentation:** [https://react.dev/](https://react.dev/)
- **Tailwind CSS Documentation:** [https://tailwindcss.com/docs](https://tailwindcss.com/docs)
- **PHP Documentation:** [https://www.php.net/docs.php](https://www.php.net/docs.php)
- **SQLite Documentation:** [https://www.sqlite.org/docs.html](https://www.sqlite.org/docs.html)
- **Project Architecture (Backend):** `ARCHITECTURE.md`
- **PHP Backend Layout:** `api/` directory structure within this `replit.md`