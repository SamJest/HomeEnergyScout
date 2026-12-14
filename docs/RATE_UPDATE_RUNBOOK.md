# Rate updates and reviewable releases

## Rates checked 14 December 2026

The [Ofgem unit rate table](https://www.ofgem.gov.uk/your-energy-supply/your-energy-bill/energy-price-cap-unit-rates-and-standing-charges) and both quarterly notices agree on these GB Direct Debit averages. The examples use a single rate. Gas includes 5% VAT and electricity is zero-rated for both periods.

| Period | Electricity p/kWh | Electricity p/day | Gas p/kWh | Gas p/day |
| --- | ---: | ---: | ---: | ---: |
| [1 October to 31 December 2026](https://www.ofgem.gov.uk/news/changes-energy-price-cap-between-1-october-and-31-december-2026) | 26.32 | 54.83 | 7.97 | 29.68 |
| [1 January to 31 March 2027](https://www.ofgem.gov.uk/news/changes-energy-price-cap-between-1-january-and-31-march-2027) | 32.69 | 54.77 | 10.96 | 29.65 |

November's review is complete. **Rebuild on or after 1 January** to refresh all static examples and other calculators, then review the generated diff before releasing it. No job publishes these changes automatically. Review the next announcement by **23 February 2027**. A missed review blocks new builds the following day. Keep these checks separate from the inclusive start and end dates.

The heater page can select an already verified successor from its embedded data on the London date even on a cached page. It labels older tables as historical and requests a bill rate when no verified period applies. Other cached calculators request a bill rate if their embedded benchmark is out of date. Rates from a user's bill take priority. Fixed, multi-rate, regional and Northern Ireland tariffs can differ.

1. Open current official sources and record payment method, territory, validity, standing charges and fuel-specific tax treatment. If new evidence conflicts with this file, prefer the authority and log the discrepancy.
2. In `data/energy-rates.json` add verified successors to `upcoming` in date order. Keep `currentPeriod` until the successor takes effect. At the next refresh, move expired records to `history` and promote the effective record. Keep the historical regression fixtures in sync. Preserve source URLs, checkedOn, reviewDue and the caveats. A source check is not automatically a substantive page change.
3. Calculator tariff values are derived in `readContentData()`. Do not add repeated tariff numbers back to calculator-defaults.json. Keep only usage defaults there. The `{{periodId}}` token in page dataSources follows the selected period. Use `{{rate}}` and `{{cost:watts:hours:days}}` in data/pages.json for shared-rate amounts; raw calculation precedes currency formatting.
4. Change body template logic in `scripts/generate-traffic-pages.mjs`, not only generated HTML. It regenerates exactly the ten pages with template fields in data/pages.json. The ten current routes already existed before this work. Custom tariff inputs stay authoritative at runtime; no tariff fetch is required.
5. Update reviewedDate and lastSubstantiveUpdate only for pages whose facts, formulas or explanatory content meaningfully changed. Keep old dates on untouched pages. The build must not invent dates from the clock.
6. Run the checks below. Review a second build and inspect the full source and generated diff. Capture browser results at 320, 390, 768 and 1280px. Treat a failing accuracy test as a release blocker.
7. Request owner review of the branch/diff, including comparison assumptions and event mapping. Merge/publish only after approval. Preserve current host configuration until the provider is confirmed. For a preview, serve the checkout locally; no deployment happens here.

```text
node --test tests/*.test.mjs
node scripts/build.mjs
node scripts/check-idempotence.mjs
node tests/browser-smoke.mjs
node tests/heating-browser.mjs
node scripts/dev-server.mjs 8087
```

The build runs traffic generation → shared static data/examples → static shell/schema → sitemap → validator → rendered-rate/SEO audit. Source, test and dependency directories are excluded from page walks. audit-site emits a machine-readable priority report and fails on stale embedded/body rates, invalid dates, canonical conflicts, duplicate metadata and wrong formula-derived table cells. validate-site additionally checks static metadata/shell, assets, internal links and hash targets. The audit targets known tariff markers and generated tables; it is not a general semantic proof of arbitrary future prose.

Review corrections, 2 November 2026: static preparation emits content-fingerprinted copies of authored `assets/js/site.js` and `assets/css/styles.css`, then rewrites every page to those immutable URLs. Edit the authored files and run the build; commit the generated copies and HTML together. Fingerprints use canonical LF bytes for deterministic Windows/Linux output. Keep previously published fingerprint copies available for cached HTML; remove old copies only through a separate retention review. The audit rejects missing/stale copies or references; idempotence includes generated assets as well as HTML/sitemap. Host/cache settings remain unchanged.

VAT descriptions in both generators now derive from `electricityVat` / `gasVat`. A nonzero percentage requires an explicit `included` boolean; malformed records fail the build. Store the retail rates appropriate to the stated tax treatment and verify them against the official source. Update any period-specific free-text notes when changing period; those remain dated editorial records.

Optional development-only browser testing: `npm install --ignore-scripts --no-package-lock`, `npx playwright install chromium`, then run both browser tests above. No browser dependency ships to visitors. PLAYWRIGHT_MODULE can point at an existing Playwright index.mjs; BROWSER_PATH can select an installed Chromium/Edge binary. CI also installs browser OS dependencies. CI is pull-request/manual/weekly validation only, with no deployment job; it has not been run on GitHub in this task.

Rollback after an approved release: revert the relevant growth commit(s) through review or redeploy the previous known-good static artifact. Do not reset over another person's changes. A full rollback to the original main also restores expired Q2 tariffs, so use a targeted rollback that retains verified rate corrections whenever possible.
