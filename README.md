# cohistory

A phone-first timeline for seeing what happened side by side: lanes for places and
themes, one shared time axis, and more detail the further you zoom in. It runs entirely
in the browser, works offline, and has no accounts or server.

- Zoom, pan, jump to a year, or compare one year across all lanes
- Add lanes from [Wikidata](https://www.wikidata.org), e.g. "Japan, 1600–1900"
- Add your own events, or start from an empty timeline; find events by name
- Rename, reorder, split and merge lanes; add your own notes and reactions
- Two small games in Play mode
- English and Hungarian

## Development

Needs a current Node.js.

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run dev
```

| Command | What it does |
|---|---|
| `npm run lint`, `npm run typecheck` | static checks |
| `npm test` | unit tests |
| `npm run test:e2e` | browser tests at phone and desktop size |
| `npm run build` | production build in `dist/` |
| `node scripts/check-wikidata.mjs Q17 1600 1900` | tries the Wikidata query against the live service |

## Hosting

Plain files on Cloudflare Workers, configured in `wrangler.jsonc`, with security headers in
`public/_headers`. Saved timelines live in the visitor's browser and belong to the web
address: changing the address leaves them behind unless people export them first.

[DESIGN.md](DESIGN.md) covers the data model and architecture, [ROADMAP.md](ROADMAP.md)
the plan and its status, and [IDEAS.md](IDEAS.md) what was considered and set aside.
[docs/manual-tests/phone-pass.md](docs/manual-tests/phone-pass.md) lists what to try on a real phone.
