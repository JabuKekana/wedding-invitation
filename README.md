# Sibusiso & Zinhle Wedding Invitation

Vite + React frontend with a Cloudflare Worker and D1 database for RSVPs, well wishes, the editable order of the day, and the password-protected admin dashboard.

## Local development

### 1. Start the API

```sh
cd worker
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Replace the example values in `worker/.dev.vars` before signing into the admin page.

### 2. Start the frontend

In another terminal:

```sh
npm install
npm run dev
```

Open the invitation at `http://localhost:5173` and the admin dashboard at `http://localhost:5173/admin`. Vite proxies `/api` to the local Worker on port 8787.

## Production

1. Apply the D1 migrations with `npm run db:migrate:remote` from `worker/`.
2. Configure Worker secrets with `npx wrangler secret put ADMIN_PASSWORD` and `npx wrangler secret put ADMIN_SESSION_SECRET`.
3. Set `ALLOWED_ORIGIN` to the deployed frontend origin.
4. Deploy the Worker with `npm run deploy`.
5. Set frontend `VITE_API_URL` to the deployed Worker URL, then build and deploy the frontend.

Do not commit `.dev.vars` or production credentials.
