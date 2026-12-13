# Show Me The Money

A personal finance app built on T. Harv Eker's jar system. It tracks your six jars, your net worth over time and your progress towards financial independence, with a declaration from the Millionaire Mind Intensive at the top of every page. Everything is in euros.

Your figures are encrypted in your browser with a passphrase before they reach the database: nobody can read them without it, and it can't be recovered.

## Running it

There is no build step. Serve the folder with any static server, for example:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 and connect a libSQL database (Turso): its URL and an access token. The first time, choose your passphrase.

## Tests

```bash
npm test
```

The rules (glide, split, rebalancing, financial independence, LTSS, net worth, encryption) are pure functions in `js/logic/` and `js/crypto.js`, tested with Node's own test runner. There are no dependencies to install.

## Deploying

`.github/workflows/deploy-pages.yml` publishes the site to GitHub Pages on every push to `main`, once the tests pass. Enable GitHub Pages in the repository's Settings, Pages, with "GitHub Actions" as the source. To use your own domain, point a DNS CNAME record at `onetake-ai.github.io` and enter the domain under Settings, Pages, Custom domain.
