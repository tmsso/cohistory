// The SPARQL sent to query.wikidata.org.

export const PAGE_SIZE = 150

const isoYear = (y: number) =>
  `"${y < 0 ? '-' : ''}${String(Math.abs(y)).padStart(4, '0')}-01-01T00:00:00Z"^^xsd:dateTime`

/**
 * Events of the given classes linked to one place or topic, overlapping the years
 * `from`…`to` inclusive, best known first (by number of Wikipedia languages).
 *
 * The inner query picks the page of events and the outer one adds details for
 * just those. "optimizer None" matters: it makes Wikidata start from the classes
 * instead of from everything ever linked to a country.
 */
export function buildEventQuery(
  { entityId, from, to, page }: { entityId: string; from: number; to: number; page: number },
  classes: readonly string[],
): string {
  // These go into the query text, so accept nothing but what they must be.
  if (!/^Q\d+$/.test(entityId)) throw new Error(`bad entity id: ${entityId}`)
  if (![from, to, page].every(Number.isInteger)) throw new Error('bad range')
  const date = (prop: string, v: string) =>
    `OPTIONAL { ?e p:${prop} [ a wikibase:BestRank ; psv:${prop} [ wikibase:timeValue ?${v} ; wikibase:timePrecision ?${v}p ] ] }`
  const text = (prop: string, v: string) =>
    ['en', 'hu'].map((l) => `OPTIONAL { ?e ${prop} ?${v}_${l} FILTER(LANG(?${v}_${l}) = "${l}") }`).join('\n  ')
  const article = (l: string) =>
    `OPTIONAL { ?a_${l} schema:about ?e ; schema:isPartOf <https://${l}.wikipedia.org/> ; schema:name ?article_${l} }`
  return `SELECT ?e ?c ?links ?d ?dp ?s ?sp ?t ?tp ?label_en ?label_hu ?desc_en ?desc_hu ?article_en ?article_hu WHERE {
  { SELECT ?e (SAMPLE(?class) AS ?c) ?links WHERE {
      hint:SubQuery hint:optimizer "None" .
      VALUES ?class { ${classes.map((c) => `wd:${c}`).join(' ')} }
      ?e wdt:P31 ?class .
      { ?e wdt:P17 wd:${entityId} } UNION { ?e wdt:P276 wd:${entityId} } UNION { ?e wdt:P710 wd:${entityId} } UNION { ?e wdt:P361 wd:${entityId} }
      OPTIONAL { ?e wdt:P585 ?at } OPTIONAL { ?e wdt:P580 ?begin } OPTIONAL { ?e wdt:P582 ?finish }
      BIND(COALESCE(?begin, ?at) AS ?lo) BIND(COALESCE(?finish, ?at) AS ?hi)
      FILTER(?hi >= ${isoYear(from)} && ?lo < ${isoYear(to + 1)})
      ?e wikibase:sitelinks ?links . FILTER(?links > 0)
    } GROUP BY ?e ?links ORDER BY DESC(?links) ?e LIMIT ${PAGE_SIZE + 1} OFFSET ${page * PAGE_SIZE}
  }
  ${date('P585', 'd')}
  ${date('P580', 's')}
  ${date('P582', 't')}
  ${text('rdfs:label', 'label')}
  ${text('schema:description', 'desc')}
  ${article('en')} ${article('hu')}
}`
}
