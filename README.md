# Routelane — Payment Orchestration Platform

A portfolio-grade, multi-merchant payment backend and fintech dashboard that routes, retries, protects, and observes transactions across payment gateways.

<img width="1917" height="813" alt="Screenshot 2026-12-16 055829" src="https://github.com/user-attachments/assets/2f662d47-3748-4a07-ba4f-dc4e8a117b58" />

<img width="1917" height="807" alt="image" src="https://github.com/user-attachments/assets/571f5f70-191d-477e-9723-c5422fb55bdc" />

<img width="1010" height="498" alt="image" src="https://github.com/user-attachments/assets/b0b17e4e-ba3b-4d89-ba54-b8b79c165894" />

## Why this project matters

This project models the kind of engineering tradeoffs that matter in real payment systems:

- choosing the best gateway dynamically
- preventing duplicate charges through idempotency
- retrying intelligently when a gateway fails
- measuring gateway quality over time
- protecting APIs with rate limiting
- exposing live operational analytics

For any recruiter or engineer in the fintech space, this demonstrates backend fundamentals, API design, data modeling, resilience thinking, observability, and product polish in one project.

## System Design

```text
             +----------------------+
             |   React Dashboard    |
             | Payment / Analytics  |
             +----------+-----------+
                        |
                        v
+--------+      +---------------+       +-------------------+
|  User  +----->| Express APIs  +------>|  Orchestrator     |
+--------+      | /api/pay      |       | smart routing     |
                | /transactions |       | retries           |
                | /gateways     |       | idempotency       |
                +-------+-------+       +---------+---------+
                        |                         |
                        |                         v
                        |             +-----------+-----------+
                        |             | Gateway Simulators    |
                        |             | GatewayA / B / C      |
                        |             +-----------+-----------+
                        |                         |
                        v                         v
                  +-----+-------------------------+-----+
                  |          MongoDB (Mongoose)         |
                  | Transactions | Gateway Metrics      |
                  +-------------------------------------+
```

## Features

- Smart gateway routing based on success rate first, then latency
- Retry and failover across multiple gateways
- Idempotent payment initiation using `transactionId`
- Gateway simulation with different reliability and latency profiles
- MongoDB persistence for transactions and gateway stats
- Request logging and in-memory observability endpoint
- Rate limiting for general APIs and stricter payment protection
- React dashboard for payments, transaction history, gateway health, and analytics
- Auto-refreshing charts for recruiter/demo-friendly visibility

## Tech Stack

### Backend

- Node.js `v22.14.0`
- Express `^5.2.1`
- Mongoose `^9.4.1`
- dotenv `^17.4.0`
- uuid `^13.0.0`
- express-rate-limit `^8.3.2`
- cors `^2.8.6`
- nodemon `^3.1.14`

### Frontend

- React `^19.2.4`
- React DOM `^19.2.4`
- Vite `^8.0.1`
- Recharts `^3.8.1`
- @vitejs/plugin-react `^6.0.1`

### Database

- MongoDB Local: `MongoDB Atlas (cloud) — add your MONGO_URI in .env file`

## Folder Structure

```text
routelane/
├── src/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   └── utils/
├── frontend/
│   └── src/
│       └── components/
├── server.js
├── README.md
└── SYSTEM_DESIGN.md
```

## How to Run Locally

### 1. Clone or open the project

```powershell
git clone https://github.com/Narayan03-t/routelane.git
cd routelane
```

### 2. Install backend dependencies

```powershell
npm install
```

### 3. Install frontend dependencies

```powershell
cd frontend
npm install
cd ..
```

### 4. Make sure MongoDB is running locally

The app expects:

```text
MongoDB Atlas (cloud) — add your MONGO_URI in .env file
```

### 5. Seed default gateways

```powershell
npm run seed
```

### 6. Start the backend

Development mode with auto-restart:

```powershell
npm run dev
```

Production-style mode:

```powershell
npm start
```

Backend runs at:

```text
http://localhost:3000
```

### 7. Start the frontend

In a second terminal:

```powershell
cd frontend
npm run dev
```

Frontend runs at the Vite URL shown in the terminal, usually:

```text
http://localhost:5173
```

