# Folio Relay

**An independent edition index and data interchange workbench.** Search a fictional small-press collection, inspect a title as typed JSON or namespaced XML, and download a single edition or the complete release feed. The front end is static and dependency-free.

`v1.0.0` · `8 fictional editions` · `XML Schema 1.0` · `GitHub Pages` · `No backend`

![Folio Relay’s Edition Index landing page with an editorial photograph of clothbound books.](docs/screenshots/01-edition-index.png)

[Catalog grid](docs/screenshots/04-catalog-grid.png) · [XML workbench](docs/screenshots/02-xml-workbench.png) · [Mobile](docs/screenshots/03-mobile.png) · [Verification](docs/verification.md)

## What you can do

- Search title, creator or imprint with accent-insensitive matching. Combine search with genre and availability filters, and sort by title or year.
- Open a card in the workbench without losing your catalog filters. Query parameters preserve the view for a shared link, including the selected edition and format.
- Switch JSON and XML for the same data. Inspect one record or the full feed, copy the formatted payload, or download it. If clipboard access is denied, the app selects the text instead.
- Download the generated catalog snapshots and the XSD directly. The demo is intentionally read only; it has no accounts, analytics, or remote API.

## Run locally

Use [Node.js 24.x](https://nodejs.org/en/download). From the extracted `Folio-Relay` folder:

```sh
npm run verify
npm start
```

Open **http://127.0.0.1:4173/**. No npm packages or secrets are required. The portfolio version serves ES modules and a local JSON feed over HTTP, so double-clicking `src/index.html` is not the local launch path. `npm run build` creates a self-contained static **`site/`** directory; `HOST`, `PORT` and `BASE_PATH` can customize the local preview. The default server binds to loopback only.

## How the data moves

```text
src/data/editions.json
  → shared model validator and serializer
    → generated JSON and XML feeds in site/data/
    → static UI reads JSON and uses the same serializer for the workbench
    → CI validates the generated XML with XSD and compares it to the JSON feed
```

| Component | Responsibility |
| --- | --- |
| `src/model.mjs` | Checks the input contract, applies stable search and sorting, and serializes either format. XML values are escaped without interpreting them as markup. |
| `src/app.mjs` | Loads the same-origin catalog, manages the shareable view, and renders controls and preview as text. Loading, failure, empty, and retry states are separate. |
| `src/data/editions.xsd` | Namespaced contract with required fields, constrained integers and enums, Boolean availability, and unique edition codes. |
| `scripts/build.mjs` | Writes a ten-file allowlisted static build. Repository docs, scripts, and test fixtures are not copied to the deployed site. |
| `test/validate_exports.py` | Checks full and single-edition XML against the XSD, rejects invalid variants, parses the built XML, and compares all values and types with the built JSON. |

The browser displays and exports records; it does not claim to run an XSD validator. The schema check happens in the verification step. To change the catalog, edit the **source** JSON and rebuild; do not hand-edit the release feeds.

## Publish with GitHub Pages

The workflow always verifies pull requests and pushes to `main`, but **deployment is off by default**. Enable publication only after checking the repository and Pages visibility and confirming you have permission to publish. A private repository is not, by itself, proof that the Pages URL will require sign-in. See GitHub’s [Pages access-control guidance](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site).

1. **Create or clone the destination repository.** For a new empty repository, extract the ZIP and open a terminal inside `Folio-Relay`. Commit the files, not the ZIP or generated `site/`:

   ```sh
   git init -b main
   git add .
   git status --short
   git commit -m "Release Folio Relay v1.0.0"
   git remote add origin YOUR_REPOSITORY_URL
   git push -u origin main
   ```

   Replace `YOUR_REPOSITORY_URL` with the repo’s actual HTTPS or SSH clone URL. If the repo already has work, clone it and copy these files into the clone; don't reinitialize or force-push. `package.json`, `.nvmrc`, and `.github/workflows/pages.yml` belong at the root. GitHub’s upload page can omit dotfiles: if needed, create the workflow using its full path with **Add file → Create new file**.
2. **Under Settings → Pages**, select **GitHub Actions** as the source. See GitHub’s [custom Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
3. **Under Settings → Secrets and variables → Actions → Variables**, create repository variable **`PUBLISH_PAGES`** with value **`true`**. In **Actions → Folio Relay CI and Pages**, run the workflow on **`main`**. Verified future pushes to `main` will deploy while the variable remains enabled.
4. Open the URL shown in **Settings → Pages** or the workflow’s **github-pages** environment. For a project site, the app runs under the repository path: assets use relative URLs. Check catalog search, the JSON/XML switch, and a feed download from the actual Pages URL.

To stop future deployments, unset `PUBLISH_PAGES`. That does not unpublish an existing site: use the Pages settings to remove it if needed. Do not place private files in `src/` or add them to the public build allowlist.

## Verification and design credits

Run `npm run verify` locally. To reproduce XSD checks and compare the two feeds, use Python 3.13 and install `test/requirements-verify.txt`, then run `python test/validate_exports.py`. See [the verification notes](docs/verification.md) for observed release checks and two-browser reproduction.

The edition records and imprints are fictional. The editorial hero image was generated for this demo; all card artwork is drawn with CSS. The package is delivered without an assigned public license. Choose one before distributing if that fits your repository policy.
