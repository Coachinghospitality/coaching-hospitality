# Coaching Hospitality

Coaching Hospitality is a practical staff training and development tracker for independent restaurants, cafés and hospitality teams.

## V1 features

- Guided workspace setup and team onboarding
- Add, edit and remove employee records
- Five training areas with custom topics
- Three-stage scoring: Not Started, Working On It and Mastered
- Optional Hospitality & Guest Experience and Kitchen & Cooking Skills pathways per employee
- Five behaviour ratings, coaching notes and an automatically calculated employee superpower
- Whole-team progress dashboard
- Excel-compatible CSV export
- Full JSON backup and restore
- Automatic browser storage between visits

## Data and privacy

V1 stores information in the browser on the device being used. It does not send employee records to an external database.

Because browser data belongs to a particular website address and browser profile, users should download a JSON backup regularly. To move between devices or from the local preview to the hosted app, download a backup from **Data & backup**, then restore it on the new device or address.

## Run locally

Prerequisites: Node.js 22.13 or later.

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in a browser.

## Validate a release

```bash
npm run build
```

The app is designed for online-first hosting. The hosting project is configured in `.openai/hosting.json`.

## Product status

V1 product development is complete. The slick public demo, sales-page copy, licensing terms and Gumroad/LinkedIn launch materials are separate launch-stage work.