## API Documentation

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/health` | Public | Health check endpoint (`{ "status": "ok" }`) |
| POST | `/api/auth/register` | Public | Register a merchant account, returns access JWT + `httpOnly` refresh cookie |
| POST | `/api/auth/login` | Public (5/min per IP+email) | Authenticate merchant, returns access JWT + `httpOnly` refresh cookie |
| POST | `/api/auth/refresh` | Refresh Cookie | Rotate refresh token and issue a new 15-min access JWT |
| POST | `/api/auth/logout` | Refresh Cookie | Revoke refresh token and clear auth cookie |
| POST | `/api/keys` | Bearer JWT | Create a `pk_test_...` / `pk_live_...` API key (secret shown once) |
| GET | `/api/keys` | Bearer JWT | List merchant API keys (prefix, mode, status, lastUsedAt) |
| POST | `/api/keys/:id/revoke` | Bearer JWT | Revoke an active API key |
| POST | `/api/keys/:id/rotate` | Bearer JWT | Revoke old key and issue a replacement key |
| POST | `/api/pay` | `X-API-Key` | Initiate a payment scoped to the key's merchant (10 req/min per API key) |
| GET | `/api/transaction/:transactionId` | Bearer JWT | Fetch one merchant-owned transaction by `transactionId` |
| GET | `/api/transactions/:id` | Bearer JWT | Fetch one merchant-owned transaction by `transactionId` or `_id` |
| GET | `/api/transactions` | Bearer JWT | Fetch recent transactions for the logged-in merchant |
| GET | `/api/gateways` | Bearer JWT | Fetch current gateway success and latency stats |
| GET | `/api/logs` | Bearer JWT | View recent in-memory request logs with masked client IPs |

## Example Payment Request

```json
{
  "amount": 2500,
  "method": "UPI",
  "transactionId": "demo-order-123"
}
```

## Example Payment Response

```json
{
  "transactionId": "demo-order-123",
  "status": "SUCCESS",
  "gateway": "GatewayC",
  "attempts": [
    {
      "gateway": "GatewayC",
      "status": "SUCCESS",
      "latency": 241,
      "timestamp": "2026-04-05T18:30:00.000Z"
    }
  ],
  "message": "Payment processed successfully."
}
```

## How Smart Routing Works

The orchestrator uses a simple but realistic scoring strategy:

1. Load all gateway records from MongoDB.
2. Sort gateways by `successRate` in descending order.
3. If two gateways have the same success rate, prefer the one with lower `avgLatency`.
4. Try up to 3 gateways in that order.
5. After each attempt:
   - update transaction attempt history
   - update gateway total attempts
   - update success count
   - recompute success rate
   - recompute average latency
6. Stop immediately when a payment succeeds.
7. Mark the transaction as `FAILED` if every gateway fails.

This means routing becomes smarter over time because the system learns from previous outcomes.

## Idempotency

Every payment request can include a `transactionId`.

- If the same `transactionId` is sent again after a successful payment, the orchestrator returns the existing success result.
- This prevents duplicate charging for the same payment attempt.

That matters in real systems because networks retry, users double-click buttons, and mobile apps can resend requests after flaky connectivity.

## Analytics Dashboard

The Routelane React frontend includes:

- **Overview**: KPI cards (total volume, success rate, avg latency, failed count), 24h success trend chart, and per-gateway comparison
- **Gateway Health**: live healthy/degraded/down status per gateway
- **Transactions**: searchable, filterable, paginated history with an attempt-trace side drawer
- **Simulator**: test payment initiation plus live Chaos controls to force gateway failure or latency spikes
- **API Keys & Auth**: merchant login/register, light/dark theme toggle, and one-click **Load demo data**

## Security, Authentication & Multi-Merchant Isolation

### Authentication Flow

```mermaid
sequenceDiagram
    participant C as Dashboard (React)
    participant API as Express API
    participant DB as MongoDB

    C->>API: POST /api/auth/login (email, password)
    API->>DB: Lookup Merchant + bcrypt.compare(cost 12)
    API->>DB: Store SHA-256(refreshToken) in RefreshToken
    API-->>C: 200 { accessToken (15m) } + Set-Cookie (httpOnly refreshToken)
    C->>API: GET /api/transactions (Authorization: Bearer accessToken)
    API-->>C: 200 [merchant-scoped transactions]
    Note over C,API: On 401 expiry, authFetch calls /api/auth/refresh
    C->>API: POST /api/auth/refresh (httpOnly cookie)
    API->>DB: Verify & revoke old token, store rotated token
    API-->>C: 200 { new accessToken } + rotated Set-Cookie
```

### Threat Model

| Threat | Mitigation |
|---|---|
| Credential stuffing / brute-force login | `loginLimiter` (5 req/min per IP+email), bcrypt cost 12, generic `"Invalid credentials."` response to block user enumeration |
| Stolen JWT via XSS | 15-minute short-lived access JWT kept in memory only; refresh token stored in `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookie |
| Refresh token replay | Refresh token rotation in MongoDB (`RefreshToken` SHA-256 hash); reuse of a revoked token invalidates all active sessions for that merchant |
| Database leak exposing API keys | API keys (`pk_test_<32 random bytes>`) are hashed with SHA-256; only `keyPrefix` + `keyHash` are persisted and compared with `crypto.timingSafeEqual` |
| Cross-tenant IDOR / data leakage | `Transaction` and `ApiKey` queries filter by `merchantId`; compound unique index `(merchantId, transactionId)` isolates idempotency per merchant |
| Abuse of `/api/pay` | Per-API-key rate limit (10 req/min), general IP limiter (500 req/15 min), `16kb` JSON body cap, strict `CORS_ORIGIN` allowlist, `helmet` headers |
| Sensitive data / stack trace leakage | Centralized error handler returns generic messages; `passwordHash` and `keyHash` excluded from JSON serialization; `/api/logs` and `AuditLog` mask client IPs (`a.b.x.x`) |

why the project is directly relevant to modern payment platforms

Modern payment platforms operate in the payment orchestration and checkout infrastructure space. This project maps directly to several important payment-system concerns:
- routing payments across multiple gateways
- using fallback logic when a gateway fails
- measuring gateway quality with success rate and latency
- preventing duplicate transactions with idempotency
- protecting payment APIs from abuse
- exposing operational data in a usable dashboard

Even though this is a simulated system, the engineering ideas are real. It shows understanding of how reliability, latency, data consistency, and observability affect payment platforms.

## Future Improvements

- circuit breaker logic for temporarily unhealthy gateways
- webhook notifications for payment state changes
- Redis-backed idempotency and caching
- persistent log storage
- authentication and admin roles
- multi-tenant merchant isolation
- containerized deployment with Docker
- test coverage with Jest and Supertest

## Demo Checklist for Recruiters

- Start backend and frontend
- Seed gateways
- Make a payment with no `transactionId`
- Make the same payment again with a custom `transactionId`
- Observe idempotency behavior
- Open transaction history
- Open gateway stats
- Open analytics dashboard and watch auto-refresh

## Author Note

This project was built to demonstrate backend system design thinking, resilient API behavior, and clear frontend presentation for payment orchestration workflows.
