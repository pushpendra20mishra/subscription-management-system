# Subscription Management System

A simplified subscription billing system with a mock payment gateway. Users can view plans, subscribe, change plans, cancel, and review invoices. Recurring billing is simulated through the API and UI.

This repository currently contains the project structure. Application code is added phase by phase.

## Features

- Subscription plans: Basic, Pro, and Enterprise
- Monthly and yearly billing
- Mock checkout with card details
- Upgrade and downgrade with proration
- Cancel immediately or at period end
- Billing cycle simulation
- Failed payments, retries, and past-due handling
- Invoice history

## Tech Stack

- Backend: Node.js, TypeScript, Express
- Database: PostgreSQL
- Frontend: React, Vite
- Tests: Vitest

## Project Structure

```text
backend/
  src/
    db/
    domain/
    gateway/
    modules/
      plans/
      subscriptions/
      billing/
      invoices/
      simulation/
  tests/
frontend/
  src/
```

## Getting Started

### Prerequisites

- Node.js 22+
- PostgreSQL 16

### Setup

```bash
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

### Useful Scripts

```bash
npm run dev
npm test
npm run build
```

## API

API documentation will be added as the backend endpoints are implemented.

## Assumptions

- A single hardcoded demo user is used. Authentication is out of scope.
- Payments go through a mock gateway. No real payment provider is integrated.
- Money is stored in cents.

## Out of Scope

- Real payment providers
- Authentication
- Email or SMS notifications
- Coupons, taxes, and multi-currency

## License

This project is for the machine-test assignment.
