# Home Energy Scout

## Heating Optimiser

The electric heater page is generated in place. Edit `scripts/generate-traffic-pages.mjs` and `scripts/lib/heater-form.mjs` for the page, `assets/js/energy.js` for the shared arithmetic, and `assets/js/heating.js` and `assets/css/heating.css` for the interaction and styles. Only the heater page loads these additional browser assets. Keep the generated HTML and fingerprinted copies with the authored changes.

Run `node scripts/build.mjs`, `node --test tests/*.test.mjs`, `node scripts/check-idempotence.mjs`, `node tests/browser-smoke.mjs` and `node tests/heating-browser.mjs`. For local review use `node scripts/dev-server.mjs 8087` and [open the calculator](http://127.0.0.1:8087/running-costs/electric-heater-running-cost/). The [rate runbook](docs/RATE_UPDATE_RUNBOOK.md) covers future periods and the [event guide](docs/EVENT_TRACKING.md) explains why measurement is disabled on the heater page.

## Growth maintenance workflow (1 November 2026)

The growth branch preserves the static site and existing URLs. Tariff facts live in `data/energy-rates.json`; calculator rates and generated examples are derived from it. The older Batch 15 notes below are historical context.

Run `node --test tests/*.test.mjs`, `node scripts/build.mjs` and `node scripts/check-idempotence.mjs`. The build regenerates the ten existing template pages before syncing other static examples, metadata and sitemap; edit their templates/data rather than only their HTML. It fails on expired rates or a missed source review. It does not publish.

See [rate update and review runbook](docs/RATE_UPDATE_RUNBOOK.md), [baseline](docs/GROWTH_BASELINE_2026-11-01.md), [change report](docs/HES_GROWTH_CHANGELOG.md), [event schema](docs/EVENT_TRACKING.md) and [90-day backlog](docs/GROWTH_EXPERIMENT_BACKLOG.md). Optional Playwright browser tests use a development dependency only; see the runbook for setup.

Home Energy Scout is a UK-first static utility site focused on household energy running costs, savings, room sizing and practical comparison decisions.

## Project status
This repository is the **Batch 15 launch-readiness refinement build**. The initial 10-batch build is complete, and this second cycle focuses on improving the existing site without adding new content.

## Current live scope
- homepage with direct routes into the strongest live tools and sections
- live hubs for:
  - `/running-costs/`
  - `/savings/`
  - `/sizing/`
  - `/compare/`
  - `/guides/`
- trust and legal pages:
  - `/about/`
  - `/methodology/`
  - `/contact/`
  - `/privacy/`
  - `/terms/`
- 6 core calculators across running costs, savings, sizing and comparison
- 24+ supporting pages across:
  - dedicated appliance running costs
  - indoor drying decisions
  - insulation and controls savings
  - appliance replacement logic
  - heater sizing and heating comparisons
  - practical decision guides

## Shared implementation
- `assets/css/styles.css` contains the shared design system and layout rules
- `assets/js/site.js` handles header/footer rendering, breadcrumbs, metadata, schema injection and interaction tracking hooks
- all pages use directory-style routes with `index.html` for simple static hosting
- the structure is clean enough to keep as plain static HTML or migrate into a generator later without rebuilding the information architecture

## Final launch notes
- user-facing pages avoid batch language and are written as live utility pages
- calculators are built on shared logic rather than one-off page scripts
- section hubs are designed to route users into the next practical step, not strand them at one answer
- layout patterns keep room for future display ad placement without breaking the main answer flow

## Local use
Serve the project through a local static server so clean directory URLs work as intended.
Use `node scripts/scaffold-page.mjs --template=support --path=/guides/example-page/ --title="Example page | Home Energy Scout" --description="Short description" --navKey=guides --parentLabel=Guides --parentPath=/guides/` when you need a new page scaffold that already follows the shared shell and launch pipeline.
Run `node scripts/prepare-static-launch.mjs` after any structural page, metadata or shared shell edit so the prerendered meta, schema, header, breadcrumbs and footer stay in sync.
Run `node scripts/build-sitemap.mjs` after adding or removing pages so `sitemap.xml` stays in sync automatically.
Run `node scripts/validate-site.mjs` before first deploy to check metadata, prerendered launch blocks, anchors, sitemap coverage and launch-placeholder drift.

## Handoff files worth reading first
- `FINAL-HANDOFF.md`
- `DEPLOYMENT.md`
- `architecture.md`
- `content-model.md`
- `methodology-notes.md`
- `batch-progress.md`

## Build rule preserved in the handoff
Every batch in the build reviewed existing files first, improved earlier work, then added new work. That history is preserved in `batch-progress.md` so later Codex work can see how the current structure evolved.


## Batch 15 refinement notes
- this pass focused on copy editing, FAQ tightening, wording consistency, and cleaner next-step phrasing across the strongest entry pages
- no new pages were added; the goal was to make the existing site feel more edited and closer to first-deploy quality
- a dedicated Codex handoff prompt is included in `CODEX-DEPLOY-PROMPT.md`
