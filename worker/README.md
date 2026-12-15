# Wedding API

Cloudflare Worker API backed by D1. It stores RSVPs, well wishes and the editable order of the day.

## Local setup

1. Run `npm install` in this directory.
2. Copy `.dev.vars.example` to `.dev.vars` and replace both admin values.
3. Run `npm run db:migrate:local`.
4. Run `npm run dev` while the Vite app runs on port 5173.

Vite proxies `/api` to the local Worker on port 8787.

## Production setup

Before deploying, configure the protected values without committing them:

```sh
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put ADMIN_SESSION_SECRET
```

Set `ALLOWED_ORIGIN` to the deployed frontend origin, apply the remote migrations with `npm run db:migrate:remote`, and deploy with `npm run deploy`.
