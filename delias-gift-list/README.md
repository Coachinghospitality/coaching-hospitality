# Delia’s baby shower gift list

A standalone registry for the shower, separate from the training tracker. Each notebook line is one reservable gift. Change the names and optional HTTPS picture and shop URLs in `gifts.json`. Keep the IDs stable so edits preserve existing reservations.

With Node.js 24, run these commands from this folder:

```sh
node --test registry.test.mjs
node local.mjs
```

Open http://localhost:4173. The local server uses a SQLite file. Each guest browser keeps a random key to view or release its own choices. The database enforces one reservation per gift. Guests currently viewing the list see updates within about four seconds.

For Sites hosting, build with `node build.mjs`. Deploy the worker with a D1 binding named `DB` and the migration in `drizzle/`. Local and hosted databases are separate.
