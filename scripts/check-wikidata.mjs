// Live check of the importer's query. Not part of CI: it depends on a public
// service being up. Usage: node scripts/check-wikidata.mjs [Q17] [1600] [1900]
import { buildEventQuery } from '../src/adapters/wikidataQuery.ts'
import { EVENT_CLASSES } from '../src/adapters/p31.ts'

const [entityId = 'Q17', from = '1600', to = '1900'] = process.argv.slice(2)
const query = buildEventQuery({ entityId, from: Number(from), to: Number(to), page: 0 }, EVENT_CLASSES)
const t0 = Date.now()
const response = await fetch(`https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' })}`, {
  headers: { 'User-Agent': 'cohistory-live-check/1.0' },
  signal: AbortSignal.timeout(55_000),
})
console.log(`HTTP ${response.status} in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
const rows = (await response.json()).results.bindings
const events = new Map(rows.map((r) => [r.e.value, r]))
console.log(`${events.size} events, ${[...events.values()].filter((r) => r.label_hu).length} with a Hungarian label`)
for (const r of [...events.values()].slice(0, 10)) console.log(`  ${r.links.value}\t${(r.label_en ?? r.label_hu)?.value}`)
if (events.size === 0) process.exit(1)
