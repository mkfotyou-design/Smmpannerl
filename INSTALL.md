# VerdantSMM — Installation & Deployment Guide

## 1. Architecture Overview
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (`src/`)
- **Backend**: Node.js + Express (`server.ts`, `src/routes/`, `src/services/`)
- **Database**: PostgreSQL with Drizzle ORM (`src/db/schema.ts`)
- **Authentication**: Firebase Auth (Google Sign-In) + Native Scrypt Password Auth & Bearer Sessions

## 2. Environment Configuration
Configure the following environment variables (in `.env` or your hosting control panel):
- `SQL_HOST` — PostgreSQL host or Cloud SQL Unix socket path
- `SQL_USER` — PostgreSQL read/write user
- `SQL_PASSWORD` — PostgreSQL user password
- `SQL_DB_NAME` — Database name
- `SQL_ADMIN_USER` — Admin migration user (for `drizzle-kit push`)
- `SQL_ADMIN_PASSWORD` — Admin migration password
- `PORT` — HTTP server port (defaults to `3000`)

## 3. Database Installation
1. Push schema with Drizzle Kit:
   `npx drizzle-kit push --config=src/db/drizzle.config.ts --force`
2. Or import `database/schema.sql` directly into PostgreSQL:
   `psql -h <host> -U <user> -d <db> -f database/schema.sql`
3. Initial categories, services, payment gateways, currencies, languages, themes, FAQs, blog posts, and legal pages are automatically seeded on first request.

## 4. Production Build & Hosting (Cloud Run / VPS / cPanel Node.js Selector)
1. Install dependencies: `npm install`
2. Build client bundle: `npm run build`
3. Start production server: `NODE_ENV=production npm start` (runs `tsx server.ts` on port `3000`)
4. On cPanel hosting with **Setup Node.js App**:
   - Set Node.js version to 20+
   - Set Application Startup File to `server.ts` (or use `npm start`)
   - Configure PostgreSQL database credentials in Environment Variables
   - Point your domain reverse proxy to the Node.js application port.
