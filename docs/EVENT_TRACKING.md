# Privacy-aware event hooks

## Electric heater page

Measurement is disabled by default. This site has no verified consent provider or collector. The heater page's queue and data layer only receive events when `window.homeEnergyScout.analyticsConsent` is explicitly true. No production code grants this. The browser tests simulate grant and withdrawal. Consent would need to be supplied and maintained by an approved integration before measurement. A withdrawal blocks subsequent pushes, including old calculator aliases. Data collected before a grant is never replayed.

| Event | Trigger |
| --- | --- |
| `optimiser_view` | First visible intersection of the comparison disclosure while enabled |
| `optimiser_start` | First valid optimiser interaction per page, including an explicit valid submission |
| `optimiser_complete` | Valid option requested, including keeping the current setup and personal warmth |
| `scenario_compare` | A room comparison, whether or not the user confirmed similar comfort |
| `validation_error` | First submitted error per form per page |
| `result_print` | Print button pressed. This does not show whether printing finished |
| `related_click` | Existing internal next-step links, using the same context rules as other calculators |

Completions and comparisons are deduplicated in memory for identical inputs on the loaded page. No household number, input string or deduplication key goes into a payload. The only scenario contexts are `keep`, `shorter`, `cycling`, `rated`, `measured` and `personal`. The two completion counters overlap. Count them separately and report only eligible exposures in the denominator. These are event counts, not unique people. No affiliate or sales tracking is installed.

## Shared site hooks

The existing in-memory `window.dataLayer` remains the integration point. No tracking library, cookie, identifier, persistent storage, network collector, advertising or commercial link was added. Existing production analytics, if configured by the owner, must be mapped to these events with the applicable privacy/consent settings before measurement. Production ingestion has not been verified.

| Event | Meaning | Safe dimensions |
| --- | --- | --- |
| calculator_view | First time each form intersects the viewport; initialisation fallback if IntersectionObserver unavailable | page, tool |
| calculate_submit | Explicit calculation submission, including invalid submissions | page, tool |
| result_view | A successful explicit submission, not initial, preset, reset or debounced rerenders | page, tool, origin |
| validation_error | Invalid explicit submission | page, tool, origin, errorCount |
| unit_rate_override | Tariff field change committed by the user, not each keystroke | page, tool |
| related_click | Tracked same-origin link, including dynamically rendered result links | page, target pathname, context |
| outbound_click | HTTP(S) external link | page, destination hostname, context |

Legacy `calculator_submit`, `calculator_result_view`, `calculator_validation_error`, `internal_link_click` events are preserved; new names above are aliases in dataLayer. Configure a report to use **one** naming family so it does not double-count. The legacy queue holds the original event only. Existing calculator_input_change, faq_toggle and ad_slot_view hook names remain; the global allowlist deliberately drops raw estimates, room dimensions, tariffs, selected duty, free text, link labels/headings, query strings and user identifiers. No monetary result should be sent to analytics. Consumers depending on old estimate dimensions must update their mappings.

Review correction, 2 November 2026: all new calculator events use the form's `data-calculator` key for `tool` (for example `heater`). Legacy successful-result events retain their historical identifiers (for example `electric_heater_running_cost`). Use the new event family for consistent per-tool completion ratios; do not join its `tool` dimension directly to legacy result events.

Use submissions / calculator views as a form engagement count ratio, errors / submissions for validation friction, successful results / submissions for completion, and related_click by context/target for next-step usefulness. These are event ratios, not deduplicated user conversion rates. Use the device dimension of the existing analytics collector if available; do not add fingerprinting. Rate changes are counts only. Separate outbound source consultation from internal next steps. Capture comparable 28-day windows and annotate releases and source-period changes.

Browser tests inspect dataLayer for successful submissions, outbound clicks and absence of entered-cost/dimension payloads. No live analytics dashboard or production event delivery was tested.
