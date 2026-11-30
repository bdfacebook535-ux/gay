# SHOKH — Full-Stack eCommerce Platform

Modern, responsive, full-stack eCommerce storefront and admin console optimized for Bangladesh (`BDT ৳`, local divisions/districts, bKash, Nagad, SSLCommerz, Card, and Cash on Delivery).

## Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js + Express (`server.ts`, `server/routes.ts`, `server/security.ts`)
- **Database**: Persistent SQLite relational schema (`server/db.ts` via built-in `node:sqlite`) stored at `./data/shokh.db`
- **SEO**: Dynamic `/sitemap.xml`, `/robots.txt`, Open Graph tags, and Schema.org JSON-LD

## Local Development & Production Build
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure any optional secrets (`ADMIN_PASSCODE`, `SESSION_SECRET`, `SSLCOMMERZ_*`, `BKASH_*`, `NAGAD_*`).
3. Start development server on port 3000:
   ```bash
   npm run dev
   ```
4. Build and run in production:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## First-Run Super Admin Setup
Visit `/admin`. When `ADMIN_PASSCODE` is unset and no administrator exists yet, the inline **Claim Super Admin Access** form lets you register the first Super Admin account securely and locks itself afterward.
