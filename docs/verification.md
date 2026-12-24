# Folio Relay v1.0.0 · Verification

[Back to the project README](../README.md)

| Surface | Observed result |
| --- | --- |
| Static build | Node.js 24.24.0; 10 public assets. Seven tests cover schema inputs, normalization, recovery from invalid view parameters, XML escaping, generated snapshot bytes, and local HTTP behavior under `/folio-relay/`. |
| XML/JSON agreement | `lxml` compiled the XSD. The complete feed and a single edition passed. Duplicate edition codes and fractional page counts failed. Parsing the two built feeds yielded equal values and types for all eight editions. |
| Browser | Chromium 159.0.8154.6 and Firefox 159.0 ran at the local project-path preview. Search, combined filters, empty state, sorting, edition selection, bookmarked view, XML/JSON, single and full payloads, file download, simulated clipboard denial, and fetch retry passed. No uncaught script errors or external requests were observed. |
| Responsive and accessibility sample | Both engines checked 320, 390, 768, 1,024 and 1,440 CSS px. Axe 4.10.3 reported no violations in the sampled catalog, filtered mobile, and workbench states. Some contrast checks required manual review; this is not a conformance claim. |
| HTML | Nu HTML Checker returned no messages on the built index. |
| GitHub Pages | Workflow is configured to verify first and upload only `site/` when explicitly enabled for `main`. Browser testing used a local project path. No hosted deployment or live repository Actions run was performed here. |

The [machine-readable browser record](browser-results.json) lists engine versions, tested widths, audit scope, and a digest of the built JSON catalog. [Landing](screenshots/01-edition-index.png), [XML preview](screenshots/02-xml-workbench.png), [mobile](screenshots/03-mobile.png), and [grid](screenshots/04-catalog-grid.png) were captured from the working build.

## Reproduce in a virtual environment

```sh
npm run verify
python -m pip install -r test/requirements-browser.txt
python -m playwright install chromium firefox
python test/validate_exports.py
python test/browser_check.py
```

On Linux, install the Playwright system dependencies if necessary. The harness builds and serves the app on loopback, using a repository-like path rather than the server root. `--axe PATH_TO_AXE_MIN_JS` includes an accessibility sample; `--screenshots test-results/screenshots` collects captures. Test browser binaries and Python libraries are for verification only.

## Selected contrast checks

The palette was checked against its actual solid backgrounds: dark text on paper, muted text on paper, the accent heading on paper, code text, and syntax colors on the dark payload panel. Comparisons exclude decorative artwork and do not prove accessibility in every browser or configuration.

## Release routine

1. Change `src/data/editions.json` or the schema intentionally; do not edit generated `site/` files.
2. Build and verify XML against XSD and JSON equivalence. Spot-check a string containing an ampersand in both payload modes.
3. Run browser and keyboard checks with an empty search and on a narrow viewport. Try the clipboard fallback or download.
4. Review the files in `site/`, the GitHub repository visibility, and the Pages audience before enabling publication.
