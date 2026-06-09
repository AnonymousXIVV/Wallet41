---
name: API response shapes
description: Actual response shapes for key Chain-IQ endpoints, discovered via live testing. Use before writing test assertions or frontend code.
---

## KYC
- `POST /api/admin/users/{id}/kyc` — **multipart file upload** (field names: id_front, id_back, selfie, poa). Returns `{ uploaded: [{id, kind, uploaded_at}], kyc_status: "Under Review" }`.
- `GET  /api/admin/users/{id}/kyc` — Returns `{ user: {id, name, email, kyc_status}, documents: [...] }`.
- `POST /api/admin/users/{id}/kyc/approve` — Returns `{ user: { id, name, email, kyc_status: "Approved", ... } }`. Status is nested under `user`, not at top level.
- `POST /api/admin/users/{id}/kyc/reject`  — Returns `{ user: { ..., kyc_status: "Failed" } }`. Rejection sets kyc_status to "Failed" (not "Rejected").
- `GET  /api/client/kyc`  — Returns `{ kyc_status: "...", documents: [...] }`. Status IS at the top level here.
- `POST /api/client/kyc`  — Also multipart; returns similar shape to admin submit.

## Client /me
- `GET /api/client/me` — Returns `{ user: { id, name, email, kyc_status, ... }, balances: { fiat_minor, btc_sat, ... } }`. Note: `kyc_status` is nested under `user`, not at top level.

## Deposit Requests
- `GET  /api/admin/deposit-requests` — Returns `{ deposit_requests: [...], total, limit, offset }`. No `user_id` query filter on this route; it's a global list.
- `POST /api/admin/deposit-requests/{id}/approve` — Returns `{ ok: true, tx_id: "...", balances: { fiat_minor, ... } }`. No `request.status` field — check `ok: true` instead.
- `POST /api/admin/deposit-requests/{id}/reject`  — Returns `{ ok: true }`.
- `GET  /api/client/deposit-requests` — Returns `{ deposit_requests: [...] }` (key is `deposit_requests`, not `requests`).

## Withdrawals
- `POST /api/client/withdrawals` — Body requires `asset`, `amount_minor` (integer, minor units), `destination` (not `address`), optional `network`/`note`. **KYC-gated**: requires `kyc_status = "Approved"` on the user row.
- Withdrawal hold: immediately debits the balance column (Pending tx). Balance check after creation reflects the held amount.

## Balance Inject (Admin)
- `POST /api/admin/users/{id}/balances` — Returns `{ balances: { fiat_minor, btc_sat, eth_wei_e9, usdt_minor, card_minor, updated_at }, transaction: { id, type, asset, amount_minor, ... } }`.

## Crypto Addresses (Client)
- `GET /api/client/crypto/addresses?asset=XXX` — Returns `{ provisioned: bool, networks: [{ network, addresses: [...] }] }`. Falls back global→client scope. If both scoped entries are Deprecated, returns `{ provisioned: false }`.

**Why:** Spent significant time debugging test failures due to mismatched field names. These shapes are not derivable without reading every route file.
