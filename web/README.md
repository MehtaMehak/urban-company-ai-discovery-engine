# Urban Company AI Discovery Engine — Web

Step 1 production foundation for the Urban Company AI Discovery Engine research
dashboard.

## Scope completed in Step 1

- React + Vite + TypeScript application.
- Responsive research-dashboard shell with sidebar navigation.
- Six routes: Dashboard, Feedback Explorer, AI Analysis, Golden Set,
  Opportunity Investigation, Research Methodology.
- Live Dashboard backed by generated JSON from the raw CSV.
- Read-only Python data build with validation and public-text sanitising.
- Research Sources and workflow map on the Methodology page, with confirmed
  items separated from items that still need verification.
- Placeholder pages for the analysis work that has not been approved or
  imported yet.

No n8n workflow, Google Sheet, collector script or source CSV was modified.
Nothing has been deployed.

## Source data

The read-only source is:

```text
../google_play_reviews.csv
```

Expected contract:

- 5,015 data rows
- 7 columns
- unique `review_id` values
- columns: `review_id`, `review_text`, `rating`, `date`, `app_version`,
  `source`, `helpful_votes`

## Commands

Run from the `web/` folder:

```bat
npm install
npm run data
npm run dev
npm run build
npm run preview
```

Or run the data build and production build together:

```bat
npm run build:full
```

`npm run data` writes only to `public/data/`:

- `dashboard.json`
- `reviews.json`
- `meta.json`

`npm run data:check` validates the CSV without writing files.

## Privacy

Generated review text is sanitised for URLs, email addresses, social handles,
phone-like sequences and long numeric strings. Automated redaction is not a
substitute for manual review before full review text is published.

The website contains no API keys, credentials, or private customer records.
Only public Google Play review text is represented.

## Deployment

Not deployed. For a future static deployment, the build output is `dist/`.
`public/_redirects` is included for SPA routing on Netlify.
