# Hermes

**Hermes** is a local-first, Cloud Run–ready ERP and operational governance platform built on **Minimum Context Signals (MCS)** to turn Finance, CRM, Purchasing, People, Fiscal, and Logistics workflows into fast, auditable decisions.

## Support

[![Buy me a pizza](https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20pizza&emoji=%F0%9F%8D%95&slug=augsmachado&button_colour=FFDD00&font_colour=000000&font_family=Cookie&outline_colour=000000&coffee_colour=ffffff)](https://www.buymeacoffee.com/augsmachado)

---

## Core Modules

- **Finance & Cash Flow:** Accounts, credit cards, transactions, DRE categorization, cost centers, budgets, monthly closing, OFX import & rule-based bank reconciliation, boleto/DDA tracking, and accountant export packages.
- **Commercial & Contracts:** Stage-based CRM funnel (Lead → Contact Attempts → Diagnostic → Proposal → Negotiation → Won/Future), immutable owner & HR-linked commission tracking, automatic contract generation, and read-only cancellation audit trails.
- **Purchasing & Catalog:** Staged procurement flow (`INT` / `INS` / `EME` requisitions, quotations with comparative links, exclusive item-level approval, tracking codes, item receiving check with divergence adjustments, chronological PDF history) plus rate-limited Mercado Livre lookup.
- **Logistics & Fleet:** Vehicle registry, preventive/corrective maintenance plans, route tracking, fuel logs, traffic fines, and a **no-login Driver Checklist Portal** (`?portal=motorista`) with 1x/day-per-vehicle guard and automatic maintenance triggers.
- **Operations & Customer Success:** Work orders, field visits, customer map (Leaflet), onboarding, support tickets with SLA tracking, NPS surveys, and internal knowledge base.
- **People & Payroll:** Employee registry, leave management, payroll closing, career tracks, 1:1s, certifications, and salary adjustments.
- **Fiscal & Business Documents:** Tax obligations, fiscal invoices, compliance documents, and pre-filled RBAC-scoped document templates & issuance.
- **360° Health & Metrics:** Domain-specific metrics hubs and a consolidated Company Health 360° score.
- **Governance:** Role-based access policies (RBAC), inactivity auto-logout, encrypted backups, and chronological audit logs.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6 (`vite-plugin-pwa`), Tailwind CSS v4, Recharts, Leaflet
- **Local-First Storage:** Dexie (IndexedDB) with automatic schema migrations and demo seeding
- **Backend (Optional Sync & Auth):** Node.js 22, Fastify 5, `@fastify/cookie`, `@fastify/static`, PostgreSQL (`pg`)
- **Testing:** Vitest (`npm test`)

---

## Getting Started

1. **Install dependencies:**

   ```bash
   make install
   ```

2. **Configure environment variables (optional for local dev):**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` if you want to configure Google OAuth2, `ALLOWED_EMAILS`, `ALLOW_DEV_LOGIN`, or Mercado Livre credentials.

3. **Run in development mode (Fastify + Vite):**

   ```bash
   make dev
   ```

   Or open directly in your browser:

   ```bash
   make chrome
   ```

4. **Run typecheck, tests, and production build:**

   ```bash
   make check
   ```

5. **Run production server locally:**

   ```bash
   make prod
   ```

---

## Cloud Run Deployment (Least-Privilege IAM)

The [Makefile](Makefile) includes targets for deploying both a **public stateless demo** (`hermes-demo`) and **production** (`hermes`) with dedicated least-privilege Service Accounts:

1. **Create dedicated Service Accounts** (`hermes-demo-sa` with `roles/logging.logWriter` only; `hermes-prod-sa` with `roles/cloudsql.client` and `roles/secretmanager.secretAccessor`):

   ```bash
   make setup-service-accounts
   ```

2. **Deploy the Public Demo** (auto-generates `SESSION_SECRET`, runs local-first in the visitor's browser, capped at `--max-instances 3`):

   ```bash
   make deploy-cloudrun-demo
   ```

3. **Deploy Production:**

   ```bash
   make deploy-cloudrun
   ```

---

## Security & Rate Limiting

- **Auth endpoints (`/api/auth/*`):** Sliding-window rate limit of 25 requests/minute per IP (`429` + `Retry-After`).
- **Mercado Livre proxy (`/api/mercadolivre/*`):** Configurable internal rate limit (`ML_RATE_LIMIT_PER_MIN`, default `15`/min per user or IP) backed by a 10-minute in-memory TTL cache.
- **Sessions:** HMAC-signed HTTP cookies using `SESSION_SECRET`.

---

## License

Licensed under the terms in [LICENSE](LICENSE) (Data S2).
