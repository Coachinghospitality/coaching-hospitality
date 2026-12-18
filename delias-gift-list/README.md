# Delia’s baby shower gift list

A standalone registry for the shower, separate from the training tracker. Each notebook line is one reservable gift. Change the names and optional HTTPS picture and shop URLs in `gifts.json`. Keep the IDs stable so edits preserve existing reservations.

With Node.js 24, run these commands from this folder:

```sh
node --test registry.test.mjs
node local.mjs
```

Open http://localhost:4173. The local server uses a SQLite file. Each guest browser keeps a random key to view or release its own choices. The database enforces one reservation per gift. Guests currently viewing the list see updates within about four seconds.

For Sites hosting, build with `node build.mjs`. Deploy the worker with a D1 binding named `DB` and the migration in `drizzle/`. Local and hosted databases are separate.

## Cloudflare Workers hosting

Use the Workers Free plan and the included workers.dev address. From this directory, build with `node build.mjs`. The Worker configuration binds D1 as `DB`. For the first deployment, provision the named database, then apply the SQL migrations to it before sharing the URL. For an existing D1 database, set its actual database ID in the binding. From an authenticated Wrangler session run `npx wrangler d1 migrations apply delias-shower-gifts --remote` and `npx wrangler deploy`. For Git integration, use `delias-gift-list` as the root directory.

In the Cloudflare dashboard, open the gift registry’s D1 database and its Console. Run `SELECT buyer, gift FROM organiser_gifts ORDER BY buyer, gift;` to see confirmed choices. The guest site has no endpoint for this report. Names are recorded when guests lock in.
